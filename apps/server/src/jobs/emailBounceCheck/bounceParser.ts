import { isBasicEmail } from "@in-and-out/domain";
import type { ParsedSyncEmail } from "../../repositories/emailInvoiceSync.js";

export interface DetectedHardBounce {
  email: string;
  reason: string;
}

const BOUNCE_SENDER_RE =
  /\b(?:mailer-daemon|mail-daemon|postmaster|mail\s+delivery\s+(?:subsystem|system)|bounce|returned\s+mail)\b/i;

const BOUNCE_SUBJECT_RE =
  /\b(?:undelivered|undeliverable|delivery\s+(?:status|failure|failed|has\s+failed)|mail\s+delivery\s+failed|returned\s+mail|failure\s+notice|bad\s+recipient|address\s+not\s+found|message\s+not\s+delivered|no\s+se\s+pudo\s+entregar|fallo\s+de\s+entrega)\b/i;

const HARD_BOUNCE_CODE_RE =
  /\b(?:5\.1\.[1236]|5\.1\.10|5\.4\.4|5\.5\.0|550[- ]5\.1\.[123]|55[0134]\b)/i;

const HARD_BOUNCE_PHRASE_RE =
  /\b(?:bad\s+recipient|user\s+unknown|unknown\s+user|no\s+such\s+user|recipient\s+(?:address\s+)?rejected|address\s+(?:rejected|not\s+found)|mailbox\s+(?:unavailable|not\s+found|does\s+not\s+exist)|invalid\s+recipient|does\s+not\s+exist|no\s+mailbox\s+here|host\s+or\s+domain\s+name\s+not\s+found|unrouteable\s+address|account\s+(?:has\s+been\s+)?(?:disabled|deleted|suspended))\b/i;

const SOFT_BOUNCE_ONLY_RE =
  /\b(?:mailbox\s+full|quota\s+exceeded|over\s+quota|temporarily\s+deferred|try\s+again\s+later|4\.2\.2|45[012]\b|421\b)\b/i;

const OWN_OR_SYSTEM_EMAIL_RE =
  /^(?:mailer-daemon|postmaster|bounces?|noreply|no-reply)@|@(?:inandoutbelleza\.(?:com|es))$/i;

function combineEmailBounceText(email: ParsedSyncEmail): string {
  const parts: string[] = [email.subject, email.textBody];
  if (!email.textBody && email.htmlBody) {
    parts.push(email.htmlBody.replace(/<[^>]+>/g, " "));
  }
  for (const att of email.attachments) {
    const ct = att.contentType.toLowerCase();
    if (
      ct.includes("delivery-status") ||
      ct.includes("text/plain") ||
      ct.includes("message/rfc822")
    ) {
      parts.push(att.content.toString("utf8"));
    }
  }
  return parts.filter(Boolean).join("\n");
}

function isBounceNotification(email: ParsedSyncEmail): boolean {
  const sender = `${email.fromName} ${email.fromEmail}`;
  if (BOUNCE_SENDER_RE.test(sender)) return true;
  if (BOUNCE_SUBJECT_RE.test(email.subject)) return true;
  return email.attachments.some((att) => att.contentType.toLowerCase().includes("delivery-status"));
}

function isPermanentHardBounce(combinedText: string): boolean {
  const hasHardPhrase = HARD_BOUNCE_PHRASE_RE.test(combinedText);
  const hasHardCode = HARD_BOUNCE_CODE_RE.test(combinedText);
  if (hasHardPhrase) return true;
  if (SOFT_BOUNCE_ONLY_RE.test(combinedText)) return false;
  return hasHardCode;
}

function extractBounceReason(combinedText: string): string {
  const diagnosticMatch = /Diagnostic-Code:\s*(?:smtp;\s*)?([^\r\n]+)/i.exec(combinedText);
  if (diagnosticMatch?.[1]) {
    return diagnosticMatch[1].trim().slice(0, 200);
  }
  for (const rawLine of combinedText.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    if (HARD_BOUNCE_PHRASE_RE.test(line) || HARD_BOUNCE_CODE_RE.test(line)) {
      return line.slice(0, 200);
    }
  }
  return "Bad recipient (permanent delivery failure)";
}

function collectMatches(text: string, regex: RegExp, target: Set<string>): void {
  const flags = regex.flags.includes("g") ? regex.flags : `${regex.flags}g`;
  const re = new RegExp(regex.source, flags);
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    const raw =
      match[1]
        ?.trim()
        .toLowerCase()
        .replace(/[<>.,;:]+$/g, "") ?? "";
    if (!raw || !isBasicEmail(raw) || OWN_OR_SYSTEM_EMAIL_RE.test(raw)) continue;
    target.add(raw);
  }
}

function extractBouncedRecipients(combinedText: string): string[] {
  const found = new Set<string>();

  // 1. Standard RFC 3464 DSN & MTA headers (highest precision)
  collectMatches(
    combinedText,
    /(?:Final-Recipient|Original-Recipient):\s*(?:[^;:\r\n]+;\s*)?<?([a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,})>?/i,
    found,
  );
  collectMatches(
    combinedText,
    /X-Failed-Recipients:\s*<?([a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,})>?/i,
    found,
  );

  // 2. Common MTA body error lines when no DSN header is present
  if (found.size === 0) {
    collectMatches(
      combinedText,
      /<([a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,})>:\s*(?:host|said:|55[0134]|user|bad|recipient|no such|address)/i,
      found,
    );
    collectMatches(
      combinedText,
      /(?:delivery\s+to|delivering\s+to|recipient|address|bad\s+recipient)[:\s]+<?([a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,})>?/i,
      found,
    );
  }

  return Array.from(found);
}

/**
 * Inspects a single parsed email from `info@` and returns any permanently bounced
 * recipient addresses (`bad recipient` / `550` / `5.1.1`) along with the failure reason.
 */
export function extractHardBouncesFromEmail(email: ParsedSyncEmail): DetectedHardBounce[] {
  if (!isBounceNotification(email)) return [];
  const combinedText = combineEmailBounceText(email);
  if (!isPermanentHardBounce(combinedText)) return [];

  const recipients = extractBouncedRecipients(combinedText);
  if (recipients.length === 0) return [];

  const reason = extractBounceReason(combinedText);
  return recipients.map((recipient) => ({ email: recipient, reason }));
}
