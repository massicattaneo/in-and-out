import {
  apiError,
  bbvaVatProfileSchema,
  roundCurrency,
  sumCurrency,
  type ApiError,
  type BbvaVatProfile,
  type SupplierInvoice,
  type SupplierInvoiceVatLine,
} from "@in-and-out/domain";
import { ObjectId, type Db } from "mongodb";
import { errAsync, ResultAsync } from "neverthrow";
import type { EmailInvoicesEnvConfig } from "../../config/env.js";
import {
  extractInvoiceWithGemini,
  isInvoiceAiConfigured,
  type ExtractedSupplierInvoice,
  type InvoiceAiConfig,
} from "../supplierInvoiceParser.js";
import { upsertSupplierFromInvoiceRecord } from "../suppliers/supplierStorage.js";
import { normalizeSupplierInvoiceDoc } from "./invoiceNormalization.js";
import {
  asIdString,
  buildInvoiceAiConfig,
  computeQuarterKeyFromMs,
  fromMongoPromise,
  readNumberOrNow,
  readOptionalNumber,
  readPdfFromGridFs,
  SUPPLIER_INVOICES_COLLECTION,
} from "./invoiceStorage.js";

type AiExtractedFields = Partial<ExtractedSupplierInvoice>;

interface ResolvedAiTaxNumbers {
  vatLines: SupplierInvoiceVatLine[];
  sumBase: number | null;
  sumVat: number | null;
  nextIrpf: number | null;
  nextTotal: number | null;
  nextVatRate: number | null;
}

type AiExtractionOutcome = { invoice: SupplierInvoice } | { error: string };

const VAT_RATE_TO_PROFILE: Record<number, BbvaVatProfile> = {
  0: "exempt_0",
  4: "super_reduced_4",
  10: "reduced_10",
  21: "standard_21",
};

function resolveAiNumber(candidate: number | null | undefined, existing: unknown): number | null {
  return candidate ?? readOptionalNumber(existing);
}

function resolveAiTotal(params: {
  candidate: number | null | undefined;
  existing: unknown;
  sumBase: number | null;
  sumVat: number | null;
  nextIrpf: number | null;
}): number | null {
  if (params.candidate !== undefined && params.candidate !== null) return params.candidate;
  if (params.sumBase !== null && params.sumVat !== null) {
    return roundCurrency(Math.max(0, params.sumBase + params.sumVat - (params.nextIrpf ?? 0)));
  }
  return readOptionalNumber(params.existing);
}

function resolveAiTaxNumbers(
  aiExtraction: AiExtractedFields,
  existing: Record<string, unknown>,
): ResolvedAiTaxNumbers {
  const rawLines = aiExtraction.vatLines ?? [];
  const vatLines = rawLines.filter((line) => line.baseEur > 0 || line.vatEur > 0);
  const hasMultiVat = vatLines.length >= 2;

  const sumBase = hasMultiVat
    ? sumCurrency(vatLines.map((line) => line.baseEur))
    : resolveAiNumber(aiExtraction.baseEur, existing.baseEur);
  const sumVat = hasMultiVat
    ? sumCurrency(vatLines.map((line) => line.vatEur))
    : resolveAiNumber(aiExtraction.vatEur, existing.vatEur);
  const nextIrpf = resolveAiNumber(aiExtraction.irpfEur, existing.irpfEur);
  const nextTotal = resolveAiTotal({
    candidate: aiExtraction.totalEur,
    existing: existing.totalEur,
    sumBase,
    sumVat,
    nextIrpf,
  });
  const nextVatRate = hasMultiVat ? null : resolveAiNumber(aiExtraction.vatRate, existing.vatRate);

  return { vatLines, sumBase, sumVat, nextIrpf, nextTotal, nextVatRate };
}

function isIntraEuExempt(supplierNif: string | null, vatEur: number | null): boolean {
  if (!supplierNif) return false;
  const isSpanishNif = /^[A-Z]?\d{7,8}[A-Z0-9]?$/.test(supplierNif);
  return !isSpanishNif && (vatEur === null || vatEur === 0);
}

function resolveIrpfVatProfile(tax: ResolvedAiTaxNumbers): BbvaVatProfile | null {
  if (!tax.nextIrpf || tax.nextIrpf <= 0 || !tax.sumBase || tax.sumBase <= 0) return null;
  return tax.nextIrpf / tax.sumBase >= 0.175 ? "rent_21_irpf_19" : "professional_21_irpf_15";
}

function resolveAiVatProfile(
  existingProfile: unknown,
  tax: ResolvedAiTaxNumbers,
  supplierNif: string | null,
): BbvaVatProfile {
  const irpfProfile = resolveIrpfVatProfile(tax);
  if (irpfProfile) return irpfProfile;
  if (isIntraEuExempt(supplierNif, tax.sumVat)) return "intra_eu_isp";
  if (tax.nextVatRate !== null && tax.nextVatRate in VAT_RATE_TO_PROFILE) {
    return VAT_RATE_TO_PROFILE[tax.nextVatRate]!;
  }
  if (tax.sumVat === 0 && (tax.sumBase ?? 0) > 0) return "exempt_0";
  const parsedExisting = bbvaVatProfileSchema.safeParse(existingProfile);
  return parsedExisting.success ? parsedExisting.data : "standard_21";
}

function resolveAiVatLinesPayload(tax: ResolvedAiTaxNumbers): SupplierInvoiceVatLine[] {
  if (tax.vatLines.length > 0) return tax.vatLines;
  if (tax.sumBase !== null && tax.sumVat !== null && tax.nextVatRate !== null) {
    return [{ rate: tax.nextVatRate, baseEur: tax.sumBase, vatEur: tax.sumVat }];
  }
  return [];
}

function resolveOptionalExistingString(candidate: string | null | undefined, existing: unknown) {
  return candidate ?? (typeof existing === "string" ? existing : null);
}

function resolveNextManualFromName(existing: Record<string, unknown>, supplierName: string | null) {
  const isDefaultManual = existing.mailbox === "manual" && existing.fromName === "Subida manual";
  const trimmed = supplierName?.trim();
  return isDefaultManual && trimmed ? trimmed : existing.fromName;
}

function buildAiExtractionUpdatePayload(
  aiExtraction: AiExtractedFields,
  existing: Record<string, unknown>,
): Record<string, unknown> {
  const tax = resolveAiTaxNumbers(aiExtraction, existing);
  const nextDateMs = resolveAiNumber(aiExtraction.invoiceDateMs, existing.invoiceDateMs);
  const effectiveDateMs = nextDateMs ?? readNumberOrNow(existing.emailDateMs);
  const nextSupplierNif = resolveOptionalExistingString(
    aiExtraction.supplierNif,
    existing.supplierNif,
  );
  const nextSupplierName = resolveOptionalExistingString(
    aiExtraction.supplierName,
    existing.supplierName,
  );
  const isParsed =
    (tax.nextTotal ?? 0) > 0 && (tax.sumBase !== null || tax.sumVat !== null);

  return {
    fromName: resolveNextManualFromName(existing, nextSupplierName),
    invoiceDateMs: nextDateMs,
    invoiceNumber: resolveOptionalExistingString(aiExtraction.invoiceNumber, existing.invoiceNumber),
    supplierName: nextSupplierName,
    supplierNif: nextSupplierNif,
    supplierEmail: resolveOptionalExistingString(aiExtraction.supplierEmail, existing.supplierEmail),
    supplierPhone: resolveOptionalExistingString(aiExtraction.supplierPhone, existing.supplierPhone),
    supplierWhatsapp: resolveOptionalExistingString(
      aiExtraction.supplierWhatsapp,
      existing.supplierWhatsapp,
    ),
    supplierWebsite: resolveOptionalExistingString(
      aiExtraction.supplierWebsite,
      existing.supplierWebsite,
    ),
    baseEur: tax.sumBase,
    vatRate: tax.nextVatRate,
    vatEur: tax.sumVat,
    irpfEur: tax.nextIrpf,
    totalEur: tax.nextTotal,
    vatProfile: resolveAiVatProfile(existing.vatProfile, tax, nextSupplierNif),
    vatLines: resolveAiVatLinesPayload(tax),
    extractionStatus: isParsed ? "parsed" : "partial",
    quarterKey: computeQuarterKeyFromMs(effectiveDateMs),
    updatedAt: Date.now(),
  };
}

async function runAiExtractionForInvoice(
  db: Db,
  invoiceId: string,
  aiConfig: InvoiceAiConfig,
): Promise<AiExtractionOutcome> {
  const invoicesCol = db.collection<Record<string, unknown>>(SUPPLIER_INVOICES_COLLECTION);
  const oid = new ObjectId(invoiceId);
  const existing = await invoicesCol.findOne({ _id: oid });
  if (!existing) return { error: "Factura recibida no encontrada." };
  if (!existing.fileId) {
    return { error: "Esta factura no tiene un PDF adjunto para leer con IA." };
  }

  const pdfBuffer = await readPdfFromGridFs(db, asIdString(existing.fileId));
  if (!pdfBuffer) {
    return { error: "No se encontró el archivo PDF en el almacenamiento." };
  }

  const aiResult = await extractInvoiceWithGemini(pdfBuffer, "application/pdf", aiConfig);
  if (!aiResult.ok) return { error: aiResult.error };

  const updateFields = buildAiExtractionUpdatePayload(aiResult.data, existing);
  await invoicesCol.updateOne({ _id: oid }, { $set: updateFields });

  const updated = await invoicesCol.findOne({ _id: oid });
  const normalized = updated ? normalizeSupplierInvoiceDoc(updated) : null;
  if (normalized) {
    try {
      await upsertSupplierFromInvoiceRecord(db, normalized);
    } catch (syncErr) {
      console.warn("[suppliers] Failed to upsert supplier from AI invoice extraction", syncErr);
    }
  }
  return normalized ? { invoice: normalized } : { error: "Error al normalizar la factura." };
}

/**
 * Triggers Gemini multimodal extraction on a single supplier invoice PDF stored in GridFS,
 * updating its fiscal metadata and multi-VAT breakdown (`vatLines`).
 */
export function extractSupplierInvoiceWithAi(
  db: Db,
  invoiceId: string,
  config?: EmailInvoicesEnvConfig,
): ResultAsync<SupplierInvoice, ApiError> {
  if (!ObjectId.isValid(invoiceId)) {
    return errAsync(
      apiError({
        code: "BAD_REQUEST",
        service: "adminFinance",
        message: "Identificador de factura no válido.",
      }),
    );
  }
  const aiConfig = buildInvoiceAiConfig(config);
  if (!isInvoiceAiConfigured(aiConfig)) {
    return errAsync(
      apiError({
        code: "BAD_REQUEST",
        service: "adminFinance",
        message: "Configura GEMINI_API_KEY en el servidor para usar la extracción con IA.",
      }),
    );
  }

  return fromMongoPromise(
    runAiExtractionForInvoice(db, invoiceId, aiConfig),
    "Failed to extract supplier invoice with AI",
  ).andThen((outcome) =>
    "invoice" in outcome
      ? ResultAsync.fromSafePromise(Promise.resolve(outcome.invoice))
      : errAsync(
          apiError({
            code: "BAD_REQUEST",
            service: "adminFinance",
            message: outcome.error,
          }),
        ),
  );
}
