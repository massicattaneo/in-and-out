import {
  apiError,
  type AdminUpdateSupplierInvoiceInput,
  type ApiError,
  type SupplierInvoice,
  type SupplierInvoiceVatLine,
} from "@in-and-out/domain";
import { ObjectId, type Collection, type Db } from "mongodb";
import { errAsync, ResultAsync } from "neverthrow";
import {
  extractSupplierInvoiceData,
  type ExtractedSupplierInvoice,
  type InvoiceAiFallbackConfig,
} from "../supplierInvoiceParser.js";
import { normalizeLinkedIdArray } from "../vatCalculator.js";
import { syncBidirectionalBbvaLinks } from "./bbvaMatching.js";
import { normalizeSupplierInvoiceDoc } from "./invoiceNormalization.js";
import {
  computeQuarterKeyFromMs,
  convertImageBufferToA4Pdf,
  fromMongoPromise,
  readNumberOrNow,
  readOptionalString,
  readStringArray,
  sha256Buffer,
  storePdfInGridFs,
  SUPPLIER_INVOICES_COLLECTION,
} from "./invoiceStorage.js";

const DIRECT_UPDATE_KEYS = [
  "status",
  "invoiceNumber",
  "supplierName",
  "supplierNif",
  "baseEur",
  "vatRate",
  "vatEur",
  "irpfEur",
  "totalEur",
  "vatProfile",
  "notes",
] as const;

function applyDirectScalarUpdates(
  input: AdminUpdateSupplierInvoiceInput,
  existing: Record<string, unknown>,
  setFields: Record<string, unknown>,
): void {
  for (const key of DIRECT_UPDATE_KEYS) {
    if (input[key] !== undefined) {
      setFields[key] = input[key];
    }
  }
  if (input.invoiceDateMs !== undefined) {
    setFields.invoiceDateMs = input.invoiceDateMs;
    const effectiveDate = input.invoiceDateMs ?? readNumberOrNow(existing.emailDateMs);
    setFields.quarterKey = computeQuarterKeyFromMs(effectiveDate);
  }
}

function resolveIrpfAmount(
  input: AdminUpdateSupplierInvoiceInput,
  existing: Record<string, unknown>,
): number {
  if (typeof input.irpfEur === "number") return input.irpfEur;
  if (typeof existing.irpfEur === "number") return existing.irpfEur;
  return 0;
}

function applyVatLinesUpdate(
  input: AdminUpdateSupplierInvoiceInput,
  existing: Record<string, unknown>,
  setFields: Record<string, unknown>,
): void {
  if (input.vatLines === undefined) return;
  const cleanLines: SupplierInvoiceVatLine[] = input.vatLines
    .filter((line) => line.baseEur > 0 || line.vatEur > 0)
    .map((line) => ({
      rate: line.rate,
      baseEur: Math.round(line.baseEur * 100) / 100,
      vatEur: Math.round(line.vatEur * 100) / 100,
    }));
  setFields.vatLines = cleanLines;
  if (cleanLines.length === 0) return;

  const sumBase = Math.round(cleanLines.reduce((acc, l) => acc + l.baseEur, 0) * 100) / 100;
  const sumVat = Math.round(cleanLines.reduce((acc, l) => acc + l.vatEur, 0) * 100) / 100;
  setFields.baseEur = sumBase;
  setFields.vatEur = sumVat;
  setFields.vatRate = cleanLines.length === 1 ? cleanLines[0]!.rate : null;
  if (input.totalEur === undefined) {
    const irpfVal = resolveIrpfAmount(input, existing);
    setFields.totalEur = Math.round((sumBase + sumVat - irpfVal) * 100) / 100;
  }
}

function resolveNextLinkedBbvaIds(input: AdminUpdateSupplierInvoiceInput): string[] {
  if (input.linkedBbvaIds !== undefined) {
    return normalizeLinkedIdArray(input.linkedBbvaIds, null);
  }
  return input.linkedBbvaId ? [input.linkedBbvaId] : [];
}

async function applyBbvaLinkUpdate(params: {
  bbvaCol: Collection<Record<string, unknown>>;
  input: AdminUpdateSupplierInvoiceInput;
  existing: Record<string, unknown>;
  setFields: Record<string, unknown>;
}): Promise<void> {
  const { bbvaCol, input, existing, setFields } = params;
  if (input.linkedBbvaIds === undefined && input.linkedBbvaId === undefined) return;

  const previousBbvaIds = normalizeLinkedIdArray(
    readStringArray(existing.linkedBbvaIds),
    readOptionalString(existing.linkedBbvaId),
  );
  const nextBbvaIds = resolveNextLinkedBbvaIds(input);

  await syncBidirectionalBbvaLinks({
    bbvaCol,
    invoiceId: input.id,
    previousBbvaIds,
    nextBbvaIds,
  });

  setFields.linkedBbvaIds = nextBbvaIds;
  setFields.linkedBbvaId = nextBbvaIds[0] ?? null;
  const shouldAutoConfirm =
    nextBbvaIds.length > 0 && input.status === undefined && existing.status === "pending_review";
  if (shouldAutoConfirm) {
    setFields.status = "confirmed";
  }
}

async function executeSupplierInvoiceUpdate(
  db: Db,
  input: AdminUpdateSupplierInvoiceInput,
): Promise<SupplierInvoice | null> {
  const invoicesCol = db.collection<Record<string, unknown>>(SUPPLIER_INVOICES_COLLECTION);
  const bbvaCol = db.collection<Record<string, unknown>>("bbva");
  const invoiceOid = new ObjectId(input.id);

  const existing = await invoicesCol.findOne({ _id: invoiceOid });
  if (!existing) return null;

  const setFields: Record<string, unknown> = { updatedAt: Date.now() };
  applyDirectScalarUpdates(input, existing, setFields);
  applyVatLinesUpdate(input, existing, setFields);

  const nextBase = input.baseEur !== undefined ? input.baseEur : existing.baseEur;
  const nextTotal = input.totalEur !== undefined ? input.totalEur : existing.totalEur;
  if (typeof nextBase === "number" && typeof nextTotal === "number" && nextTotal > 0) {
    setFields.extractionStatus = "parsed";
  }

  await applyBbvaLinkUpdate({ bbvaCol, input, existing, setFields });

  await invoicesCol.updateOne({ _id: invoiceOid }, { $set: setFields });
  const updated = await invoicesCol.findOne({ _id: invoiceOid });
  return updated ? normalizeSupplierInvoiceDoc(updated) : null;
}

/**
 * Updates a supplier invoice's metadata, status, fiscal amounts, and bidirectional BBVA link.
 */
export function updateSupplierInvoice(
  db: Db,
  input: AdminUpdateSupplierInvoiceInput,
): ResultAsync<SupplierInvoice, ApiError> {
  if (!ObjectId.isValid(input.id)) {
    return errAsync(
      apiError({
        code: "BAD_REQUEST",
        service: "adminFinance",
        message: "Identificador de factura no válido.",
      }),
    );
  }

  return fromMongoPromise(
    executeSupplierInvoiceUpdate(db, input),
    "Failed to update supplier invoice",
  ).andThen((updated) =>
    updated
      ? ResultAsync.fromSafePromise(Promise.resolve(updated))
      : errAsync(
          apiError({
            code: "NOT_FOUND",
            service: "adminFinance",
            message: "Factura recibida no encontrada.",
          }),
        ),
  );
}

interface PreparedUploadPdf {
  pdfBuffer: Buffer;
  finalFileName: string;
  hash: string;
  fileId: ObjectId;
  extracted: ExtractedSupplierInvoice;
}

async function prepareUploadedInvoicePdf(
  db: Db,
  args: {
    fileBuffer: Buffer;
    fileName: string;
    mimeType: string;
    aiFallback?: InvoiceAiFallbackConfig;
  },
): Promise<PreparedUploadPdf> {
  const lowerMime = args.mimeType.toLowerCase();
  const lowerName = args.fileName.toLowerCase();
  const isImage = lowerMime.startsWith("image/") || /\.(?:jpe?g|png)$/i.test(lowerName);

  const pdfBuffer = isImage
    ? await convertImageBufferToA4Pdf(args.fileBuffer, lowerMime)
    : args.fileBuffer;
  const finalFileName = isImage ? args.fileName.replace(/\.[^.]+$/, "") + ".pdf" : args.fileName;
  const hash = sha256Buffer(pdfBuffer);
  const extracted = await extractSupplierInvoiceData(pdfBuffer, {
    aiFallback: args.aiFallback,
  });
  const fileId = await storePdfInGridFs(db, pdfBuffer, finalFileName, {
    mailbox: "manual",
    sha256: hash,
  });

  return { pdfBuffer, finalFileName, hash, fileId, extracted };
}

function pickExtractedOrExisting(extractedVal: unknown, existingVal: unknown): unknown {
  return extractedVal ?? existingVal ?? null;
}

function buildAttachUpdateFields(
  prepared: PreparedUploadPdf,
  existing: Record<string, unknown>,
  now: number,
): Record<string, unknown> {
  const { extracted } = prepared;
  const effectiveDate =
    extracted.invoiceDateMs ??
    (typeof existing.emailDateMs === "number" ? existing.emailDateMs : now);
  const existingVatLines = Array.isArray(existing.vatLines) ? existing.vatLines : [];

  return {
    fileId: prepared.fileId,
    fileName: prepared.finalFileName,
    mimeType: "application/pdf",
    sha256: prepared.hash,
    pageCount: extracted.pageCount,
    status: "pending_review",
    extractionStatus: extracted.extractionStatus,
    invoiceDateMs: pickExtractedOrExisting(extracted.invoiceDateMs, existing.invoiceDateMs),
    invoiceNumber: pickExtractedOrExisting(extracted.invoiceNumber, existing.invoiceNumber),
    supplierName: pickExtractedOrExisting(extracted.supplierName, existing.supplierName),
    supplierNif: pickExtractedOrExisting(extracted.supplierNif, existing.supplierNif),
    baseEur: pickExtractedOrExisting(extracted.baseEur, existing.baseEur),
    vatRate: pickExtractedOrExisting(extracted.vatRate, existing.vatRate),
    vatEur: pickExtractedOrExisting(extracted.vatEur, existing.vatEur),
    irpfEur: pickExtractedOrExisting(extracted.irpfEur, existing.irpfEur),
    totalEur: pickExtractedOrExisting(extracted.totalEur, existing.totalEur),
    vatProfile: extracted.vatProfile,
    vatLines: extracted.vatLines.length > 0 ? extracted.vatLines : existingVatLines,
    quarterKey: computeQuarterKeyFromMs(effectiveDate),
    updatedAt: now,
  };
}

async function tryAttachToExistingInvoice(params: {
  invoicesCol: Collection<Record<string, unknown>>;
  attachToInvoiceId?: string;
  prepared: PreparedUploadPdf;
  now: number;
}): Promise<SupplierInvoice | null> {
  const { invoicesCol, attachToInvoiceId, prepared, now } = params;
  if (!attachToInvoiceId || !ObjectId.isValid(attachToInvoiceId)) return null;

  const oid = new ObjectId(attachToInvoiceId);
  const existing = await invoicesCol.findOne({ _id: oid });
  if (!existing) return null;

  await invoicesCol.updateOne(
    { _id: oid },
    { $set: buildAttachUpdateFields(prepared, existing, now) },
  );
  const updated = await invoicesCol.findOne({ _id: oid });
  return updated ? normalizeSupplierInvoiceDoc(updated) : null;
}

async function insertManualInvoiceRecord(params: {
  invoicesCol: Collection<Record<string, unknown>>;
  prepared: PreparedUploadPdf;
  defaultDateMs?: number;
  now: number;
}): Promise<SupplierInvoice> {
  const { invoicesCol, prepared, defaultDateMs, now } = params;
  const { extracted } = prepared;
  const effectiveDateMs = extracted.invoiceDateMs ?? defaultDateMs ?? now;

  const inserted = await invoicesCol.insertOne({
    mailbox: "manual",
    imapUid: null,
    messageId: null,
    emailDateMs: defaultDateMs ?? now,
    fromName: extracted.supplierName ?? "Subida manual",
    fromEmail: "",
    subject: prepared.finalFileName,
    fileId: prepared.fileId,
    fileName: prepared.finalFileName,
    mimeType: "application/pdf",
    sha256: prepared.hash,
    pageCount: extracted.pageCount,
    status: "pending_review",
    extractionStatus: extracted.extractionStatus,
    invoiceDateMs: extracted.invoiceDateMs ?? defaultDateMs ?? null,
    invoiceNumber: extracted.invoiceNumber,
    supplierName: extracted.supplierName,
    supplierNif: extracted.supplierNif,
    baseEur: extracted.baseEur,
    vatRate: extracted.vatRate,
    vatEur: extracted.vatEur,
    irpfEur: extracted.irpfEur,
    totalEur: extracted.totalEur,
    vatProfile: extracted.vatProfile,
    vatLines: extracted.vatLines,
    linkedBbvaId: null,
    quarterKey: computeQuarterKeyFromMs(effectiveDateMs),
    notes: null,
    filterScore: 100,
    createdAt: now,
    updatedAt: now,
  });

  const created = await invoicesCol.findOne({ _id: inserted.insertedId });
  const normalized = created ? normalizeSupplierInvoiceDoc(created) : null;
  if (!normalized) throw new Error("Failed to normalize uploaded supplier invoice");
  return normalized;
}

/**
 * Manual upload of a PDF or image invoice (either creating a new `manual` invoice or attaching
 * the missing file to an existing `missing_attachment` invoice).
 */
export function uploadSupplierInvoiceManual(
  db: Db,
  args: {
    fileBuffer: Buffer;
    fileName: string;
    mimeType: string;
    attachToInvoiceId?: string;
    defaultDateMs?: number;
    aiFallback?: InvoiceAiFallbackConfig;
  },
): ResultAsync<SupplierInvoice, ApiError> {
  return fromMongoPromise(
    (async () => {
      const prepared = await prepareUploadedInvoicePdf(db, args);
      const invoicesCol = db.collection<Record<string, unknown>>(SUPPLIER_INVOICES_COLLECTION);
      const now = Date.now();

      const attached = await tryAttachToExistingInvoice({
        invoicesCol,
        attachToInvoiceId: args.attachToInvoiceId,
        prepared,
        now,
      });
      if (attached) return attached;

      return insertManualInvoiceRecord({
        invoicesCol,
        prepared,
        defaultDateMs: args.defaultDateMs,
        now,
      });
    })(),
    "Failed to upload supplier invoice",
  );
}
