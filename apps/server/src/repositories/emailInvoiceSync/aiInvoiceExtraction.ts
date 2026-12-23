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
  isInvoiceAiConfigured,
  runInvoiceAiFallbackDetailed,
  type ExtractedSupplierInvoice,
  type InvoiceAiFallbackConfig,
} from "../supplierInvoiceParser.js";
import { normalizeSupplierInvoiceDoc } from "./invoiceNormalization.js";
import {
  asIdString,
  buildForcedAiFallbackConfig,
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

function resolveAiVatProfile(existingProfile: unknown, tax: ResolvedAiTaxNumbers): BbvaVatProfile {
  const parsedExisting = bbvaVatProfileSchema.safeParse(existingProfile);
  const fallbackProfile: BbvaVatProfile = parsedExisting.success
    ? parsedExisting.data
    : "standard_21";

  if (tax.nextIrpf && tax.nextIrpf > 0 && tax.sumBase && tax.sumBase > 0) {
    const ratio = tax.nextIrpf / tax.sumBase;
    return ratio >= 0.175 ? "rent_21_irpf_19" : "professional_21_irpf_15";
  }
  if (tax.nextVatRate !== null && tax.nextVatRate in VAT_RATE_TO_PROFILE) {
    return VAT_RATE_TO_PROFILE[tax.nextVatRate]!;
  }
  return fallbackProfile;
}

function resolveAiVatLinesPayload(tax: ResolvedAiTaxNumbers): SupplierInvoiceVatLine[] {
  if (tax.vatLines.length > 0) return tax.vatLines;
  if (tax.sumBase !== null && tax.sumVat !== null && tax.nextVatRate !== null) {
    return [{ rate: tax.nextVatRate, baseEur: tax.sumBase, vatEur: tax.sumVat }];
  }
  return [];
}

function buildAiExtractionUpdatePayload(
  aiExtraction: AiExtractedFields,
  existing: Record<string, unknown>,
): Record<string, unknown> {
  const tax = resolveAiTaxNumbers(aiExtraction, existing);
  const nextDateMs = resolveAiNumber(aiExtraction.invoiceDateMs, existing.invoiceDateMs);
  const effectiveDateMs = nextDateMs ?? readNumberOrNow(existing.emailDateMs);
  const nextProfile = resolveAiVatProfile(existing.vatProfile, tax);
  const isParsed =
    tax.nextTotal !== null && tax.nextTotal > 0 && (tax.sumBase !== null || tax.sumVat !== null);

  return {
    invoiceDateMs: nextDateMs,
    invoiceNumber: aiExtraction.invoiceNumber ?? existing.invoiceNumber ?? null,
    supplierName: aiExtraction.supplierName ?? existing.supplierName ?? null,
    supplierNif: aiExtraction.supplierNif ?? existing.supplierNif ?? null,
    baseEur: tax.sumBase,
    vatRate: tax.nextVatRate,
    vatEur: tax.sumVat,
    irpfEur: tax.nextIrpf,
    totalEur: tax.nextTotal,
    vatProfile: nextProfile,
    vatLines: resolveAiVatLinesPayload(tax),
    extractionStatus: isParsed ? "parsed" : "partial",
    quarterKey: computeQuarterKeyFromMs(effectiveDateMs),
    updatedAt: Date.now(),
  };
}

async function runAiExtractionForInvoice(
  db: Db,
  invoiceId: string,
  aiConfig: InvoiceAiFallbackConfig,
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

  const aiResult = await runInvoiceAiFallbackDetailed(pdfBuffer, "application/pdf", aiConfig);
  if (!aiResult.ok) return { error: aiResult.error };

  const updateFields = buildAiExtractionUpdatePayload(aiResult.data, existing);
  await invoicesCol.updateOne({ _id: oid }, { $set: updateFields });

  const updated = await invoicesCol.findOne({ _id: oid });
  const normalized = updated ? normalizeSupplierInvoiceDoc(updated) : null;
  return normalized ? { invoice: normalized } : { error: "Error al normalizar la factura." };
}

/**
 * Manually triggers Gemini multimodal extraction on a single supplier invoice PDF stored in GridFS,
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
  const aiConfig = buildForcedAiFallbackConfig(config);
  if (!isInvoiceAiConfigured(aiConfig)) {
    return errAsync(
      apiError({
        code: "BAD_REQUEST",
        service: "adminFinance",
        message:
          "Configura OLLAMA_BASE_URL (local) o GEMINI_API_KEY en el servidor para usar la extracción con IA.",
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
