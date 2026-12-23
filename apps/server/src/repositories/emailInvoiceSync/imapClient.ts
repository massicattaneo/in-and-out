import { ImapFlow } from "imapflow";
import { simpleParser, type Attachment, type ParsedMail } from "mailparser";
import type { ImapMailboxConfig } from "../../config/env.js";
import type { NormalizedEmailAttachment, ParsedSyncEmail } from "./invoiceStorage.js";

function normalizeMailAttachment(att: Attachment): NormalizedEmailAttachment {
  return {
    filename: att.filename || "adjunto",
    contentType: att.contentType || "application/octet-stream",
    contentDisposition: att.contentDisposition || "attachment",
    cid: att.cid || undefined,
    size: att.size ?? att.content.byteLength,
    content: Buffer.isBuffer(att.content) ? att.content : Buffer.from(att.content),
  };
}

function resolveEmailTimestampMs(parsed: ParsedMail, internalDate: unknown): number {
  if (parsed.date instanceof Date) return parsed.date.getTime();
  if (internalDate instanceof Date) return internalDate.getTime();
  return Date.now();
}

function extractSenderIdentity(parsed: ParsedMail): { fromName: string; fromEmail: string } {
  const fromEntry = parsed.from?.value?.[0];
  return {
    fromName: fromEntry?.name?.trim() || "",
    fromEmail: fromEntry?.address?.trim().toLowerCase() || "",
  };
}

async function parseImapMessage(
  uid: number,
  source: Buffer,
  internalDate: unknown,
): Promise<ParsedSyncEmail> {
  const parsed = await simpleParser(source);
  const { fromName, fromEmail } = extractSenderIdentity(parsed);

  return {
    uid,
    messageId: parsed.messageId?.trim() || null,
    dateMs: resolveEmailTimestampMs(parsed, internalDate),
    fromName,
    fromEmail,
    subject: parsed.subject?.trim() || "",
    textBody: parsed.text || "",
    htmlBody: typeof parsed.html === "string" ? parsed.html : "",
    attachments: (parsed.attachments ?? []).map(normalizeMailAttachment),
  };
}

async function fetchMailboxMessages(
  client: ImapFlow,
  window: { sinceDate: Date; beforeDate: Date },
): Promise<ParsedSyncEmail[]> {
  const uids = await client.search(
    {
      since: window.sinceDate,
      before: window.beforeDate,
    },
    { uid: true },
  );

  if (!uids || uids.length === 0) return [];

  const results: ParsedSyncEmail[] = [];
  for await (const msg of client.fetch(
    uids,
    { uid: true, source: true, internalDate: true },
    { uid: true },
  )) {
    if (!msg.source) continue;
    results.push(await parseImapMessage(msg.uid, msg.source, msg.internalDate));
  }
  return results;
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

  try {
    const lock = await client.getMailboxLock("INBOX", { readOnly: true });
    try {
      return await fetchMailboxMessages(client, window);
    } finally {
      lock.release();
    }
  } finally {
    await client.logout().catch(() => undefined);
  }
}
