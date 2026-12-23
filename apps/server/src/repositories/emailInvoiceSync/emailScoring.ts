import type { ImapMailboxName } from "@in-and-out/domain";
import {
  INFO_MAILBOX_SCORE_THRESHOLD,
  MAX_ATTACHMENT_BYTES,
  MIN_IMAGE_INVOICE_BYTES,
  type NormalizedEmailAttachment,
  type ParsedSyncEmail,
} from "./invoiceStorage.js";

const SIGNATURE_FILENAME_PATTERN =
  /^(?:image\d{3,4}|outlook-[a-z0-9]+|logo|firma|signature|banner|icon|social|facebook|instagram|twitter|linkedin|whatsapp|tiktok|youtube)/i;

const SUBJECT_OR_FILE_INVOICE_KEYWORDS =
  /\b(?:factura|facturas|fra\.?|invoice|recibo|albar[aá]n|ticket|liquidaci[oó]n|abono|rectificativa|comprobante|pedido|extracto|cuota|cargo)\b/i;

const BODY_FISCAL_KEYWORDS =
  /\b(?:nif|cif|b93140986|hidime|base\s*imponible|iva\s*21|total\s*factura|importe\s*total|cuota\s*iva|retenci[oó]n\s*irpf|inversi[oó]n\s+del\s+sujeto\s+pasivo|reverse\s+charge)\b/i;

const NOISE_SENDER_PATTERN =
  /^(?:no-?reply@inandoutbelleza|reservas@inandoutbelleza|newsletter@|marketing@|promo@|promociones@|noticias@|social@|notifications@facebookmail\.com|notify@twitter\.com)/i;

const NOISE_SUBJECT_PATTERN =
  /\b(?:nueva\s+reserva|cita\s+confirmada|cancelaci[oó]n\s+de\s+cita|recordatorio\s+de\s+cita|suscripci[oó]n|unsubscribe|oferta\s+especial|black\s+friday|descuento\s+exclusivo)\b/i;

interface EmailScoringSignals {
  hasPdf: boolean;
  hasImage: boolean;
  subjectAndFiles: string;
  bodySample: string;
  normalizedFrom: string;
  subject: string;
}

export interface EmailInvoiceScoreResult {
  accept: boolean;
  score: number;
  reason: string;
}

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

function extractEmailScoringSignals(email: ParsedSyncEmail): EmailScoringSignals {
  const attachmentKinds = email.attachments.map((att) =>
    classifyEmailAttachment(att, email.htmlBody),
  );
  const fileNamesText = email.attachments.map((att) => att.filename).join(" ");

  return {
    hasPdf: attachmentKinds.includes("pdf"),
    hasImage: attachmentKinds.includes("image"),
    subjectAndFiles: `${email.subject} ${fileNamesText}`,
    bodySample: `${email.textBody.slice(0, 4000)} ${email.htmlBody.slice(0, 4000)}`,
    normalizedFrom: email.fromEmail.toLowerCase().trim(),
    subject: email.subject,
  };
}

function scoreFacturasMailboxEmail(signals: EmailScoringSignals): EmailInvoiceScoreResult {
  if (signals.hasPdf) return { accept: true, score: 100, reason: "facturas_mailbox_pdf" };
  if (signals.hasImage) return { accept: true, score: 85, reason: "facturas_mailbox_image" };
  const hasInvoiceText =
    SUBJECT_OR_FILE_INVOICE_KEYWORDS.test(signals.subjectAndFiles) ||
    BODY_FISCAL_KEYWORDS.test(signals.bodySample);
  if (hasInvoiceText) {
    return { accept: true, score: 65, reason: "facturas_mailbox_no_attachment" };
  }
  return { accept: false, score: 15, reason: "facturas_conversation_without_attachment" };
}

function rejectNoiseOnGeneralMailbox(signals: EmailScoringSignals): EmailInvoiceScoreResult | null {
  if (signals.hasPdf) return null;
  if (NOISE_SENDER_PATTERN.test(signals.normalizedFrom)) {
    return { accept: false, score: 0, reason: "noise_sender" };
  }
  if (NOISE_SUBJECT_PATTERN.test(signals.subject)) {
    return { accept: false, score: 0, reason: "noise_subject" };
  }
  return null;
}

function scoreGeneralMailboxEmail(
  signals: EmailScoringSignals,
  knownSupplierEmails: ReadonlySet<string>,
): EmailInvoiceScoreResult {
  const rejected = rejectNoiseOnGeneralMailbox(signals);
  if (rejected) return rejected;

  let score = 0;
  const reasons: string[] = [];

  if (signals.hasPdf) {
    score += 40;
    reasons.push("pdf");
  } else if (signals.hasImage) {
    score += 25;
    reasons.push("image");
  }

  if (SUBJECT_OR_FILE_INVOICE_KEYWORDS.test(signals.subjectAndFiles)) {
    score += 30;
    reasons.push("keyword");
  }

  if (BODY_FISCAL_KEYWORDS.test(signals.bodySample)) {
    score += 30;
    reasons.push("fiscal_body");
  }

  if (signals.normalizedFrom && knownSupplierEmails.has(signals.normalizedFrom)) {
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
 * Scores an email to decide whether it is a supplier invoice candidate.
 * - `facturas`: permissive (imports almost everything, flags missing attachments).
 * - `info`: selective scored filter to reject client bookings, newsletters, and noise.
 */
export function scoreEmailForInvoice(
  email: ParsedSyncEmail,
  mailbox: ImapMailboxName,
  knownSupplierEmails: ReadonlySet<string>,
): EmailInvoiceScoreResult {
  const signals = extractEmailScoringSignals(email);
  if (mailbox === "facturas") {
    return scoreFacturasMailboxEmail(signals);
  }
  return scoreGeneralMailboxEmail(signals, knownSupplierEmails);
}
