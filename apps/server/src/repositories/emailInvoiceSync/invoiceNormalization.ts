import {
  emailSyncRunSchema,
  supplierInvoiceSchema,
  type EmailSyncRun,
  type SupplierInvoice,
  type SupplierInvoiceSuggestedBbva,
} from "@in-and-out/domain";
import { normalizeLinkedIdArray } from "../vatCalculator.js";
import {
  asIdString,
  readNumberOrNow,
  readOptionalNumber,
  readOptionalString,
  readStringArray,
  readStringOrEmpty,
} from "./invoiceStorage.js";

export function normalizeEmailSyncRun(doc: Record<string, unknown>): EmailSyncRun | null {
  const id = asIdString(doc._id);
  if (!id) return null;
  const parsed = emailSyncRunSchema.safeParse({
    id,
    mailbox: doc.mailbox,
    startedAt: doc.startedAt,
    finishedAt: doc.finishedAt,
    fromMs: doc.fromMs,
    toMs: doc.toMs,
    scannedCount: doc.scannedCount ?? 0,
    importedCount: doc.importedCount ?? 0,
    skippedDuplicateCount: doc.skippedDuplicateCount ?? 0,
    skippedAlreadySyncedCount: doc.skippedAlreadySyncedCount ?? 0,
    discardedNoiseCount: doc.discardedNoiseCount ?? 0,
    missingAttachmentCount: doc.missingAttachmentCount ?? 0,
    error: readOptionalString(doc.error),
  });
  return parsed.success ? parsed.data : null;
}

function extractInvoiceSourceFields(doc: Record<string, unknown>) {
  return {
    mailbox: doc.mailbox ?? "manual",
    imapUid: readOptionalNumber(doc.imapUid),
    messageId: readOptionalString(doc.messageId),
    emailDateMs: readNumberOrNow(doc.emailDateMs),
    fromName: readStringOrEmpty(doc.fromName),
    fromEmail: readStringOrEmpty(doc.fromEmail),
    subject: readStringOrEmpty(doc.subject),
  };
}

function extractInvoiceAttachmentFields(doc: Record<string, unknown>) {
  return {
    fileId: doc.fileId ? asIdString(doc.fileId) : null,
    fileName: readOptionalString(doc.fileName),
    mimeType: readOptionalString(doc.mimeType),
    sha256: readOptionalString(doc.sha256),
    pageCount: readOptionalNumber(doc.pageCount),
  };
}

function extractInvoiceFiscalFields(doc: Record<string, unknown>) {
  return {
    status: doc.status ?? "pending_review",
    extractionStatus: doc.extractionStatus ?? "needs_manual_data",
    invoiceDateMs: readOptionalNumber(doc.invoiceDateMs),
    invoiceNumber: readOptionalString(doc.invoiceNumber),
    supplierName: readOptionalString(doc.supplierName),
    supplierNif: readOptionalString(doc.supplierNif),
    supplierEmail: readOptionalString(doc.supplierEmail),
    supplierPhone: readOptionalString(doc.supplierPhone),
    supplierWhatsapp: readOptionalString(doc.supplierWhatsapp),
    supplierWebsite: readOptionalString(doc.supplierWebsite),
    baseEur: readOptionalNumber(doc.baseEur),
    vatRate: readOptionalNumber(doc.vatRate),
    vatEur: readOptionalNumber(doc.vatEur),
    irpfEur: readOptionalNumber(doc.irpfEur),
    totalEur: readOptionalNumber(doc.totalEur),
    vatProfile: doc.vatProfile ?? "standard_21",
    vatLines: Array.isArray(doc.vatLines) ? doc.vatLines : [],
  };
}

export function normalizeSupplierInvoiceDoc(
  doc: Record<string, unknown>,
  suggestedBbvaMatches: SupplierInvoiceSuggestedBbva[] = [],
): SupplierInvoice | null {
  const id = asIdString(doc._id);
  if (!id) return null;

  const linkedBbvaIds = normalizeLinkedIdArray(
    readStringArray(doc.linkedBbvaIds),
    readOptionalString(doc.linkedBbvaId),
  );

  const parsed = supplierInvoiceSchema.safeParse({
    id,
    ...extractInvoiceSourceFields(doc),
    ...extractInvoiceAttachmentFields(doc),
    ...extractInvoiceFiscalFields(doc),
    linkedBbvaId: linkedBbvaIds[0] ?? null,
    linkedBbvaIds,
    suggestedBbvaMatches,
    quarterKey: readOptionalString(doc.quarterKey),
    notes: readOptionalString(doc.notes),
    filterScore: readOptionalNumber(doc.filterScore),
    createdAt: readNumberOrNow(doc.createdAt),
    updatedAt: readNumberOrNow(doc.updatedAt),
  });
  return parsed.success ? parsed.data : null;
}
