import { ImapFlow, type MessageStructureObject } from "imapflow";
import { simpleParser, type Attachment, type ParsedMail } from "mailparser";
import type { ImapMailboxConfig } from "../../config/env.js";
import type { NormalizedEmailAttachment, ParsedSyncEmail } from "./invoiceStorage.js";
import { isUidInRanges, type SyncUidRange } from "./syncWatermark.js";

const CANDIDATE_EXT_RE = /\.(?:pdf|jpe?g|png|webp|heic|heif)$/i;
const METADATA_CHUNK_SIZE = 200;
const SOURCE_CHUNK_SIZE = 50;

export interface ImapDateWindow {
  sinceDate: Date;
  beforeDate: Date;
}

export interface ImapIncrementalFetchOptions {
  knownUidValidity?: number | null;
  seenUidRanges?: readonly SyncUidRange[];
  existingInvoiceUids?: ReadonlySet<number>;
}

export interface ImapIncrementalFetchResult {
  emails: ParsedSyncEmail[];
  uidValidity: number | null;
  uidValidityChanged: boolean;
  inspectedUids: number[];
  skippedAlreadySyncedCount: number;
  skippedNoAttachmentCount: number;
}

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

function extractStructureFilename(node: MessageStructureObject): string {
  return (
    node.dispositionParameters?.filename ||
    node.parameters?.name ||
    node.parameters?.filename ||
    ""
  );
}

function nodeLooksLikeCandidateAttachment(node: MessageStructureObject): boolean {
  const type = (node.type || "").toLowerCase();
  if (type === "application/pdf" || type === "application/octet-stream" || type.startsWith("image/")) {
    return true;
  }
  const filename = extractStructureFilename(node);
  if (filename && CANDIDATE_EXT_RE.test(filename)) return true;
  return (node.disposition || "").toLowerCase() === "attachment" && !type.startsWith("text/");
}

export function bodyStructureHasCandidateAttachment(
  node: MessageStructureObject | undefined,
): boolean {
  if (!node) return true;
  if (nodeLooksLikeCandidateAttachment(node)) return true;
  if (!Array.isArray(node.childNodes)) return false;
  return node.childNodes.some((child) => bodyStructureHasCandidateAttachment(child));
}

function chunkArray<T>(items: readonly T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

async function searchUniqueUidsAcrossWindows(
  client: ImapFlow,
  windows: readonly ImapDateWindow[],
): Promise<number[]> {
  const found = new Set<number>();
  for (const w of windows) {
    const uids = await client.search(
      { since: w.sinceDate, before: w.beforeDate },
      { uid: true },
    );
    if (!uids) continue;
    for (const uid of uids) found.add(uid);
  }
  return Array.from(found).sort((a, b) => a - b);
}

async function filterCandidateUidsByBodyStructure(
  client: ImapFlow,
  uids: readonly number[],
): Promise<{ candidateUids: number[]; skippedNoAttachmentUids: number[] }> {
  const candidateUids: number[] = [];
  const skippedNoAttachmentUids: number[] = [];

  for (const chunk of chunkArray(uids, METADATA_CHUNK_SIZE)) {
    for await (const msg of client.fetch(chunk, { uid: true, bodyStructure: true }, { uid: true })) {
      if (bodyStructureHasCandidateAttachment(msg.bodyStructure)) {
        candidateUids.push(msg.uid);
      } else {
        skippedNoAttachmentUids.push(msg.uid);
      }
    }
  }
  return { candidateUids, skippedNoAttachmentUids };
}

async function downloadAndParseCandidateUids(
  client: ImapFlow,
  candidateUids: readonly number[],
): Promise<{ emails: ParsedSyncEmail[]; parsedUids: number[] }> {
  const emails: ParsedSyncEmail[] = [];
  const parsedUids: number[] = [];

  for (const chunk of chunkArray(candidateUids, SOURCE_CHUNK_SIZE)) {
    for await (const msg of client.fetch(
      chunk,
      { uid: true, source: true, internalDate: true },
      { uid: true },
    )) {
      parsedUids.push(msg.uid);
      if (!msg.source) continue;
      emails.push(await parseImapMessage(msg.uid, msg.source, msg.internalDate));
    }
  }
  return { emails, parsedUids };
}

function readMailboxUidValidity(client: ImapFlow): number | null {
  if (!client.mailbox || typeof client.mailbox !== "object") return null;
  const raw = client.mailbox.uidValidity;
  return raw !== null && raw !== undefined ? Number(raw) : null;
}

function partitionUnseenUids(
  allUids: readonly number[],
  existingUids: ReadonlySet<number>,
  seenRanges: readonly SyncUidRange[],
): { newUids: number[]; skippedAlreadySyncedCount: number } {
  const newUids: number[] = [];
  let skippedAlreadySyncedCount = 0;
  for (const uid of allUids) {
    if (existingUids.has(uid) || isUidInRanges(uid, seenRanges)) {
      skippedAlreadySyncedCount += 1;
    } else {
      newUids.push(uid);
    }
  }
  return { newUids, skippedAlreadySyncedCount };
}

async function runIncrementalImapFetch(
  client: ImapFlow,
  windows: readonly ImapDateWindow[],
  options: ImapIncrementalFetchOptions,
): Promise<ImapIncrementalFetchResult> {
  const uidValidity = readMailboxUidValidity(client);
  const known = options.knownUidValidity ?? null;
  const uidValidityChanged = known !== null && uidValidity !== null && known !== uidValidity;

  const activeSeenRanges = uidValidityChanged ? [] : (options.seenUidRanges ?? []);
  const existingUids = options.existingInvoiceUids ?? new Set<number>();

  const allUids = await searchUniqueUidsAcrossWindows(client, windows);
  const { newUids, skippedAlreadySyncedCount } = partitionUnseenUids(
    allUids,
    existingUids,
    activeSeenRanges,
  );

  if (newUids.length === 0) {
    return {
      emails: [],
      uidValidity,
      uidValidityChanged,
      inspectedUids: [],
      skippedAlreadySyncedCount,
      skippedNoAttachmentCount: 0,
    };
  }

  const { candidateUids, skippedNoAttachmentUids } = await filterCandidateUidsByBodyStructure(
    client,
    newUids,
  );
  const { emails, parsedUids } = await downloadAndParseCandidateUids(client, candidateUids);

  return {
    emails,
    uidValidity,
    uidValidityChanged,
    inspectedUids: [...skippedNoAttachmentUids, ...parsedUids],
    skippedAlreadySyncedCount,
    skippedNoAttachmentCount: skippedNoAttachmentUids.length,
  };
}

/**
 * Optimized read-only IMAP fetcher using `imapflow` + `mailparser`.
 * Skips already-synced UIDs before downloading and pre-filters by `bodyStructure` so emails
 * without PDF/image attachments are never downloaded in full. Strictly `readOnly: true`.
 */
export async function fetchEmailsIncrementalFromImap(
  config: ImapMailboxConfig,
  windows: readonly ImapDateWindow[],
  options: ImapIncrementalFetchOptions = {},
): Promise<ImapIncrementalFetchResult> {
  if (windows.length === 0) {
    return {
      emails: [],
      uidValidity: options.knownUidValidity ?? null,
      uidValidityChanged: false,
      inspectedUids: [],
      skippedAlreadySyncedCount: 0,
      skippedNoAttachmentCount: 0,
    };
  }

  const client = new ImapFlow({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth: { user: config.user, pass: config.pass },
    logger: false,
  });

  await client.connect();
  try {
    const lock = await client.getMailboxLock("INBOX", { readOnly: true });
    try {
      return await runIncrementalImapFetch(client, windows, options);
    } finally {
      lock.release();
    }
  } finally {
    await client.logout().catch(() => undefined);
  }
}

export async function fetchEmailsFromImap(
  config: ImapMailboxConfig,
  window: ImapDateWindow,
): Promise<ParsedSyncEmail[]> {
  const res = await fetchEmailsIncrementalFromImap(config, [window]);
  return res.emails;
}
