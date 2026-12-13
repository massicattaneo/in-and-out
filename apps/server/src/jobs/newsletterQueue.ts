import type { Db } from "mongodb";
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

/** Ensures an index on `newsletter_campaigns` for daily 08:00 queue lookups. */
export async function ensureNewsletterCampaignIndexes(db: Db): Promise<void> {
  await db.collection(NEWSLETTER_CAMPAIGNS_COLLECTION).createIndex(
    { status: 1, sendFromDate: 1, createdAtMs: 1 },
    { name: "newsletter_campaigns_queue", background: true },
  );
}

/**
 * Daily 08:00 Europe/Madrid job: processes scheduled/in-progress newsletter campaigns
 * up to `dailyLimit` (default 285/day), sending personalized RFC 8058 unsubscribe links
 * via Brevo API when `BREVO_API_KEY` is configured or falling back to SMTP.
 */
export async function processNewsletterQueue(
  options: ProcessNewsletterQueueOptions,
): Promise<ProcessNewsletterQueueResult> {
  const {
    db,
    mailer,
    brevo,
    newsletterTokens,
    webOrigin,
    apiOrigin,
    logger,
    dryRun = false,
    fetchImpl,
  } = options;
  const nowMs = options.nowMs ?? Date.now();
  const dateStr = getMadridDateParts(nowMs).dateStr;
  const dailyLimit = Math.max(1, options.dailyLimit ?? DEFAULT_DAILY_LIMIT);
  const provider: "brevo" | "smtp" = brevo?.apiKey ? "brevo" : "smtp";

  const result: ProcessNewsletterQueueResult = {
    dateStr,
    campaignsTouched: 0,
    campaignsCompleted: 0,
    emailsSent: 0,
    emailsFailed: 0,
    provider,
    dryRun,
  };

  const col = db.collection<NewsletterCampaignDoc>(NEWSLETTER_CAMPAIGNS_COLLECTION);
  const pending = await col
    .find({
      status: { $in: ["scheduled", "sending"] },
      sendFromDate: { $lte: dateStr },
    })
    .sort({ createdAtMs: 1 })
    .toArray();

  if (pending.length === 0) {
    return result;
  }

  let remainingBudget = dailyLimit;

  for (const campaign of pending) {
    if (remainingBudget <= 0) break;

    const recipients = Array.isArray(campaign.recipients) ? campaign.recipients : [];
    const cursor = (campaign.sentCount ?? 0) + (campaign.failedCount ?? 0);
    const slice = recipients.slice(cursor, cursor + remainingBudget);

    if (slice.length === 0) {
      if (!dryRun) {
        await col.updateOne(
          { _id: campaign._id },
          { $set: { status: "sent", completedAtMs: nowMs } },
        );
      }
      result.campaignsCompleted += 1;
      continue;
    }

    result.campaignsTouched += 1;

    if (dryRun) {
      result.emailsSent += slice.length;
      remainingBudget -= slice.length;
      if (cursor + slice.length >= recipients.length) {
        result.campaignsCompleted += 1;
      }
      continue;
    }

    let batchSent = 0;
    let batchFailed = 0;
    let lastError: string | null = campaign.lastError ?? null;

    // Send with bounded concurrency to respect provider rate limits and keep memory flat.
    for (let i = 0; i < slice.length; i += SEND_CONCURRENCY) {
      const chunk = slice.slice(i, i + SEND_CONCURRENCY);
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
            webOrigin,
            apiOrigin,
            newsletterTokens,
          });
          return dispatchNewsletterEmail({
            payload,
            brevo,
            mailer,
            fetchImpl,
          });
        }),
      );

      for (const outcome of outcomes) {
        if (outcome.status === "fulfilled") {
          batchSent += 1;
        } else {
          batchFailed += 1;
          lastError =
            outcome.reason instanceof Error
              ? outcome.reason.message
              : String(outcome.reason);
        }
      }
    }

    const nextSentCount = (campaign.sentCount ?? 0) + batchSent;
    const nextFailedCount = (campaign.failedCount ?? 0) + batchFailed;
    const finished = nextSentCount + nextFailedCount >= recipients.length;
    const nextStatus = finished
      ? nextSentCount === 0 && nextFailedCount > 0
        ? "failed"
        : "sent"
      : "sending";

    await col.updateOne(
      { _id: campaign._id },
      {
        $set: {
          sentCount: nextSentCount,
          failedCount: nextFailedCount,
          status: nextStatus,
          provider,
          lastBatchAtMs: nowMs,
          ...(finished ? { completedAtMs: nowMs } : {}),
          ...(lastError ? { lastError } : {}),
        },
      },
    );

    result.emailsSent += batchSent;
    result.emailsFailed += batchFailed;
    remainingBudget -= slice.length;
    if (finished) {
      result.campaignsCompleted += 1;
    }
  }

  logger?.info(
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
