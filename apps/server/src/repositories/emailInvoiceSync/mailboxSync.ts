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
import { fetchEmailsFromImap } from "./imapClient.js";
import { normalizeEmailSyncRun } from "./invoiceNormalization.js";
import {
  asIdString,
  buildInvoiceAiConfig,
  DAY_MS,
  EMAIL_SYNC_RUNS_COLLECTION,
  fromMongoPromise,
  SUPPLIER_INVOICES_COLLECTION,
  type ImapEmailFetcher,
} from "./invoiceStorage.js";

function buildMailboxStatus(
  mailbox: ImapMailboxName,
  mailboxConfig: ImapMailboxConfig | undefined,
  latestRunDoc: Record<string, unknown> | undefined,
): EmailMailboxStatus {
  return {
    mailbox,
    configured: Boolean(mailboxConfig),
    userEmail: mailboxConfig?.user ?? null,
    lastRun: latestRunDoc ? normalizeEmailSyncRun(latestRunDoc) : null,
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
      buildMailboxStatus("facturas", config?.facturas, facturasRuns[0]),
      buildMailboxStatus("info", config?.info, infoRuns[0]),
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

async function syncSingleMailbox(params: {
  context: EmailIngestionContext;
  runsCol: Collection<Record<string, unknown>>;
  mailboxConfig?: ImapMailboxConfig;
  fetcher: ImapEmailFetcher;
  input: AdminSyncEmailInvoicesInput;
  window: { sinceDate: Date; beforeDate: Date };
}): Promise<EmailSyncRun> {
  const startedAt = Date.now();
  const counters = createEmptySyncCounters();
  let errorMsg: string | null = null;

  if (!params.mailboxConfig) {
    errorMsg = `Casilla "${params.context.mailbox}" no configurada en las variables de entorno.`;
  } else {
    try {
      const emails = await params.fetcher(params.mailboxConfig, params.window);
      counters.scannedCount = emails.length;
      for (const email of emails) {
        await ingestMailboxEmail(params.context, email, counters);
      }
    } catch (error) {
      errorMsg = error instanceof Error ? error.message : "Error desconocido al conectar por IMAP.";
    }
  }

  return persistEmailSyncRun({
    runsCol: params.runsCol,
    mailbox: params.context.mailbox,
    startedAt,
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
    totalDiscardedNoise: runs.reduce((acc, run) => acc + run.discardedNoiseCount, 0),
    totalMissingAttachment: runs.reduce((acc, run) => acc + run.missingAttachmentCount, 0),
    importedInvoiceIds,
  });
}

/**
 * Synchronizes invoices from configured DonDominio IMAP mailboxes (`facturas@...` and/or `info@...`)
 * for the selected period. Phase 1 saves all PDFs to MongoDB GridFS and inserts raw records without
 * AI fiscal data; Phase 2 runs Gemini AI extraction so failed reads can always be retried.
 */
export function syncEmailInvoices(
  db: Db,
  input: AdminSyncEmailInvoicesInput,
  config?: EmailInvoicesEnvConfig,
  options: { imapFetcher?: ImapEmailFetcher; storePdf?: StoreInvoicePdfFn } = {},
): ResultAsync<AdminSyncEmailInvoicesResponse, ApiError> {
  const requestedMailboxes: ImapMailboxName[] = input.mailboxes ?? ["facturas", "info"];
  const fetcher = options.imapFetcher ?? fetchEmailsFromImap;

  return fromMongoPromise(
    (async () => {
      const invoicesCol = db.collection<Record<string, unknown>>(SUPPLIER_INVOICES_COLLECTION);
      const runsCol = db.collection<Record<string, unknown>>(EMAIL_SYNC_RUNS_COLLECTION);
      const knownSupplierEmails = await loadKnownSupplierEmails(invoicesCol);
      const window = {
        sinceDate: new Date(input.fromMs - 10 * DAY_MS),
        beforeDate: new Date(input.toMs + 16 * DAY_MS),
      };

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
          fetcher,
          input,
          window,
        });
        runs.push(run);
      }

      return summarizeEmailSyncRuns(runs, importedInvoiceIds);
    })(),
    "Failed to sync email invoices",
  );
}
