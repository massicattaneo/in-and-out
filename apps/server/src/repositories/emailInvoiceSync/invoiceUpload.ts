import type { ApiError, SupplierInvoice } from "@in-and-out/domain";
import { ObjectId, type Collection, type Db } from "mongodb";
import type { ResultAsync } from "neverthrow";
import type { StoreInvoicePdfFn } from "./emailIngestion.js";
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
  finalFileName: string;
  hash: string;
  fileId: ObjectId;
  quarterKey: string;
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
    {
      $set: {
        fileId: prepared.fileId,
        fileName: prepared.finalFileName,
        mimeType: "application/pdf",
        sha256: prepared.hash,
        status: "pending_review",
        extractionStatus: "needs_manual_data",
        updatedAt: now,
      },
    },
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
  const emailDateMs = defaultDateMs ?? now;

  const inserted = await invoicesCol.insertOne({
    mailbox: "manual",
    imapUid: null,
    messageId: null,
    emailDateMs,
    fromName: "Subida manual",
    fromEmail: "",
    subject: prepared.finalFileName,
    fileId: prepared.fileId,
    fileName: prepared.finalFileName,
    mimeType: "application/pdf",
    sha256: prepared.hash,
    pageCount: null,
    status: "pending_review",
    extractionStatus: "needs_manual_data",
    invoiceDateMs: null,
    invoiceNumber: null,
    supplierName: null,
    supplierNif: null,
    baseEur: null,
    vatRate: null,
    vatEur: null,
    irpfEur: null,
    totalEur: null,
    vatProfile: "standard_21",
    vatLines: [],
    linkedBbvaId: null,
    linkedBbvaIds: [],
    quarterKey: prepared.quarterKey,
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
  sha256: string,
): Promise<SupplierInvoice | null> {
  if (attachToInvoiceId) return null;
  const existing = await findDuplicateInvoiceDoc(invoicesCol, { sha256 });
  return existing ? normalizeSupplierInvoiceDoc(existing) : null;
}

/**
 * Phase 1 manual upload: saves the PDF to MongoDB GridFS and inserts a raw record without AI
 * fiscal data so AI scanning runs in Phase 2 and can always be retried on error.
 */
export function uploadSupplierInvoiceManual(
  db: Db,
  args: {
    fileBuffer: Buffer;
    fileName: string;
    mimeType: string;
    attachToInvoiceId?: string;
    defaultDateMs?: number;
    storePdf?: StoreInvoicePdfFn;
  },
): ResultAsync<SupplierInvoice, ApiError> {
  return fromMongoPromise(
    (async () => {
      const invoicesCol = db.collection<Record<string, unknown>>(SUPPLIER_INVOICES_COLLECTION);
      const { pdfBuffer, finalFileName, hash } = await normalizeUploadBuffer(args);
      const now = Date.now();

      const dupByHash = await resolveExistingManualDuplicate(
        invoicesCol,
        args.attachToInvoiceId,
        hash,
      );
      if (dupByHash) return dupByHash;

      const storePdf = args.storePdf ?? storePdfInGridFs;
      const fileId = await storePdf(db, pdfBuffer, finalFileName, {
        mailbox: "manual",
        sha256: hash,
      });

      const prepared: PreparedUploadPdf = {
        finalFileName,
        hash,
        fileId,
        quarterKey: computeQuarterKeyFromMs(args.defaultDateMs ?? now),
      };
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
