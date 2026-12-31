import type { ImapMailboxName } from "@in-and-out/domain";
import type { Collection, Db, ObjectId } from "mongodb";
import { classifyEmailAttachment, scoreEmailForInvoice } from "./emailScoring.js";
import {
  asIdString,
  computeQuarterKeyFromMs,
  convertImageBufferToA4Pdf,
  sha256Buffer,
  storePdfInGridFs,
  type NormalizedEmailAttachment,
  type ParsedSyncEmail,
} from "./invoiceStorage.js";

export interface MailboxSyncCounters {
  scannedCount: number;
  importedCount: number;
  skippedDuplicateCount: number;
  skippedAlreadySyncedCount: number;
  discardedNoiseCount: number;
  missingAttachmentCount: number;
}

export type StoreInvoicePdfFn = (
  db: Db,
  buffer: Buffer,
  filename: string,
  metadata: Record<string, unknown>,
) => Promise<ObjectId>;

export interface EmailIngestionContext {
  db: Db;
  invoicesCol: Collection<Record<string, unknown>>;
  mailbox: ImapMailboxName;
  knownSupplierEmails: ReadonlySet<string>;
  importedInvoiceIds: string[];
  storePdf?: StoreInvoicePdfFn;
}

interface UsableEmailAttachment {
  att: NormalizedEmailAttachment;
  kind: "pdf" | "image";
}

export function createEmptySyncCounters(): MailboxSyncCounters {
  return {
    scannedCount: 0,
    importedCount: 0,
    skippedDuplicateCount: 0,
    skippedAlreadySyncedCount: 0,
    discardedNoiseCount: 0,
    missingAttachmentCount: 0,
  };
}

async function isDuplicateMailboxEmail(
  invoicesCol: Collection<Record<string, unknown>>,
  mailbox: ImapMailboxName,
  email: ParsedSyncEmail,
): Promise<boolean> {
  const dupQuery: Record<string, unknown>[] = [{ mailbox, imapUid: email.uid }];
  if (email.messageId) {
    dupQuery.push({ mailbox, messageId: email.messageId });
  }
  const existing = await invoicesCol.findOne({ $or: dupQuery }, { projection: { _id: 1 } });
  return Boolean(existing);
}

async function resolveAttachmentPdf(
  item: UsableEmailAttachment,
): Promise<{ pdfBuffer: Buffer; finalFileName: string } | null> {
  if (item.kind !== "image") {
    return { pdfBuffer: item.att.content, finalFileName: item.att.filename };
  }
  try {
    const pdfBuffer = await convertImageBufferToA4Pdf(item.att.content, item.att.contentType);
    const finalFileName = item.att.filename.replace(/\.[^.]+$/, "") + ".pdf";
    return { pdfBuffer, finalFileName };
  } catch (convertErr) {
    console.warn(
      `[email-invoice-sync] Failed to convert image attachment "${item.att.filename}" to PDF`,
      convertErr,
    );
    return null;
  }
}

function buildPendingEmailInvoiceDocument(params: {
  mailbox: ImapMailboxName;
  email: ParsedSyncEmail;
  fileId: ObjectId;
  finalFileName: string;
  hash: string;
  filterScore: number;
  now: number;
}): Record<string, unknown> {
  const { mailbox, email, fileId, finalFileName, hash, filterScore, now } = params;

  return {
    mailbox,
    imapUid: email.uid,
    messageId: email.messageId,
    emailDateMs: email.dateMs,
    fromName: email.fromName,
    fromEmail: email.fromEmail,
    subject: email.subject,
    fileId,
    fileName: finalFileName,
    mimeType: "application/pdf",
    sha256: hash,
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
    quarterKey: computeQuarterKeyFromMs(email.dateMs),
    notes: null,
    filterScore,
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Phase 1 email ingestion: stores the PDF in MongoDB GridFS and inserts a raw record without AI
 * fiscal data so AI scanning runs in Phase 2 and can always be retried on error.
 */
async function ingestEmailAttachment(params: {
  context: EmailIngestionContext;
  email: ParsedSyncEmail;
  item: UsableEmailAttachment;
  filterScore: number;
  now: number;
  counters: MailboxSyncCounters;
}): Promise<void> {
  const { context, email, item, filterScore, now, counters } = params;
  const resolved = await resolveAttachmentPdf(item);
  if (!resolved) return;

  const { pdfBuffer, finalFileName } = resolved;
  const hash = sha256Buffer(pdfBuffer);
  const existingHash = await context.invoicesCol.findOne(
    { sha256: hash, status: { $ne: "discarded" } },
    { projection: { _id: 1 } },
  );
  if (existingHash) {
    counters.skippedDuplicateCount += 1;
    return;
  }

  const storePdf = context.storePdf ?? storePdfInGridFs;
  const fileId = await storePdf(context.db, pdfBuffer, finalFileName, {
    mailbox: context.mailbox,
    sha256: hash,
    fromEmail: email.fromEmail,
  });

  const inserted = await context.invoicesCol.insertOne(
    buildPendingEmailInvoiceDocument({
      mailbox: context.mailbox,
      email,
      fileId,
      finalFileName,
      hash,
      filterScore,
      now,
    }),
  );
  const insertedId = asIdString(inserted.insertedId);
  if (insertedId) context.importedInvoiceIds.push(insertedId);
  counters.importedCount += 1;
}

export async function ingestMailboxEmail(
  context: EmailIngestionContext,
  email: ParsedSyncEmail,
  counters: MailboxSyncCounters,
): Promise<void> {
  if (await isDuplicateMailboxEmail(context.invoicesCol, context.mailbox, email)) {
    counters.skippedDuplicateCount += 1;
    return;
  }

  const scoring = scoreEmailForInvoice(email, context.mailbox, context.knownSupplierEmails);
  if (!scoring.accept) {
    counters.discardedNoiseCount += 1;
    return;
  }

  const usable = email.attachments
    .map((att) => ({ att, kind: classifyEmailAttachment(att, email.htmlBody) }))
    .filter((entry): entry is UsableEmailAttachment => entry.kind !== "ignore");

  const now = Date.now();
  if (usable.length === 0) {
    counters.discardedNoiseCount += 1;
    return;
  }

  for (const item of usable) {
    await ingestEmailAttachment({
      context,
      email,
      item,
      filterScore: scoring.score,
      now,
      counters,
    });
  }
}
