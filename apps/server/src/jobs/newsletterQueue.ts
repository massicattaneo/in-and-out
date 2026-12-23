import type { Collection, Db } from "mongodb";
import type { AuthMailer } from "../auth/mailer.js";
import type { NewsletterTokenService } from "../newsletter/tokens.js";
import {
  buildNewsletterCampaignEmailMessage,
  dispatchNewsletterEmail,
  NEWSLETTER_CAMPAIGNS_COLLECTION,
  type BrevoConfig,
  type NewsletterCampaignDoc,
} from "../repositories/adminNewsletters.js";
import { getMadridDateParts } from "../repositories/booking.js";
import type { JobLogger } from "./dailyScheduler.js";

const DEFAULT_DAILY_LIMIT = 285;
const SEND_CONCURRENCY = 5;

type NewsletterCampaignRecipient = NonNullable<NewsletterCampaignDoc["recipients"]>[number];

export interface ProcessNewsletterQueueOptions {
  db: Db;
  mailer?: AuthMailer;
  brevo?: BrevoConfig;
  newsletterTokens?: NewsletterTokenService;
  webOrigin: string;
  apiOrigin?: string;
  dailyLimit?: number;
  logger?: JobLogger;
  nowMs?: number;
  dryRun?: boolean;
  fetchImpl?: typeof fetch;
}

export interface ProcessNewsletterQueueResult {
  dateStr: string;
  campaignsTouched: number;
  campaignsCompleted: number;
  emailsSent: number;
  emailsFailed: number;
  provider: "brevo" | "smtp";
  dryRun: boolean;
}

interface CampaignDispatchContext {
  col: Collection<NewsletterCampaignDoc>;
  mailer?: AuthMailer;
  brevo?: BrevoConfig;
  newsletterTokens?: NewsletterTokenService;
  webOrigin: string;
  apiOrigin?: string;
  fetchImpl?: typeof fetch;
  provider: "brevo" | "smtp";
  nowMs: number;
  dryRun: boolean;
}

interface DeliveryCounts {
  sent: number;
  failed: number;
  lastError: string | null;
}

interface CampaignBatchOutcome {
  touched: boolean;
  completed: boolean;
  sent: number;
  failed: number;
  consumedBudget: number;
}

/** Ensures an index on `newsletter_campaigns` for daily 08:00 queue lookups. */
export async function ensureNewsletterCampaignIndexes(db: Db): Promise<void> {
  await db
    .collection(NEWSLETTER_CAMPAIGNS_COLLECTION)
    .createIndex(
      { status: 1, sendFromDate: 1, createdAtMs: 1 },
      { name: "newsletter_campaigns_queue", background: true },
    );
}

function resolveNextCampaignStatus(
  sentCount: number,
  failedCount: number,
  totalRecipients: number,
): { finished: boolean; status: "sending" | "sent" | "failed" } {
  const finished = sentCount + failedCount >= totalRecipients;
  if (!finished) {
    return { finished: false, status: "sending" };
  }
  const status = sentCount === 0 && failedCount > 0 ? "failed" : "sent";
  return { finished: true, status };
}

async function sendRecipientChunk(
  campaign: NewsletterCampaignDoc,
  chunk: readonly NewsletterCampaignRecipient[],
  context: CampaignDispatchContext,
): Promise<DeliveryCounts> {
  const outcomes = await Promise.allSettled(
    chunk.map((recipient) => {
      const payload = buildNewsletterCampaignEmailMessage({
        toEmail: recipient.email,
        recipientName: recipient.name,
        locale: recipient.locale,
        subject: campaign.subject,
        headline: campaign.headline,
        body: campaign.body,
        imageUrl: campaign.imageUrl,
        ctaLabel: campaign.ctaLabel,
        ctaUrl: campaign.ctaUrl,
        webOrigin: context.webOrigin,
        apiOrigin: context.apiOrigin,
        newsletterTokens: context.newsletterTokens,
      });
      return dispatchNewsletterEmail({
        payload,
        brevo: context.brevo,
        mailer: context.mailer,
        fetchImpl: context.fetchImpl,
      });
    }),
  );

  let sent = 0;
  let failed = 0;
  let lastError: string | null = null;

  for (const outcome of outcomes) {
    if (outcome.status === "fulfilled") {
      sent += 1;
      continue;
    }
    failed += 1;
    lastError = outcome.reason instanceof Error ? outcome.reason.message : String(outcome.reason);
  }

  return { sent, failed, lastError };
}

async function deliverCampaignSlice(
  campaign: NewsletterCampaignDoc,
  slice: readonly NewsletterCampaignRecipient[],
  context: CampaignDispatchContext,
): Promise<DeliveryCounts> {
  let sent = 0;
  let failed = 0;
  let lastError: string | null = campaign.lastError ?? null;

  // Send with bounded concurrency to respect provider rate limits and keep memory flat.
  for (let i = 0; i < slice.length; i += SEND_CONCURRENCY) {
    const chunk = slice.slice(i, i + SEND_CONCURRENCY);
    const chunkOutcome = await sendRecipientChunk(campaign, chunk, context);
    sent += chunkOutcome.sent;
    failed += chunkOutcome.failed;
    if (chunkOutcome.lastError !== null) {
      lastError = chunkOutcome.lastError;
    }
  }

  return { sent, failed, lastError };
}

async function dispatchCampaignBatch(
  campaign: NewsletterCampaignDoc,
  remainingBudget: number,
  context: CampaignDispatchContext,
): Promise<CampaignBatchOutcome> {
  const recipients = Array.isArray(campaign.recipients) ? campaign.recipients : [];
  const previousSent = campaign.sentCount ?? 0;
  const previousFailed = campaign.failedCount ?? 0;
  const cursor = previousSent + previousFailed;
  const slice = recipients.slice(cursor, cursor + remainingBudget);

  if (slice.length === 0) {
    if (!context.dryRun) {
      await context.col.updateOne(
        { _id: campaign._id },
        { $set: { status: "sent", completedAtMs: context.nowMs } },
      );
    }
    return { touched: false, completed: true, sent: 0, failed: 0, consumedBudget: 0 };
  }

  if (context.dryRun) {
    return {
      touched: true,
      completed: cursor + slice.length >= recipients.length,
      sent: slice.length,
      failed: 0,
      consumedBudget: slice.length,
    };
  }

  const delivery = await deliverCampaignSlice(campaign, slice, context);
  const nextSentCount = previousSent + delivery.sent;
  const nextFailedCount = previousFailed + delivery.failed;
  const { finished, status } = resolveNextCampaignStatus(
    nextSentCount,
    nextFailedCount,
    recipients.length,
  );

  await context.col.updateOne(
    { _id: campaign._id },
    {
      $set: {
        sentCount: nextSentCount,
        failedCount: nextFailedCount,
        status,
        provider: context.provider,
        lastBatchAtMs: context.nowMs,
        ...(finished ? { completedAtMs: context.nowMs } : {}),
        ...(delivery.lastError ? { lastError: delivery.lastError } : {}),
      },
    },
  );

  return {
    touched: true,
    completed: finished,
    sent: delivery.sent,
    failed: delivery.failed,
    consumedBudget: slice.length,
  };
}

async function findPendingNewsletterCampaigns(
  col: Collection<NewsletterCampaignDoc>,
  dateStr: string,
): Promise<NewsletterCampaignDoc[]> {
  return col
    .find({
      status: { $in: ["scheduled", "sending"] },
      sendFromDate: { $lte: dateStr },
    })
    .sort({ createdAtMs: 1 })
    .toArray();
}

function createDispatchContext(
  options: ProcessNewsletterQueueOptions,
  col: Collection<NewsletterCampaignDoc>,
  provider: "brevo" | "smtp",
  nowMs: number,
): CampaignDispatchContext {
  return {
    col,
    mailer: options.mailer,
    brevo: options.brevo,
    newsletterTokens: options.newsletterTokens,
    webOrigin: options.webOrigin,
    apiOrigin: options.apiOrigin,
    fetchImpl: options.fetchImpl,
    provider,
    nowMs,
    dryRun: options.dryRun ?? false,
  };
}

/**
 * Daily 08:00 Europe/Madrid job: processes scheduled/in-progress newsletter campaigns
 * up to `dailyLimit` (default 285/day), sending personalized RFC 8058 unsubscribe links
 * via Brevo API when `BREVO_API_KEY` is configured or falling back to SMTP.
 */
export async function processNewsletterQueue(
  options: ProcessNewsletterQueueOptions,
): Promise<ProcessNewsletterQueueResult> {
  const nowMs = options.nowMs ?? Date.now();
  const dateStr = getMadridDateParts(nowMs).dateStr;
  const dailyLimit = Math.max(1, options.dailyLimit ?? DEFAULT_DAILY_LIMIT);
  const provider: "brevo" | "smtp" = options.brevo?.apiKey ? "brevo" : "smtp";
  const dryRun = options.dryRun ?? false;

  const result: ProcessNewsletterQueueResult = {
    dateStr,
    campaignsTouched: 0,
    campaignsCompleted: 0,
    emailsSent: 0,
    emailsFailed: 0,
    provider,
    dryRun,
  };

  const col = options.db.collection<NewsletterCampaignDoc>(NEWSLETTER_CAMPAIGNS_COLLECTION);
  const pending = await findPendingNewsletterCampaigns(col, dateStr);
  if (pending.length === 0) {
    return result;
  }

  const context = createDispatchContext(options, col, provider, nowMs);
  let remainingBudget = dailyLimit;

  for (const campaign of pending) {
    if (remainingBudget <= 0) break;
    const outcome = await dispatchCampaignBatch(campaign, remainingBudget, context);
    if (outcome.touched) result.campaignsTouched += 1;
    if (outcome.completed) result.campaignsCompleted += 1;
    result.emailsSent += outcome.sent;
    result.emailsFailed += outcome.failed;
    remainingBudget -= outcome.consumedBudget;
  }

  options.logger?.info(
    {
      dateStr,
      provider,
      campaignsTouched: result.campaignsTouched,
      campaignsCompleted: result.campaignsCompleted,
      emailsSent: result.emailsSent,
      emailsFailed: result.emailsFailed,
      dryRun,
    },
    "Newsletter queue batch finished",
  );

  return result;
}
