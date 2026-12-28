import type { ImapMailboxName } from "@in-and-out/domain";
import type { Collection, Db, ObjectId } from "mongodb";
import {
  extractSupplierInvoiceData,
  type ExtractedSupplierInvoice,
  type InvoiceAiConfig,
} from "../supplierInvoiceParser.js";
import { classifyEmailAttachment, scoreEmailForInvoice } from "./emailScoring.js";
import { findDuplicateInvoiceDoc } from "./invoiceDeduplication.js";
import {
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
  discardedNoiseCount: number;
  missingAttachmentCount: number;
}

export interface EmailIngestionContext {
  db: Db;
  invoicesCol: Collection<Record<string, unknown>>;
  mailbox: ImapMailboxName;
  knownSupplierEmails: ReadonlySet<string>;
  aiConfig: InvoiceAiConfig;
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

function buildImportedInvoiceDocument(params: {
  mailbox: ImapMailboxName;
  email: ParsedSyncEmail;
  fileId: ObjectId;
  finalFileName: string;
  hash: string;
  extracted: ExtractedSupplierInvoice;
  filterScore: number;
  now: number;
}): Record<string, unknown> {
  const { mailbox, email, fileId, finalFileName, hash, extracted, filterScore, now } = params;
  const effectiveDateMs = extracted.invoiceDateMs ?? email.dateMs;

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
    pageCount: extracted.pageCount,
    status: "pending_review",
    extractionStatus: extracted.extractionStatus,
    invoiceDateMs: extracted.invoiceDateMs,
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
    filterScore,
    createdAt: now,
    updatedAt: now,
  };
}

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
    { sha256: hash },
    { projection: { _id: 1 } },
  );
  if (existingHash) {
    counters.skippedDuplicateCount += 1;
    return;
  }

  const extracted = await extractSupplierInvoiceData(pdfBuffer, {
    mimeType: "application/pdf",
    meta: {
      fromName: email.fromName,
      fromEmail: email.fromEmail,
      subject: email.subject,
      emailDateMs: email.dateMs,
    },
    aiConfig: context.aiConfig,
  });

  const existingDuplicate = await findDuplicateInvoiceDoc(context.invoicesCol, {
    sha256: hash,
    supplierNif: extracted.supplierNif,
    invoiceNumber: extracted.invoiceNumber,
    totalEur: extracted.totalEur,
  });
  if (existingDuplicate) {
    counters.skippedDuplicateCount += 1;
    return;
  }

  const fileId = await storePdfInGridFs(context.db, pdfBuffer, finalFileName, {
    mailbox: context.mailbox,
    sha256: hash,
    fromEmail: email.fromEmail,
  });

  await context.invoicesCol.insertOne(
    buildImportedInvoiceDocument({
      mailbox: context.mailbox,
      email,
      fileId,
      finalFileName,
      hash,
      extracted,
      filterScore,
      now,
    }),
  );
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
