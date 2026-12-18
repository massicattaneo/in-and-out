import {
  adminEmailSyncStatusResponseSchema,
  adminListSupplierInvoicesResponseSchema,
  adminSyncEmailInvoicesResponseSchema,
  apiError,
  emailSyncRunSchema,
  supplierInvoiceSchema,
  type AdminEmailSyncStatusResponse,
  type AdminListSupplierInvoicesInput,
  type AdminListSupplierInvoicesResponse,
  type AdminSyncEmailInvoicesInput,
  type AdminSyncEmailInvoicesResponse,
  type AdminUpdateSupplierInvoiceInput,
  type ApiError,
  type BbvaVatProfile,
  type EmailMailboxStatus,
  type EmailSyncRun,
  type ImapMailboxName,
  type QuarterKey,
  type SupplierInvoice,
  type SupplierInvoiceStatus,
  type SupplierInvoiceSuggestedBbva,
  type SupplierInvoiceVatLine,
} from "@in-and-out/domain";
import { createHash } from "crypto";
import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import { GridFSBucket, ObjectId, type Db } from "mongodb";
import { errAsync, ResultAsync } from "neverthrow";
import { PDFDocument } from "pdf-lib";
import { Readable } from "stream";
import type { EmailInvoicesEnvConfig, ImapMailboxConfig } from "../config/env.js";
import {
  extractSupplierInvoiceData,
  isInvoiceAiConfigured,
  runInvoiceAiFallbackDetailed,
  type InvoiceAiFallbackConfig,
} from "./supplierInvoiceParser.js";
import { normalizeLinkedIdArray, type LinkedSupplierInvoiceTax } from "./vatCalculator.js";

export const SUPPLIER_INVOICES_COLLECTION = "supplier_invoices";
export const EMAIL_SYNC_RUNS_COLLECTION = "email_sync_runs";
export const SUPPLIER_INVOICE_FILES_BUCKET = "supplier_invoice_files";

export const MAX_ATTACHMENT_BYTES = 15 * 1024 * 1024; // 15 MB
export const MIN_IMAGE_INVOICE_BYTES = 25 * 1024; // 25 KB
export const INFO_MAILBOX_SCORE_THRESHOLD = 45;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface NormalizedEmailAttachment {
  filename: string;
  contentType: string;
  contentDisposition: string;
  cid?: string;
  size: number;
  content: Buffer;
}

export interface ParsedSyncEmail {
  uid: number;
  messageId: string | null;
  dateMs: number;
  fromName: string;
  fromEmail: string;
  subject: string;
  textBody: string;
  htmlBody: string;
  attachments: NormalizedEmailAttachment[];
}

export type ImapEmailFetcher = (
  config: ImapMailboxConfig,
  window: { sinceDate: Date; beforeDate: Date },
) => Promise<ParsedSyncEmail[]>;

export interface BbvaCandidateDoc {
  id: string;
  date: number;
  description: string;
  amount: number;
  linkedInvoiceId: string | null;
  linkedInvoiceIds?: string[];
}

function fromMongoPromise<T>(promise: Promise<T>, message: string): ResultAsync<T, ApiError> {
  return ResultAsync.fromPromise(promise, (error) =>
    apiError({
      code: "INTERNAL_SERVER_ERROR",
      service: "mongodb",
      message,
      originalError: error,
    }),
  );
}

function asIdString(raw: unknown): string {
  if (!raw) return "";
  if (typeof raw === "string") return raw;
  if (raw instanceof ObjectId) return raw.toHexString();
  if (typeof raw === "object" && "toString" in raw && typeof raw.toString === "function") {
    return raw.toString();
  }
  return "";
}

function toObjectIdIfValid(id: string): ObjectId | string {
  return ObjectId.isValid(id) ? new ObjectId(id) : id;
}

export function computeQuarterKeyFromMs(timestampMs: number): QuarterKey {
  const d = new Date(timestampMs);
  const year = d.getUTCFullYear();
  const quarter = Math.floor(d.getUTCMonth() / 3) + 1;
  return `${year}-Q${quarter}` as QuarterKey;
}

export function sha256Buffer(buffer: Buffer): string {
  return createHash("sha256").update(buffer).digest("hex");
}

const SIGNATURE_FILENAME_PATTERN =
  /^(?:image\d{3,4}|outlook-[a-z0-9]+|logo|firma|signature|banner|icon|social|facebook|instagram|twitter|linkedin|whatsapp|tiktok|youtube)/i;

/**
 * Returns true if an image attachment looks like an email signature, logo, or inline tracking asset.
 */
export function isSignatureOrNoiseImage(att: NormalizedEmailAttachment, htmlBody = ""): boolean {
  if (att.contentDisposition.toLowerCase() === "inline") return true;
  if (att.cid && htmlBody.includes(`cid:${att.cid}`)) return true;
  if (att.size < MIN_IMAGE_INVOICE_BYTES) return true;
  const baseName = att.filename.replace(/\.[^.]+$/, "").trim();
  if (SIGNATURE_FILENAME_PATTERN.test(baseName)) return true;
  return false;
}

/**
 * Classifies an email attachment into `"pdf"`, `"image"` (convertible to PDF), or `"ignore"`.
 */
export function classifyEmailAttachment(
  att: NormalizedEmailAttachment,
  htmlBody = "",
): "pdf" | "image" | "ignore" {
  if (att.size <= 0 || att.size > MAX_ATTACHMENT_BYTES) return "ignore";
  const lowerName = att.filename.toLowerCase();
  const lowerType = att.contentType.toLowerCase();

  // Explicitly skip non-document attachments
  if (/\.(?:eml|ics|vcf|p7s|sig|asc|xml|zip|rar|exe|js|html?)$/i.test(lowerName)) {
    return "ignore";
  }

  if (lowerType === "application/pdf" || lowerName.endsWith(".pdf")) {
    return "pdf";
  }

  const isSupportedImage =
    lowerType === "image/jpeg" ||
    lowerType === "image/jpg" ||
    lowerType === "image/png" ||
    /\.(?:jpe?g|png)$/i.test(lowerName);

  if (isSupportedImage && !isSignatureOrNoiseImage(att, htmlBody)) {
    return "image";
  }

  return "ignore";
}

const SUBJECT_OR_FILE_INVOICE_KEYWORDS =
  /\b(?:factura|facturas|fra\.?|invoice|recibo|albar[aá]n|ticket|liquidaci[oó]n|abono|rectificativa|comprobante|pedido|extracto|cuota|cargo)\b/i;

const BODY_FISCAL_KEYWORDS =
  /\b(?:nif|cif|b93140986|hidime|base\s*imponible|iva\s*21|total\s*factura|importe\s*total|cuota\s*iva|retenci[oó]n\s*irpf|inversi[oó]n\s+del\s+sujeto\s+pasivo|reverse\s+charge)\b/i;

const NOISE_SENDER_PATTERN =
  /^(?:no-?reply@inandoutbelleza|reservas@inandoutbelleza|newsletter@|marketing@|promo@|promociones@|noticias@|social@|notifications@facebookmail\.com|notify@twitter\.com)/i;

const NOISE_SUBJECT_PATTERN =
  /\b(?:nueva\s+reserva|cita\s+confirmada|cancelaci[oó]n\s+de\s+cita|recordatorio\s+de\s+cita|suscripci[oó]n|unsubscribe|oferta\s+especial|black\s+friday|descuento\s+exclusivo)\b/i;

/**
 * Scores an email to decide whether it is a supplier invoice candidate.
 * - `facturas`: permissive (imports almost everything, flags missing attachments).
 * - `info`: selective scored filter to reject client bookings, newsletters, and noise.
 */
export function scoreEmailForInvoice(
  email: ParsedSyncEmail,
  mailbox: ImapMailboxName,
  knownSupplierEmails: ReadonlySet<string>,
): { accept: boolean; score: number; reason: string } {
  const usableAttachments = email.attachments.filter(
    (att) => classifyEmailAttachment(att, email.htmlBody) !== "ignore",
  );
  const hasPdf = usableAttachments.some(
    (att) => classifyEmailAttachment(att, email.htmlBody) === "pdf",
  );
  const hasImage = usableAttachments.some(
    (att) => classifyEmailAttachment(att, email.htmlBody) === "image",
  );

  const fileNamesText = email.attachments.map((a) => a.filename).join(" ");
  const subjectAndFiles = `${email.subject} ${fileNamesText}`;
  const bodySample = `${email.textBody.slice(0, 4000)} ${email.htmlBody.slice(0, 4000)}`;
  const normalizedFrom = email.fromEmail.toLowerCase().trim();

  if (mailbox === "facturas") {
    if (hasPdf) return { accept: true, score: 100, reason: "facturas_mailbox_pdf" };
    if (hasImage) return { accept: true, score: 85, reason: "facturas_mailbox_image" };
    if (
      SUBJECT_OR_FILE_INVOICE_KEYWORDS.test(subjectAndFiles) ||
      BODY_FISCAL_KEYWORDS.test(bodySample)
    ) {
      return { accept: true, score: 65, reason: "facturas_mailbox_no_attachment" };
    }
    return { accept: false, score: 15, reason: "facturas_conversation_without_attachment" };
  }

  // `info` mailbox: strict noise filter + positive scoring
  if (NOISE_SENDER_PATTERN.test(normalizedFrom) && !hasPdf) {
    return { accept: false, score: 0, reason: "noise_sender" };
  }
  if (NOISE_SUBJECT_PATTERN.test(email.subject) && !hasPdf) {
    return { accept: false, score: 0, reason: "noise_subject" };
  }

  let score = 0;
  const reasons: string[] = [];

  if (hasPdf) {
    score += 40;
    reasons.push("pdf");
  } else if (hasImage) {
    score += 25;
    reasons.push("image");
  }

  if (SUBJECT_OR_FILE_INVOICE_KEYWORDS.test(subjectAndFiles)) {
    score += 30;
    reasons.push("keyword");
  }

  if (BODY_FISCAL_KEYWORDS.test(bodySample)) {
    score += 30;
    reasons.push("fiscal_body");
  }

  if (normalizedFrom && knownSupplierEmails.has(normalizedFrom)) {
    score += 40;
    reasons.push("known_supplier");
  }

  return {
    accept: score >= INFO_MAILBOX_SCORE_THRESHOLD,
    score,
    reason: reasons.join("+") || "below_threshold",
  };
}

/**
 * Converts a JPG or PNG image buffer into a clean A4 PDF using `pdf-lib`.
 */
export async function convertImageBufferToA4Pdf(
  imageBuffer: Buffer,
  mimeType: string,
): Promise<Buffer> {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595.28, 841.89]); // A4 in points
  const lower = mimeType.toLowerCase();
  const embedded = lower.includes("png")
    ? await pdfDoc.embedPng(imageBuffer)
    : await pdfDoc.embedJpg(imageBuffer);

  const margin = 28;
  const maxWidth = page.getWidth() - margin * 2;
  const maxHeight = page.getHeight() - margin * 2;
  const scale = Math.min(maxWidth / embedded.width, maxHeight / embedded.height, 1);
  const drawWidth = embedded.width * scale;
  const drawHeight = embedded.height * scale;

  page.drawImage(embedded, {
    x: (page.getWidth() - drawWidth) / 2,
    y: page.getHeight() - margin - drawHeight,
    width: drawWidth,
    height: drawHeight,
  });

  const bytes = await pdfDoc.save();
  return Buffer.from(bytes);
}

function tokenizeSupplier(raw: string): string[] {
  return raw
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(
      (token) =>
        token.length >= 4 &&
        !/^(?:slu|sl|sa|sau|spain|espana|malaga|madrid|facturas|info|gmail|hotmail)$/.test(token),
    );
}

/**
 * Suggests candidate negative BBVA entries matching a supplier invoice by amount, date, and supplier name.
 */
export function computeSuggestedBbvaMatches(
  invoice: {
    totalEur: number | null;
    invoiceDateMs: number | null;
    emailDateMs: number;
    supplierName: string | null;
    fromName: string;
  },
  bbvaDocs: readonly BbvaCandidateDoc[],
): SupplierInvoiceSuggestedBbva[] {
  const refDateMs = invoice.invoiceDateMs ?? invoice.emailDateMs;
  const maxDaysWindow = invoice.invoiceDateMs ? 18 : 24;
  const supplierTokens = tokenizeSupplier(`${invoice.supplierName ?? ""} ${invoice.fromName}`);

  const candidates: SupplierInvoiceSuggestedBbva[] = [];

  for (const bbva of bbvaDocs) {
    if (bbva.amount >= 0) continue;
    const bbvaLinkedIds = normalizeLinkedIdArray(bbva.linkedInvoiceIds, bbva.linkedInvoiceId);
    if (bbvaLinkedIds.length > 0) continue;

    const absAmount = Math.abs(bbva.amount);
    const diffDays = Math.abs(bbva.date - refDateMs) / DAY_MS;
    if (diffDays > maxDaysWindow) continue;

    let score = 0;
    const reasons: string[] = [];

    if (invoice.totalEur !== null && invoice.totalEur > 0) {
      const diffEur = Math.abs(invoice.totalEur - absAmount);
      if (diffEur <= 0.05) {
        score += 70;
        reasons.push("Importe exacto");
      } else if (diffEur <= 1.0) {
        score += 35;
        reasons.push("Importe muy cercano");
      } else {
        continue;
      }
    }

    const descNorm = bbva.description
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
    const matchedToken = supplierTokens.find((token) => descNorm.includes(token));
    if (matchedToken) {
      score += 25;
      reasons.push("Proveedor coincide");
    }

    if (diffDays <= 5) {
      score += 10;
      reasons.push("Fecha próxima");
    } else if (diffDays <= 10) {
      score += 5;
    }

    if (score >= 45) {
      candidates.push({
        bbvaId: bbva.id,
        date: bbva.date,
        description: bbva.description,
        amount: bbva.amount,
        score,
        reason: reasons.join(" · "),
      });
    }
  }

  return candidates.sort((a, b) => b.score - a.score).slice(0, 5);
}

/**
 * Default read-only IMAP fetcher using `imapflow` + `mailparser`.
 * Strictly uses `readOnly: true` and `markSeen: false` so mailboxes are never modified.
 */
export async function fetchEmailsFromImap(
  config: ImapMailboxConfig,
  window: { sinceDate: Date; beforeDate: Date },
): Promise<ParsedSyncEmail[]> {
  const client = new ImapFlow({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth: {
      user: config.user,
      pass: config.pass,
    },
    logger: false,
  });

  await client.connect();
  const results: ParsedSyncEmail[] = [];

  try {
    const lock = await client.getMailboxLock("INBOX", { readOnly: true });
    try {
      const uids = await client.search(
        {
          since: window.sinceDate,
          before: window.beforeDate,
        },
        { uid: true },
      );

      if (!uids || uids.length === 0) return [];

      for await (const msg of client.fetch(
        uids,
        { uid: true, source: true, internalDate: true },
        { uid: true },
      )) {
        if (!msg.source) continue;
        const parsed = await simpleParser(msg.source);
        const fromEntry = parsed.from?.value?.[0];
        const emailDate =
          parsed.date instanceof Date
            ? parsed.date.getTime()
            : msg.internalDate instanceof Date
              ? msg.internalDate.getTime()
              : Date.now();

        const attachments: NormalizedEmailAttachment[] = (parsed.attachments ?? []).map((att) => ({
          filename: att.filename || "adjunto",
          contentType: att.contentType || "application/octet-stream",
          contentDisposition: att.contentDisposition || "attachment",
          cid: att.cid || undefined,
          size: att.size ?? att.content.byteLength,
          content: Buffer.isBuffer(att.content) ? att.content : Buffer.from(att.content),
        }));

        results.push({
          uid: msg.uid,
          messageId: parsed.messageId?.trim() || null,
          dateMs: emailDate,
          fromName: fromEntry?.name?.trim() || "",
          fromEmail: fromEntry?.address?.trim().toLowerCase() || "",
          subject: parsed.subject?.trim() || "",
          textBody: parsed.text || "",
          htmlBody: typeof parsed.html === "string" ? parsed.html : "",
          attachments,
        });
      }
    } finally {
      lock.release();
    }
  } finally {
    await client.logout().catch(() => undefined);
  }

  return results;
}

export async function storePdfInGridFs(
  db: Db,
  buffer: Buffer,
  filename: string,
  metadata: Record<string, unknown>,
): Promise<ObjectId> {
  const bucket = new GridFSBucket(db, { bucketName: SUPPLIER_INVOICE_FILES_BUCKET });
  return new Promise<ObjectId>((resolve, reject) => {
    const uploadStream = bucket.openUploadStream(filename, {
      metadata: {
        ...metadata,
        contentType: "application/pdf",
      },
    });
    uploadStream.on("error", reject);
    uploadStream.on("finish", () => resolve(uploadStream.id as ObjectId));
    Readable.from(buffer).pipe(uploadStream);
  });
}

export async function readPdfFromGridFs(db: Db, fileId: string): Promise<Buffer | null> {
  if (!ObjectId.isValid(fileId)) return null;
  const bucket = new GridFSBucket(db, { bucketName: SUPPLIER_INVOICE_FILES_BUCKET });
  const objectId = new ObjectId(fileId);
  const existing = await bucket.find({ _id: objectId }).limit(1).toArray();
  if (existing.length === 0) return null;

  return new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    const stream = bucket.openDownloadStream(objectId);
    stream.on("data", (chunk: Buffer) => chunks.push(chunk));
    stream.on("error", reject);
    stream.on("end", () => resolve(Buffer.concat(chunks)));
  });
}

function normalizeEmailSyncRun(doc: Record<string, unknown>): EmailSyncRun | null {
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
    discardedNoiseCount: doc.discardedNoiseCount ?? 0,
    missingAttachmentCount: doc.missingAttachmentCount ?? 0,
    error: typeof doc.error === "string" ? doc.error : null,
  });
  return parsed.success ? parsed.data : null;
}

function normalizeSupplierInvoiceDoc(
  doc: Record<string, unknown>,
  suggestedBbvaMatches: SupplierInvoiceSuggestedBbva[] = [],
): SupplierInvoice | null {
  const id = asIdString(doc._id);
  if (!id) return null;
  const linkedBbvaIds = normalizeLinkedIdArray(
    Array.isArray(doc.linkedBbvaIds)
      ? doc.linkedBbvaIds.filter((v): v is string => typeof v === "string")
      : undefined,
    typeof doc.linkedBbvaId === "string" ? doc.linkedBbvaId : null,
  );
  const parsed = supplierInvoiceSchema.safeParse({
    id,
    mailbox: doc.mailbox ?? "manual",
    imapUid: typeof doc.imapUid === "number" ? doc.imapUid : null,
    messageId: typeof doc.messageId === "string" ? doc.messageId : null,
    emailDateMs: typeof doc.emailDateMs === "number" ? doc.emailDateMs : Date.now(),
    fromName: typeof doc.fromName === "string" ? doc.fromName : "",
    fromEmail: typeof doc.fromEmail === "string" ? doc.fromEmail : "",
    subject: typeof doc.subject === "string" ? doc.subject : "",
    fileId: doc.fileId ? asIdString(doc.fileId) : null,
    fileName: typeof doc.fileName === "string" ? doc.fileName : null,
    mimeType: typeof doc.mimeType === "string" ? doc.mimeType : null,
    sha256: typeof doc.sha256 === "string" ? doc.sha256 : null,
    pageCount: typeof doc.pageCount === "number" ? doc.pageCount : null,
    status: doc.status ?? "pending_review",
    extractionStatus: doc.extractionStatus ?? "needs_manual_data",
    invoiceDateMs: typeof doc.invoiceDateMs === "number" ? doc.invoiceDateMs : null,
    invoiceNumber: typeof doc.invoiceNumber === "string" ? doc.invoiceNumber : null,
    supplierName: typeof doc.supplierName === "string" ? doc.supplierName : null,
    supplierNif: typeof doc.supplierNif === "string" ? doc.supplierNif : null,
    baseEur: typeof doc.baseEur === "number" ? doc.baseEur : null,
    vatRate: typeof doc.vatRate === "number" ? doc.vatRate : null,
    vatEur: typeof doc.vatEur === "number" ? doc.vatEur : null,
    irpfEur: typeof doc.irpfEur === "number" ? doc.irpfEur : null,
    totalEur: typeof doc.totalEur === "number" ? doc.totalEur : null,
    vatProfile: doc.vatProfile ?? "standard_21",
    vatLines: Array.isArray(doc.vatLines) ? doc.vatLines : [],
    linkedBbvaId: linkedBbvaIds[0] ?? null,
    linkedBbvaIds,
    suggestedBbvaMatches,
    quarterKey: typeof doc.quarterKey === "string" ? doc.quarterKey : null,
    notes: typeof doc.notes === "string" ? doc.notes : null,
    filterScore: typeof doc.filterScore === "number" ? doc.filterScore : null,
    createdAt: typeof doc.createdAt === "number" ? doc.createdAt : Date.now(),
    updatedAt: typeof doc.updatedAt === "number" ? doc.updatedAt : Date.now(),
  });
  return parsed.success ? parsed.data : null;
}

function buildAiFallbackConfig(
  config?: EmailInvoicesEnvConfig,
  forceEnabled = false,
): InvoiceAiFallbackConfig {
  return {
    enabled: forceEnabled || Boolean(config?.aiFallbackEnabled),
    provider: config?.aiProvider ?? "gemini",
    apiKey: config?.geminiApiKey,
    model: config?.geminiModel,
    ollamaBaseUrl: config?.ollamaBaseUrl,
    ollamaModel: config?.ollamaModel,
    ollamaStructuringModel: config?.ollamaStructuringModel,
  };
}

export function getEmailSyncStatus(
  db: Db,
  config?: EmailInvoicesEnvConfig,
): ResultAsync<AdminEmailSyncStatusResponse, ApiError> {
  return fromMongoPromise(
    Promise.all([
      db
        .collection<Record<string, unknown>>(EMAIL_SYNC_RUNS_COLLECTION)
        .find({ mailbox: "facturas" })
        .sort({ startedAt: -1 })
        .limit(1)
        .toArray(),
      db
        .collection<Record<string, unknown>>(EMAIL_SYNC_RUNS_COLLECTION)
        .find({ mailbox: "info" })
        .sort({ startedAt: -1 })
        .limit(1)
        .toArray(),
    ]),
    "Failed to load email sync status",
  ).map(([facturasRuns, infoRuns]) => {
    const mailboxes: EmailMailboxStatus[] = [
      {
        mailbox: "facturas",
        configured: Boolean(config?.facturas),
        userEmail: config?.facturas?.user ?? null,
        lastRun: facturasRuns[0] ? normalizeEmailSyncRun(facturasRuns[0]) : null,
      },
      {
        mailbox: "info",
        configured: Boolean(config?.info),
        userEmail: config?.info?.user ?? null,
        lastRun: infoRuns[0] ? normalizeEmailSyncRun(infoRuns[0]) : null,
      },
    ];
    const aiReady = isInvoiceAiConfigured(buildAiFallbackConfig(config, true));
    return adminEmailSyncStatusResponseSchema.parse({
      mailboxes,
      aiFallbackEnabled: Boolean(config?.aiFallbackEnabled && aiReady),
      aiAvailable: aiReady,
    });
  });
}

/**
 * Synchronizes invoices from configured DonDominio IMAP mailboxes (`facturas@...` and/or `info@...`)
 * for the selected period, with two-level deduplication and GridFS PDF storage.
 */
export function syncEmailInvoices(
  db: Db,
  input: AdminSyncEmailInvoicesInput,
  config?: EmailInvoicesEnvConfig,
  options: { imapFetcher?: ImapEmailFetcher } = {},
): ResultAsync<AdminSyncEmailInvoicesResponse, ApiError> {
  const requestedMailboxes: ImapMailboxName[] = input.mailboxes ?? ["facturas", "info"];
  const fetcher = options.imapFetcher ?? fetchEmailsFromImap;
  const aiFallback = buildAiFallbackConfig(config, false);

  return fromMongoPromise(
    (async () => {
      const invoicesCol = db.collection<Record<string, unknown>>(SUPPLIER_INVOICES_COLLECTION);
      const runsCol = db.collection<Record<string, unknown>>(EMAIL_SYNC_RUNS_COLLECTION);

      // Load confirmed supplier sender emails for `info` mailbox whitelist bonus
      const confirmedSenders = await invoicesCol
        .find({ status: "confirmed", fromEmail: { $ne: "" } }, { projection: { fromEmail: 1 } })
        .toArray();
      const knownSupplierEmails = new Set<string>(
        confirmedSenders
          .map((d) => (typeof d.fromEmail === "string" ? d.fromEmail.toLowerCase().trim() : ""))
          .filter(Boolean),
      );

      const sinceDate = new Date(input.fromMs - 10 * DAY_MS);
      const beforeDate = new Date(input.toMs + 16 * DAY_MS);
      const runs: EmailSyncRun[] = [];

      for (const mailbox of requestedMailboxes) {
        const mailboxConfig = mailbox === "facturas" ? config?.facturas : config?.info;
        const startedAt = Date.now();
        let scannedCount = 0;
        let importedCount = 0;
        let skippedDuplicateCount = 0;
        let discardedNoiseCount = 0;
        let missingAttachmentCount = 0;
        let errorMsg: string | null = null;

        if (!mailboxConfig) {
          errorMsg = `Casilla "${mailbox}" no configurada en las variables de entorno.`;
        } else {
          try {
            const emails = await fetcher(mailboxConfig, { sinceDate, beforeDate });
            scannedCount = emails.length;

            for (const email of emails) {
              // Level 1 dedup: (mailbox, imapUid) or same messageId in this mailbox
              const dupQuery: Record<string, unknown>[] = [{ mailbox, imapUid: email.uid }];
              if (email.messageId) {
                dupQuery.push({ mailbox, messageId: email.messageId });
              }
              const alreadyEmail = await invoicesCol.findOne(
                { $or: dupQuery },
                { projection: { _id: 1 } },
              );
              if (alreadyEmail) {
                skippedDuplicateCount += 1;
                continue;
              }

              const scoring = scoreEmailForInvoice(email, mailbox, knownSupplierEmails);
              if (!scoring.accept) {
                discardedNoiseCount += 1;
                continue;
              }

              const usable = email.attachments
                .map((att) => ({ att, kind: classifyEmailAttachment(att, email.htmlBody) }))
                .filter(
                  (x): x is { att: NormalizedEmailAttachment; kind: "pdf" | "image" } =>
                    x.kind !== "ignore",
                );

              const now = Date.now();
              if (usable.length === 0) {
                // Save as missing_attachment so admin does not lose track of it
                await invoicesCol.insertOne({
                  mailbox,
                  imapUid: email.uid,
                  messageId: email.messageId,
                  emailDateMs: email.dateMs,
                  fromName: email.fromName,
                  fromEmail: email.fromEmail,
                  subject: email.subject,
                  fileId: null,
                  fileName: null,
                  mimeType: null,
                  sha256: null,
                  pageCount: null,
                  status: "missing_attachment",
                  extractionStatus: "needs_manual_data",
                  invoiceDateMs: null,
                  invoiceNumber: null,
                  supplierName: email.fromName || null,
                  supplierNif: null,
                  baseEur: null,
                  vatRate: null,
                  vatEur: null,
                  irpfEur: null,
                  totalEur: null,
                  vatProfile: "standard_21",
                  vatLines: [],
                  linkedBbvaId: null,
                  quarterKey: computeQuarterKeyFromMs(email.dateMs),
                  notes: null,
                  filterScore: scoring.score,
                  createdAt: now,
                  updatedAt: now,
                });
                missingAttachmentCount += 1;
                importedCount += 1;
                continue;
              }

              for (const item of usable) {
                let pdfBuffer: Buffer;
                let finalFileName = item.att.filename;

                if (item.kind === "image") {
                  try {
                    pdfBuffer = await convertImageBufferToA4Pdf(
                      item.att.content,
                      item.att.contentType,
                    );
                    finalFileName = item.att.filename.replace(/\.[^.]+$/, "") + ".pdf";
                  } catch {
                    continue;
                  }
                } else {
                  pdfBuffer = item.att.content;
                }

                // Level 2 dedup: cross-mailbox SHA-256 content hash
                const hash = sha256Buffer(pdfBuffer);
                const existingHash = await invoicesCol.findOne(
                  { sha256: hash },
                  { projection: { _id: 1 } },
                );
                if (existingHash) {
                  skippedDuplicateCount += 1;
                  continue;
                }

                const extracted = await extractSupplierInvoiceData(pdfBuffer, {
                  meta: {
                    fromName: email.fromName,
                    fromEmail: email.fromEmail,
                    subject: email.subject,
                    emailDateMs: email.dateMs,
                  },
                  aiFallback,
                });

                const fileId = await storePdfInGridFs(db, pdfBuffer, finalFileName, {
                  mailbox,
                  sha256: hash,
                  fromEmail: email.fromEmail,
                });

                const effectiveDateMs = extracted.invoiceDateMs ?? email.dateMs;
                await invoicesCol.insertOne({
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
                  filterScore: scoring.score,
                  createdAt: now,
                  updatedAt: now,
                });
                importedCount += 1;
              }
            }
          } catch (error) {
            errorMsg =
              error instanceof Error ? error.message : "Error desconocido al conectar por IMAP.";
          }
        }

        const finishedAt = Date.now();
        const runInsert = await runsCol.insertOne({
          mailbox,
          startedAt,
          finishedAt,
          fromMs: input.fromMs,
          toMs: input.toMs,
          scannedCount,
          importedCount,
          skippedDuplicateCount,
          discardedNoiseCount,
          missingAttachmentCount,
          error: errorMsg,
        });

        runs.push(
          emailSyncRunSchema.parse({
            id: asIdString(runInsert.insertedId),
            mailbox,
            startedAt,
            finishedAt,
            fromMs: input.fromMs,
            toMs: input.toMs,
            scannedCount,
            importedCount,
            skippedDuplicateCount,
            discardedNoiseCount,
            missingAttachmentCount,
            error: errorMsg,
          }),
        );
      }

      return adminSyncEmailInvoicesResponseSchema.parse({
        runs,
        totalScanned: runs.reduce((acc, r) => acc + r.scannedCount, 0),
        totalImported: runs.reduce((acc, r) => acc + r.importedCount, 0),
        totalSkippedDuplicate: runs.reduce((acc, r) => acc + r.skippedDuplicateCount, 0),
        totalDiscardedNoise: runs.reduce((acc, r) => acc + r.discardedNoiseCount, 0),
        totalMissingAttachment: runs.reduce((acc, r) => acc + r.missingAttachmentCount, 0),
      });
    })(),
    "Failed to sync email invoices",
  );
}

/**
 * Lists supplier invoices for the selected period with counts and live BBVA match suggestions.
 */
export function listSupplierInvoices(
  db: Db,
  input: AdminListSupplierInvoicesInput,
): ResultAsync<AdminListSupplierInvoicesResponse, ApiError> {
  return fromMongoPromise(
    Promise.all([
      db
        .collection<Record<string, unknown>>(SUPPLIER_INVOICES_COLLECTION)
        .find({
          $or: [
            { invoiceDateMs: { $gte: input.fromMs, $lte: input.toMs } },
            {
              invoiceDateMs: null,
              emailDateMs: { $gte: input.fromMs, $lte: input.toMs },
            },
          ],
        })
        .sort({ invoiceDateMs: -1, emailDateMs: -1 })
        .toArray(),
      db
        .collection<Record<string, unknown>>("bbva")
        .find({
          date: {
            $gte: input.fromMs - 20 * DAY_MS,
            $lte: input.toMs + 20 * DAY_MS,
          },
          amount: { $lt: 0 },
        })
        .project({
          _id: 1,
          date: 1,
          description: 1,
          amount: 1,
          linkedInvoiceId: 1,
          linkedInvoiceIds: 1,
        })
        .toArray(),
    ]),
    "Failed to list supplier invoices",
  ).map(([docs, rawBbva]) => {
    const bbvaCandidates: BbvaCandidateDoc[] = rawBbva
      .map((d) => {
        const linkedInvoiceIds = normalizeLinkedIdArray(
          Array.isArray(d.linkedInvoiceIds)
            ? d.linkedInvoiceIds.filter((v): v is string => typeof v === "string")
            : undefined,
          typeof d.linkedInvoiceId === "string" ? d.linkedInvoiceId : null,
        );
        return {
          id: asIdString(d._id),
          date: typeof d.date === "number" ? d.date : 0,
          description: typeof d.description === "string" ? d.description : "",
          amount: typeof d.amount === "number" ? d.amount : 0,
          linkedInvoiceId: linkedInvoiceIds[0] ?? null,
          linkedInvoiceIds,
        };
      })
      .filter((b) => Boolean(b.id) && b.amount < 0);

    const allItems: SupplierInvoice[] = [];
    for (const doc of docs) {
      const linkedBbvaIds = normalizeLinkedIdArray(
        Array.isArray(doc.linkedBbvaIds)
          ? doc.linkedBbvaIds.filter((v): v is string => typeof v === "string")
          : undefined,
        typeof doc.linkedBbvaId === "string" ? doc.linkedBbvaId : null,
      );
      const status = (doc.status ?? "pending_review") as SupplierInvoiceStatus;
      const suggestions =
        linkedBbvaIds.length === 0 && status !== "discarded"
          ? computeSuggestedBbvaMatches(
              {
                totalEur: typeof doc.totalEur === "number" ? doc.totalEur : null,
                invoiceDateMs: typeof doc.invoiceDateMs === "number" ? doc.invoiceDateMs : null,
                emailDateMs: typeof doc.emailDateMs === "number" ? doc.emailDateMs : Date.now(),
                supplierName: typeof doc.supplierName === "string" ? doc.supplierName : null,
                fromName: typeof doc.fromName === "string" ? doc.fromName : "",
              },
              bbvaCandidates,
            )
          : [];
      const normalized = normalizeSupplierInvoiceDoc(doc, suggestions);
      if (normalized) allItems.push(normalized);
    }

    const counts = {
      all: allItems.filter((i) => i.status !== "discarded").length,
      pendingReview: allItems.filter((i) => i.status === "pending_review").length,
      confirmed: allItems.filter((i) => i.status === "confirmed").length,
      unlinked: allItems.filter((i) => i.status !== "discarded" && i.linkedBbvaIds.length === 0)
        .length,
      missingAttachment: allItems.filter((i) => i.status === "missing_attachment").length,
      discarded: allItems.filter((i) => i.status === "discarded").length,
    };

    const filtered = allItems.filter((item) => {
      if (input.mailbox && item.mailbox !== input.mailbox) return false;
      if (input.status && item.status !== input.status) return false;
      if (
        input.unlinkedOnly &&
        (item.linkedBbvaIds.length > 0 || item.status === "discarded")
      ) {
        return false;
      }
      return true;
    });

    return adminListSupplierInvoicesResponseSchema.parse({
      items: filtered,
      counts,
    });
  });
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
    (async () => {
      const invoicesCol = db.collection<Record<string, unknown>>(SUPPLIER_INVOICES_COLLECTION);
      const bbvaCol = db.collection<Record<string, unknown>>("bbva");
      const invoiceOid = new ObjectId(input.id);

      const existing = await invoicesCol.findOne({ _id: invoiceOid });
      if (!existing) return null;

      const setFields: Record<string, unknown> = { updatedAt: Date.now() };
      if (input.status !== undefined) setFields.status = input.status;
      if (input.invoiceDateMs !== undefined) {
        setFields.invoiceDateMs = input.invoiceDateMs;
        const effectiveDate =
          input.invoiceDateMs ??
          (typeof existing.emailDateMs === "number" ? existing.emailDateMs : Date.now());
        setFields.quarterKey = computeQuarterKeyFromMs(effectiveDate);
      }
      if (input.invoiceNumber !== undefined) setFields.invoiceNumber = input.invoiceNumber;
      if (input.supplierName !== undefined) setFields.supplierName = input.supplierName;
      if (input.supplierNif !== undefined) setFields.supplierNif = input.supplierNif;
      if (input.baseEur !== undefined) setFields.baseEur = input.baseEur;
      if (input.vatRate !== undefined) setFields.vatRate = input.vatRate;
      if (input.vatEur !== undefined) setFields.vatEur = input.vatEur;
      if (input.irpfEur !== undefined) setFields.irpfEur = input.irpfEur;
      if (input.totalEur !== undefined) setFields.totalEur = input.totalEur;
      if (input.vatProfile !== undefined) setFields.vatProfile = input.vatProfile;
      if (input.vatLines !== undefined) {
        const cleanLines: SupplierInvoiceVatLine[] = input.vatLines
          .filter((l) => l.baseEur > 0 || l.vatEur > 0)
          .map((l) => ({
            rate: l.rate,
            baseEur: Math.round(l.baseEur * 100) / 100,
            vatEur: Math.round(l.vatEur * 100) / 100,
          }));
        setFields.vatLines = cleanLines;
        if (cleanLines.length > 0) {
          const sumBase = Math.round(cleanLines.reduce((acc, l) => acc + l.baseEur, 0) * 100) / 100;
          const sumVat = Math.round(cleanLines.reduce((acc, l) => acc + l.vatEur, 0) * 100) / 100;
          setFields.baseEur = sumBase;
          setFields.vatEur = sumVat;
          setFields.vatRate = cleanLines.length === 1 ? cleanLines[0]!.rate : null;
          if (input.totalEur === undefined) {
            const irpfVal =
              typeof input.irpfEur === "number"
                ? input.irpfEur
                : typeof existing.irpfEur === "number"
                  ? existing.irpfEur
                  : 0;
            setFields.totalEur = Math.round((sumBase + sumVat - irpfVal) * 100) / 100;
          }
        }
      }
      if (input.notes !== undefined) setFields.notes = input.notes;

      const nextBase = input.baseEur !== undefined ? input.baseEur : existing.baseEur;
      const nextTotal = input.totalEur !== undefined ? input.totalEur : existing.totalEur;
      if (typeof nextBase === "number" && typeof nextTotal === "number" && nextTotal > 0) {
        setFields.extractionStatus = "parsed";
      }

      // Bidirectional M:N BBVA linking (supports both `linkedBbvaIds` array and legacy `linkedBbvaId`)
      if (input.linkedBbvaIds !== undefined || input.linkedBbvaId !== undefined) {
        const previousBbvaIds = normalizeLinkedIdArray(
          Array.isArray(existing.linkedBbvaIds)
            ? existing.linkedBbvaIds.filter((v): v is string => typeof v === "string")
            : undefined,
          typeof existing.linkedBbvaId === "string" ? existing.linkedBbvaId : null,
        );
        const nextBbvaIds =
          input.linkedBbvaIds !== undefined
            ? normalizeLinkedIdArray(input.linkedBbvaIds, null)
            : input.linkedBbvaId
              ? [input.linkedBbvaId]
              : [];

        const removedBbvaIds = previousBbvaIds.filter((id) => !nextBbvaIds.includes(id));
        const addedBbvaIds = nextBbvaIds.filter((id) => !previousBbvaIds.includes(id));

        for (const bbvaId of removedBbvaIds) {
          const bbvaDoc = await bbvaCol.findOne({ _id: toObjectIdIfValid(bbvaId) as ObjectId });
          if (!bbvaDoc) continue;
          const remaining = normalizeLinkedIdArray(
            Array.isArray(bbvaDoc.linkedInvoiceIds)
              ? bbvaDoc.linkedInvoiceIds.filter((v): v is string => typeof v === "string")
              : undefined,
            typeof bbvaDoc.linkedInvoiceId === "string" ? bbvaDoc.linkedInvoiceId : null,
          ).filter((invId) => invId !== input.id);
          await bbvaCol.updateOne(
            { _id: bbvaDoc._id },
            {
              $set: {
                linkedInvoiceIds: remaining,
                linkedInvoiceId: remaining[0] ?? null,
              },
            },
          );
        }

        for (const bbvaId of addedBbvaIds) {
          const bbvaDoc = await bbvaCol.findOne({ _id: toObjectIdIfValid(bbvaId) as ObjectId });
          if (!bbvaDoc) continue;
          const merged = normalizeLinkedIdArray(
            [
              ...(Array.isArray(bbvaDoc.linkedInvoiceIds)
                ? bbvaDoc.linkedInvoiceIds.filter((v): v is string => typeof v === "string")
                : []),
              input.id,
            ],
            typeof bbvaDoc.linkedInvoiceId === "string" ? bbvaDoc.linkedInvoiceId : null,
          );
          await bbvaCol.updateOne(
            { _id: bbvaDoc._id },
            {
              $set: {
                linkedInvoiceIds: merged,
                linkedInvoiceId: merged[0] ?? null,
                reconciled: true,
                invoiceNotRequired: false,
              },
            },
          );
        }

        setFields.linkedBbvaIds = nextBbvaIds;
        setFields.linkedBbvaId = nextBbvaIds[0] ?? null;
        if (
          nextBbvaIds.length > 0 &&
          input.status === undefined &&
          existing.status === "pending_review"
        ) {
          setFields.status = "confirmed";
        }
      }

      await invoicesCol.updateOne({ _id: invoiceOid }, { $set: setFields });
      const updated = await invoicesCol.findOne({ _id: invoiceOid });
      return updated ? normalizeSupplierInvoiceDoc(updated) : null;
    })(),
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
      const lowerMime = args.mimeType.toLowerCase();
      const lowerName = args.fileName.toLowerCase();
      const isImage = lowerMime.startsWith("image/") || /\.(?:jpe?g|png)$/i.test(lowerName);

      const pdfBuffer = isImage
        ? await convertImageBufferToA4Pdf(args.fileBuffer, lowerMime)
        : args.fileBuffer;
      const finalFileName = isImage
        ? args.fileName.replace(/\.[^.]+$/, "") + ".pdf"
        : args.fileName;
      const hash = sha256Buffer(pdfBuffer);

      const extracted = await extractSupplierInvoiceData(pdfBuffer, {
        aiFallback: args.aiFallback,
      });

      const fileId = await storePdfInGridFs(db, pdfBuffer, finalFileName, {
        mailbox: "manual",
        sha256: hash,
      });

      const invoicesCol = db.collection<Record<string, unknown>>(SUPPLIER_INVOICES_COLLECTION);
      const now = Date.now();

      if (args.attachToInvoiceId && ObjectId.isValid(args.attachToInvoiceId)) {
        const oid = new ObjectId(args.attachToInvoiceId);
        const existing = await invoicesCol.findOne({ _id: oid });
        if (existing) {
          const effectiveDate =
            extracted.invoiceDateMs ??
            (typeof existing.emailDateMs === "number" ? existing.emailDateMs : now);
          await invoicesCol.updateOne(
            { _id: oid },
            {
              $set: {
                fileId,
                fileName: finalFileName,
                mimeType: "application/pdf",
                sha256: hash,
                pageCount: extracted.pageCount,
                status: "pending_review",
                extractionStatus: extracted.extractionStatus,
                invoiceDateMs: extracted.invoiceDateMs ?? existing.invoiceDateMs ?? null,
                invoiceNumber: extracted.invoiceNumber ?? existing.invoiceNumber ?? null,
                supplierName: extracted.supplierName ?? existing.supplierName ?? null,
                supplierNif: extracted.supplierNif ?? existing.supplierNif ?? null,
                baseEur: extracted.baseEur ?? existing.baseEur ?? null,
                vatRate: extracted.vatRate ?? existing.vatRate ?? null,
                vatEur: extracted.vatEur ?? existing.vatEur ?? null,
                irpfEur: extracted.irpfEur ?? existing.irpfEur ?? null,
                totalEur: extracted.totalEur ?? existing.totalEur ?? null,
                vatProfile: extracted.vatProfile,
                vatLines:
                  extracted.vatLines.length > 0
                    ? extracted.vatLines
                    : Array.isArray(existing.vatLines)
                      ? existing.vatLines
                      : [],
                quarterKey: computeQuarterKeyFromMs(effectiveDate),
                updatedAt: now,
              },
            },
          );
          const updated = await invoicesCol.findOne({ _id: oid });
          if (updated) {
            const norm = normalizeSupplierInvoiceDoc(updated);
            if (norm) return norm;
          }
        }
      }

      const effectiveDateMs = extracted.invoiceDateMs ?? args.defaultDateMs ?? now;
      const inserted = await invoicesCol.insertOne({
        mailbox: "manual",
        imapUid: null,
        messageId: null,
        emailDateMs: args.defaultDateMs ?? now,
        fromName: extracted.supplierName ?? "Subida manual",
        fromEmail: "",
        subject: finalFileName,
        fileId,
        fileName: finalFileName,
        mimeType: "application/pdf",
        sha256: hash,
        pageCount: extracted.pageCount,
        status: "pending_review",
        extractionStatus: extracted.extractionStatus,
        invoiceDateMs: extracted.invoiceDateMs ?? args.defaultDateMs ?? null,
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
    })(),
    "Failed to upload supplier invoice",
  );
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
  const aiConfig = buildAiFallbackConfig(config, true);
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
    (async () => {
      const invoicesCol = db.collection<Record<string, unknown>>(SUPPLIER_INVOICES_COLLECTION);
      const oid = new ObjectId(invoiceId);
      const existing = await invoicesCol.findOne({ _id: oid });
      if (!existing) return { error: "Factura recibida no encontrada." as const };
      if (!existing.fileId)
        return { error: "Esta factura no tiene un PDF adjunto para leer con IA." as const };

      const fileId = asIdString(existing.fileId);
      const pdfBuffer = await readPdfFromGridFs(db, fileId);
      if (!pdfBuffer)
        return { error: "No se encontró el archivo PDF en el almacenamiento." as const };

      const aiResult = await runInvoiceAiFallbackDetailed(pdfBuffer, "application/pdf", aiConfig);
      if (!aiResult.ok) {
        return {
          error: aiResult.error,
        };
      }
      const aiData = aiResult.data;

      const vatLines: SupplierInvoiceVatLine[] =
        aiData.vatLines && aiData.vatLines.length > 0
          ? aiData.vatLines.filter((l) => l.baseEur > 0 || l.vatEur > 0)
          : [];
      const sumBase =
        vatLines.length >= 2
          ? Math.round(vatLines.reduce((acc, l) => acc + l.baseEur, 0) * 100) / 100
          : (aiData.baseEur ?? (typeof existing.baseEur === "number" ? existing.baseEur : null));
      const sumVat =
        vatLines.length >= 2
          ? Math.round(vatLines.reduce((acc, l) => acc + l.vatEur, 0) * 100) / 100
          : (aiData.vatEur ?? (typeof existing.vatEur === "number" ? existing.vatEur : null));
      const nextIrpf =
        aiData.irpfEur ?? (typeof existing.irpfEur === "number" ? existing.irpfEur : null);
      const nextTotal =
        aiData.totalEur ??
        (sumBase !== null && sumVat !== null
          ? Math.round(Math.max(0, sumBase + sumVat - (nextIrpf ?? 0)) * 100) / 100
          : typeof existing.totalEur === "number"
            ? existing.totalEur
            : null);
      const nextVatRate =
        vatLines.length >= 2
          ? null
          : (aiData.vatRate ?? (typeof existing.vatRate === "number" ? existing.vatRate : null));
      const nextDateMs =
        aiData.invoiceDateMs ??
        (typeof existing.invoiceDateMs === "number" ? existing.invoiceDateMs : null);
      const effectiveDateMs =
        nextDateMs ??
        (typeof existing.emailDateMs === "number" ? existing.emailDateMs : Date.now());

      let nextProfile: BbvaVatProfile = (
        typeof existing.vatProfile === "string" ? existing.vatProfile : "standard_21"
      ) as BbvaVatProfile;
      if (nextIrpf && nextIrpf > 0 && sumBase && sumBase > 0) {
        const ratio = nextIrpf / sumBase;
        nextProfile = ratio >= 0.175 ? "rent_21_irpf_19" : "professional_21_irpf_15";
      } else if (nextVatRate === 0) {
        nextProfile = "exempt_0";
      } else if (nextVatRate === 4) {
        nextProfile = "super_reduced_4";
      } else if (nextVatRate === 10) {
        nextProfile = "reduced_10";
      } else if (nextVatRate === 21) {
        nextProfile = "standard_21";
      }

      const nextExtractionStatus =
        nextTotal !== null && nextTotal > 0 && (sumBase !== null || sumVat !== null)
          ? "parsed"
          : "partial";

      await invoicesCol.updateOne(
        { _id: oid },
        {
          $set: {
            invoiceDateMs: nextDateMs,
            invoiceNumber: aiData.invoiceNumber ?? existing.invoiceNumber ?? null,
            supplierName: aiData.supplierName ?? existing.supplierName ?? null,
            supplierNif: aiData.supplierNif ?? existing.supplierNif ?? null,
            baseEur: sumBase,
            vatRate: nextVatRate,
            vatEur: sumVat,
            irpfEur: nextIrpf,
            totalEur: nextTotal,
            vatProfile: nextProfile,
            vatLines:
              vatLines.length > 0
                ? vatLines
                : sumBase !== null && sumVat !== null && nextVatRate !== null
                  ? [{ rate: nextVatRate, baseEur: sumBase, vatEur: sumVat }]
                  : [],
            extractionStatus: nextExtractionStatus,
            quarterKey: computeQuarterKeyFromMs(effectiveDateMs),
            updatedAt: Date.now(),
          },
        },
      );

      const updated = await invoicesCol.findOne({ _id: oid });
      const normalized = updated ? normalizeSupplierInvoiceDoc(updated) : null;
      return normalized
        ? { invoice: normalized }
        : { error: "Error al normalizar la factura." as const };
    })(),
    "Failed to extract supplier invoice with AI",
  ).andThen((res) =>
    "invoice" in res && res.invoice
      ? ResultAsync.fromSafePromise(Promise.resolve(res.invoice))
      : errAsync(
          apiError({
            code: "BAD_REQUEST",
            service: "adminFinance",
            message: "error" in res ? res.error : "Error al normalizar la factura.",
          }),
        ),
  );
}

/**
 * Loads linked supplier invoice tax payloads by ID so Plan 1's `computeBbvaEntryTax`
 * uses exact invoice base/VAT/IRPF values (`vatSource: "invoice"`).
 */
export async function loadLinkedSupplierInvoicesMap(
  db: Db,
  linkedInvoiceIds: readonly string[],
): Promise<Map<string, LinkedSupplierInvoiceTax>> {
  const map = new Map<string, LinkedSupplierInvoiceTax>();
  const validObjectIds = Array.from(new Set(linkedInvoiceIds))
    .filter((id) => ObjectId.isValid(id))
    .map((id) => new ObjectId(id));

  if (validObjectIds.length === 0) return map;

  const docs = await db
    .collection<Record<string, unknown>>(SUPPLIER_INVOICES_COLLECTION)
    .find(
      { _id: { $in: validObjectIds }, status: { $ne: "discarded" } },
      {
        projection: {
          _id: 1,
          vatProfile: 1,
          baseEur: 1,
          vatEur: 1,
          irpfEur: 1,
          totalEur: 1,
          vatLines: 1,
          linkedBbvaId: 1,
          linkedBbvaIds: 1,
        },
      },
    )
    .toArray();

  for (const doc of docs) {
    const id = asIdString(doc._id);
    if (!id) continue;
    const linkedBbvaIds = normalizeLinkedIdArray(
      Array.isArray(doc.linkedBbvaIds)
        ? doc.linkedBbvaIds.filter((v): v is string => typeof v === "string")
        : undefined,
      typeof doc.linkedBbvaId === "string" ? doc.linkedBbvaId : null,
    );
    if (typeof doc.baseEur === "number" && typeof doc.vatEur === "number") {
      map.set(id, {
        id,
        vatProfile: (typeof doc.vatProfile === "string"
          ? doc.vatProfile
          : "standard_21") as BbvaVatProfile,
        baseEur: doc.baseEur,
        vatEur: doc.vatEur,
        irpfEur: typeof doc.irpfEur === "number" ? doc.irpfEur : 0,
        totalEur: typeof doc.totalEur === "number" ? doc.totalEur : undefined,
        vatLines: Array.isArray(doc.vatLines) ? (doc.vatLines as SupplierInvoiceVatLine[]) : [],
        linkedBbvaIds,
      });
    }
  }

  return map;
}
