import {
  adminEmailSyncStatusResponseSchema,
  adminSyncEmailInvoicesResponseSchema,
  emailSyncRunSchema,
  type AdminEmailSyncStatusResponse,
  type AdminSyncEmailInvoicesInput,
  type AdminSyncEmailInvoicesResponse,
  type ApiError,
  type EmailMailboxStatus,
  type EmailSyncRun,
  type ImapMailboxName,
} from "@in-and-out/domain";
import type { Collection, Db } from "mongodb";
import type { ResultAsync } from "neverthrow";
import type { EmailInvoicesEnvConfig, ImapMailboxConfig } from "../../config/env.js";
import { isInvoiceAiConfigured } from "../supplierInvoiceParser.js";
import {
  createEmptySyncCounters,
  ingestMailboxEmail,
  type EmailIngestionContext,
  type MailboxSyncCounters,
  type StoreInvoicePdfFn,
} from "./emailIngestion.js";
import {
  fetchEmailsIncrementalFromImap,
  type ImapDateWindow,
  type ImapIncrementalFetchResult,
} from "./imapClient.js";
import { normalizeEmailSyncRun } from "./invoiceNormalization.js";
import {
  asIdString,
  buildInvoiceAiConfig,
  DAY_MS,
  EMAIL_SYNC_RUNS_COLLECTION,
  fromMongoPromise,
  SUPPLIER_INVOICES_COLLECTION,
  type ImapEmailFetcher,
  type ParsedSyncEmail,
} from "./invoiceStorage.js";
import {
  computeUnsyncedDateRanges,
  getLatestSyncedThroughMs,
  loadMailboxSyncWatermark,
  mergeDateRanges,
  mergeUidIntoRanges,
  saveMailboxSyncWatermark,
  type MailboxSyncWatermark,
  type SyncDateRange,
} from "./syncWatermark.js";

const RECENT_REPLIES_LOOKBACK_DAYS = 14;

function buildMailboxStatus(
  mailbox: ImapMailboxName,
  mailboxConfig: ImapMailboxConfig | undefined,
  latestRunDoc: Record<string, unknown> | undefined,
  watermark: MailboxSyncWatermark,
): EmailMailboxStatus {
  return {
    mailbox,
    configured: Boolean(mailboxConfig),
    userEmail: mailboxConfig?.user ?? null,
    lastRun: latestRunDoc ? normalizeEmailSyncRun(latestRunDoc) : null,
    syncedThroughMs: getLatestSyncedThroughMs(watermark),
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
      loadMailboxSyncWatermark(db, "facturas"),
      loadMailboxSyncWatermark(db, "info"),
    ]),
    "Failed to load email sync status",
  ).map(([facturasRuns, infoRuns, facturasWatermark, infoWatermark]) => {
    const mailboxes: EmailMailboxStatus[] = [
      buildMailboxStatus("facturas", config?.facturas, facturasRuns[0], facturasWatermark),
      buildMailboxStatus("info", config?.info, infoRuns[0], infoWatermark),
    ];
    const aiReady = isInvoiceAiConfigured(buildInvoiceAiConfig(config));
    return adminEmailSyncStatusResponseSchema.parse({
      mailboxes,
      aiFallbackEnabled: aiReady,
      aiAvailable: aiReady,
    });
  });
}

async function loadKnownSupplierEmails(
  invoicesCol: Collection<Record<string, unknown>>,
): Promise<Set<string>> {
  const confirmedSenders = await invoicesCol
    .find({ status: "confirmed", fromEmail: { $ne: "" } }, { projection: { fromEmail: 1 } })
    .toArray();
  return new Set<string>(
    confirmedSenders
      .map((doc) => (typeof doc.fromEmail === "string" ? doc.fromEmail.toLowerCase().trim() : ""))
      .filter(Boolean),
  );
}

async function loadExistingMailboxUids(
  invoicesCol: Collection<Record<string, unknown>>,
  mailbox: ImapMailboxName,
): Promise<Set<number>> {
  const docs = await invoicesCol
    .find({ mailbox, imapUid: { $ne: null } }, { projection: { imapUid: 1 } })
    .toArray();
  const uids = new Set<number>();
  for (const doc of docs) {
    if (typeof doc.imapUid === "number" && Number.isInteger(doc.imapUid) && doc.imapUid > 0) {
      uids.add(doc.imapUid);
    }
  }
  return uids;
}

function buildRequestedSyncRanges(input: AdminSyncEmailInvoicesInput, nowMs: number): SyncDateRange[] {
  const primary: SyncDateRange = {
    fromMs: input.fromMs - 10 * DAY_MS,
    toMs: input.toMs + 16 * DAY_MS,
  };
  const ranges: SyncDateRange[] = [primary];
  if (primary.toMs < nowMs) {
    ranges.push({
      fromMs: nowMs - RECENT_REPLIES_LOOKBACK_DAYS * DAY_MS,
      toMs: nowMs + DAY_MS,
    });
  }
  return mergeDateRanges(ranges);
}

function buildCompletedWatermarkRanges(
  requested: readonly SyncDateRange[],
  startedAt: number,
): SyncDateRange[] {
  const completed: SyncDateRange[] = [];
  for (const range of requested) {
    const clampedToMs = Math.min(range.toMs, startedAt);
    if (range.fromMs <= clampedToMs) {
      completed.push({ fromMs: range.fromMs, toMs: clampedToMs });
    }
  }
  return mergeDateRanges(completed);
}

async function runCustomImapFetcher(
  fetcher: ImapEmailFetcher,
  mailboxConfig: ImapMailboxConfig,
  windows: readonly ImapDateWindow[],
): Promise<ImapIncrementalFetchResult> {
  const seen = new Set<number>();
  const emails: ParsedSyncEmail[] = [];
  for (const w of windows) {
    const batch = await fetcher(mailboxConfig, w);
    for (const email of batch) {
      if (seen.has(email.uid)) continue;
      seen.add(email.uid);
      emails.push(email);
    }
  }
  return {
    emails,
    uidValidity: null,
    uidValidityChanged: false,
    inspectedUids: Array.from(seen),
    skippedAlreadySyncedCount: 0,
    skippedNoAttachmentCount: 0,
  };
}

async function persistEmailSyncRun(params: {
  runsCol: Collection<Record<string, unknown>>;
  mailbox: ImapMailboxName;
  startedAt: number;
  fromMs: number;
  toMs: number;
  counters: MailboxSyncCounters;
  errorMsg: string | null;
}): Promise<EmailSyncRun> {
  const finishedAt = Date.now();
  const payload = {
    mailbox: params.mailbox,
    startedAt: params.startedAt,
    finishedAt,
    fromMs: params.fromMs,
    toMs: params.toMs,
    ...params.counters,
    error: params.errorMsg,
  };
  const runInsert = await params.runsCol.insertOne(payload);
  return emailSyncRunSchema.parse({
    id: asIdString(runInsert.insertedId),
    ...payload,
  });
}

async function executeMailboxIncrementalFetch(params: {
  context: EmailIngestionContext;
  mailboxConfig: ImapMailboxConfig;
  customFetcher?: ImapEmailFetcher;
  input: AdminSyncEmailInvoicesInput;
  requestedRanges: readonly SyncDateRange[];
  startedAt: number;
  counters: MailboxSyncCounters;
}): Promise<void> {
  const { context, mailboxConfig, customFetcher, input, requestedRanges, startedAt, counters } =
    params;
  const watermark = await loadMailboxSyncWatermark(context.db, context.mailbox);
  const existingInvoiceUids = await loadExistingMailboxUids(context.invoicesCol, context.mailbox);

  const activeSyncedRanges = input.forceFullRescan ? [] : watermark.syncedRanges;
  const activeSeenUidRanges = input.forceFullRescan ? [] : watermark.seenUidRanges;
  const unsyncedRanges = computeUnsyncedDateRanges(requestedRanges, activeSyncedRanges);
  const imapWindows: ImapDateWindow[] = unsyncedRanges.map((r) => ({
    sinceDate: new Date(r.fromMs),
    beforeDate: new Date(r.toMs),
  }));

  const fetchResult = customFetcher
    ? await runCustomImapFetcher(customFetcher, mailboxConfig, imapWindows)
    : await fetchEmailsIncrementalFromImap(mailboxConfig, imapWindows, {
        knownUidValidity: watermark.uidValidity,
        seenUidRanges: activeSeenUidRanges,
        existingInvoiceUids,
      });

  counters.scannedCount = fetchResult.emails.length + fetchResult.skippedNoAttachmentCount;
  counters.skippedAlreadySyncedCount = fetchResult.skippedAlreadySyncedCount;
  counters.discardedNoiseCount += fetchResult.skippedNoAttachmentCount;

  for (const email of fetchResult.emails) {
    await ingestMailboxEmail(context, email, counters);
  }

  const baseSyncedRanges = fetchResult.uidValidityChanged ? [] : watermark.syncedRanges;
  const baseSeenUidRanges = fetchResult.uidValidityChanged ? [] : watermark.seenUidRanges;
  const completedRanges = buildCompletedWatermarkRanges(requestedRanges, startedAt);

  await saveMailboxSyncWatermark(context.db, {
    mailbox: context.mailbox,
    uidValidity: fetchResult.uidValidity ?? watermark.uidValidity,
    syncedRanges: mergeDateRanges([...baseSyncedRanges, ...completedRanges]),
    seenUidRanges: mergeUidIntoRanges(baseSeenUidRanges, fetchResult.inspectedUids),
    lastSyncedAt: startedAt,
  });
}

async function syncSingleMailbox(params: {
  context: EmailIngestionContext;
  runsCol: Collection<Record<string, unknown>>;
  mailboxConfig?: ImapMailboxConfig;
  customFetcher?: ImapEmailFetcher;
  input: AdminSyncEmailInvoicesInput;
  requestedRanges: readonly SyncDateRange[];
  startedAt: number;
}): Promise<EmailSyncRun> {
  const counters = createEmptySyncCounters();
  let errorMsg: string | null = null;

  if (!params.mailboxConfig) {
    errorMsg = `Casilla "${params.context.mailbox}" no configurada en las variables de entorno.`;
  } else {
    try {
      await executeMailboxIncrementalFetch({
        context: params.context,
        mailboxConfig: params.mailboxConfig,
        customFetcher: params.customFetcher,
        input: params.input,
        requestedRanges: params.requestedRanges,
        startedAt: params.startedAt,
        counters,
      });
    } catch (error) {
      errorMsg = error instanceof Error ? error.message : "Error desconocido al conectar por IMAP.";
    }
  }

  return persistEmailSyncRun({
    runsCol: params.runsCol,
    mailbox: params.context.mailbox,
    startedAt: params.startedAt,
    fromMs: params.input.fromMs,
    toMs: params.input.toMs,
    counters,
    errorMsg,
  });
}

function summarizeEmailSyncRuns(
  runs: EmailSyncRun[],
  importedInvoiceIds: string[],
): AdminSyncEmailInvoicesResponse {
  return adminSyncEmailInvoicesResponseSchema.parse({
    runs,
    totalScanned: runs.reduce((acc, run) => acc + run.scannedCount, 0),
    totalImported: runs.reduce((acc, run) => acc + run.importedCount, 0),
    totalSkippedDuplicate: runs.reduce((acc, run) => acc + run.skippedDuplicateCount, 0),
    totalSkippedAlreadySynced: runs.reduce((acc, run) => acc + run.skippedAlreadySyncedCount, 0),
    totalDiscardedNoise: runs.reduce((acc, run) => acc + run.discardedNoiseCount, 0),
    totalMissingAttachment: runs.reduce((acc, run) => acc + run.missingAttachmentCount, 0),
    importedInvoiceIds,
  });
}

/**
 * Synchronizes invoices from configured DonDominio IMAP mailboxes (`facturas@...` and/or `info@...`)
 * for the selected period (plus recent 14 days for late reminder replies). Uses persisted MongoDB
 * date-range watermarks and UID ranges to avoid re-downloading already synced emails.
 */
export function syncEmailInvoices(
  db: Db,
  input: AdminSyncEmailInvoicesInput,
  config?: EmailInvoicesEnvConfig,
  options: { imapFetcher?: ImapEmailFetcher; storePdf?: StoreInvoicePdfFn; nowMs?: number } = {},
): ResultAsync<AdminSyncEmailInvoicesResponse, ApiError> {
  const requestedMailboxes: ImapMailboxName[] = input.mailboxes ?? ["facturas", "info"];
  const startedAt = options.nowMs ?? Date.now();

  return fromMongoPromise(
    (async () => {
      const invoicesCol = db.collection<Record<string, unknown>>(SUPPLIER_INVOICES_COLLECTION);
      const runsCol = db.collection<Record<string, unknown>>(EMAIL_SYNC_RUNS_COLLECTION);
      const knownSupplierEmails = await loadKnownSupplierEmails(invoicesCol);
      const requestedRanges = buildRequestedSyncRanges(input, startedAt);

      const runs: EmailSyncRun[] = [];
      const importedInvoiceIds: string[] = [];

      for (const mailbox of requestedMailboxes) {
        const mailboxConfig = mailbox === "facturas" ? config?.facturas : config?.info;
        const run = await syncSingleMailbox({
          context: {
            db,
            invoicesCol,
            mailbox,
            knownSupplierEmails,
            importedInvoiceIds,
            storePdf: options.storePdf,
          },
          runsCol,
          mailboxConfig,
          customFetcher: options.imapFetcher,
          input,
          requestedRanges,
          startedAt,
        });
        runs.push(run);
      }

      return summarizeEmailSyncRuns(runs, importedInvoiceIds);
    })(),
    "Failed to sync email invoices",
  );
}
