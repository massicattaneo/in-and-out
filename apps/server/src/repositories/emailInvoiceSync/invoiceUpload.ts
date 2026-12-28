import type { ApiError, SupplierInvoice } from "@in-and-out/domain";
import { ObjectId, type Collection, type Db } from "mongodb";
import type { ResultAsync } from "neverthrow";
import {
  extractSupplierInvoiceData,
  type ExtractedSupplierInvoice,
  type InvoiceAiConfig,
} from "../supplierInvoiceParser.js";
import { findDuplicateInvoiceDoc } from "./invoiceDeduplication.js";
import { normalizeSupplierInvoiceDoc } from "./invoiceNormalization.js";
import {
  computeQuarterKeyFromMs,
  convertImageBufferToA4Pdf,
  fromMongoPromise,
  sha256Buffer,
  storePdfInGridFs,
  SUPPLIER_INVOICES_COLLECTION,
} from "./invoiceStorage.js";

interface PreparedUploadPdf {
  pdfBuffer: Buffer;
  finalFileName: string;
  hash: string;
  fileId: ObjectId;
  extracted: ExtractedSupplierInvoice;
}

async function normalizeUploadBuffer(args: {
  fileBuffer: Buffer;
  fileName: string;
  mimeType: string;
}): Promise<{ pdfBuffer: Buffer; finalFileName: string; hash: string }> {
  const lowerMime = args.mimeType.toLowerCase();
  const lowerName = args.fileName.toLowerCase();
  const isImage = lowerMime.startsWith("image/") || /\.(?:jpe?g|png)$/i.test(lowerName);

  const pdfBuffer = isImage
    ? await convertImageBufferToA4Pdf(args.fileBuffer, lowerMime)
    : args.fileBuffer;
  const finalFileName = isImage ? args.fileName.replace(/\.[^.]+$/, "") + ".pdf" : args.fileName;
  return { pdfBuffer, finalFileName, hash: sha256Buffer(pdfBuffer) };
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

async function resolveExistingManualDuplicate(
  invoicesCol: Collection<Record<string, unknown>>,
  attachToInvoiceId: string | undefined,
  candidate: {
    sha256: string;
    supplierNif?: string | null;
    invoiceNumber?: string | null;
    totalEur?: number | null;
  },
): Promise<SupplierInvoice | null> {
  if (attachToInvoiceId) return null;
  const existing = await findDuplicateInvoiceDoc(invoicesCol, candidate);
  return existing ? normalizeSupplierInvoiceDoc(existing) : null;
}

/**
 * Manual upload of a PDF or image invoice with automatic Gemini extraction and deduplication.
 */
export function uploadSupplierInvoiceManual(
  db: Db,
  args: {
    fileBuffer: Buffer;
    fileName: string;
    mimeType: string;
    attachToInvoiceId?: string;
    defaultDateMs?: number;
    aiConfig?: InvoiceAiConfig;
  },
): ResultAsync<SupplierInvoice, ApiError> {
  return fromMongoPromise(
    (async () => {
      const invoicesCol = db.collection<Record<string, unknown>>(SUPPLIER_INVOICES_COLLECTION);
      const { pdfBuffer, finalFileName, hash } = await normalizeUploadBuffer(args);
      const now = Date.now();

      const dupByHash = await resolveExistingManualDuplicate(invoicesCol, args.attachToInvoiceId, {
        sha256: hash,
      });
      if (dupByHash) return dupByHash;

      const extracted = await extractSupplierInvoiceData(pdfBuffer, {
        mimeType: "application/pdf",
        aiConfig: args.aiConfig,
      });
      const dupByFields = await resolveExistingManualDuplicate(
        invoicesCol,
        args.attachToInvoiceId,
        {
          sha256: hash,
          supplierNif: extracted.supplierNif,
          invoiceNumber: extracted.invoiceNumber,
          totalEur: extracted.totalEur,
        },
      );
      if (dupByFields) return dupByFields;

      const fileId = await storePdfInGridFs(db, pdfBuffer, finalFileName, {
        mailbox: "manual",
        sha256: hash,
      });
      const prepared: PreparedUploadPdf = { pdfBuffer, finalFileName, hash, fileId, extracted };
      const attached = await tryAttachToExistingInvoice({
        invoicesCol,
        attachToInvoiceId: args.attachToInvoiceId,
        prepared,
        now,
      });
      return (
        attached ??
        insertManualInvoiceRecord({
          invoicesCol,
          prepared,
          defaultDateMs: args.defaultDateMs,
          now,
        })
      );
    })(),
    "Failed to upload supplier invoice",
  );
}
