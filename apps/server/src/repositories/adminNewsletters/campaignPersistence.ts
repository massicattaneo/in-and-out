import {
  apiError,
  type AdminNewsletterCampaignItem,
  type ApiError,
  type CreateNewsletterCampaignInput,
  type ListAdminNewsletterCampaignsOutput,
} from "@in-and-out/domain";
import { ObjectId, type Db } from "mongodb";
import { errAsync, okAsync, ResultAsync } from "neverthrow";
import { resolveNewsletterAudience } from "./audienceResolution.js";
import {
  NEWSLETTER_CAMPAIGNS_COLLECTION,
  type BrevoConfig,
  type NewsletterCampaignDoc,
  type NewsletterRecipient,
} from "./campaignTypes.js";

function toCampaignItem(doc: NewsletterCampaignDoc): AdminNewsletterCampaignItem {
  return {
    id: doc._id.toHexString(),
    subject: doc.subject,
    headline: doc.headline,
    body: doc.body,
    imageUrl: doc.imageUrl,
    ctaLabel: doc.ctaLabel,
    ctaUrl: doc.ctaUrl,
    audience: doc.audience,
    status: doc.status,
    sendFromDate: doc.sendFromDate,
    totalRecipients: doc.totalRecipients,
    sentCount: doc.sentCount,
    failedCount: doc.failedCount,
    provider: doc.provider ?? null,
    createdBy: doc.createdBy,
    createdAtMs: doc.createdAtMs,
    lastBatchAtMs: doc.lastBatchAtMs ?? null,
    completedAtMs: doc.completedAtMs ?? null,
    lastError: doc.lastError ?? null,
  };
}

function buildScheduledCampaignDoc(
  input: CreateNewsletterCampaignInput,
  recipients: NewsletterRecipient[],
  options: { createdBy: string; nowMs: number },
): NewsletterCampaignDoc {
  return {
    _id: new ObjectId(),
    subject: input.subject.trim(),
    headline: input.headline.trim(),
    body: input.body.trim(),
    imageUrl: input.imageUrl?.trim() ?? "",
    ctaLabel: input.ctaLabel?.trim() ?? "",
    ctaUrl: input.ctaUrl?.trim() ?? "",
    audience: input.audience,
    status: "scheduled",
    sendFromDate: input.sendFromDate,
    recipients,
    totalRecipients: recipients.length,
    sentCount: 0,
    failedCount: 0,
    provider: null,
    createdBy: options.createdBy,
    createdAtMs: options.nowMs,
    lastBatchAtMs: null,
    completedAtMs: null,
    lastError: null,
  };
}

export async function listNewsletterCampaigns(
  db: Db,
  options: { dailyLimit: number; brevo?: BrevoConfig; limit?: number },
): Promise<ListAdminNewsletterCampaignsOutput> {
  const docs = await db
    .collection<NewsletterCampaignDoc>(NEWSLETTER_CAMPAIGNS_COLLECTION)
    .find({}, { projection: { recipients: 0 } })
    .sort({ createdAtMs: -1 })
    .limit(options.limit ?? 50)
    .toArray();

  return {
    campaigns: docs.map(toCampaignItem),
    dailyLimit: Math.max(1, options.dailyLimit),
    provider: options.brevo?.apiKey ? "brevo" : "smtp",
  };
}

export function createNewsletterCampaign(
  db: Db,
  input: CreateNewsletterCampaignInput,
  options: { createdBy: string; nowMs?: number },
): ResultAsync<AdminNewsletterCampaignItem, ApiError> {
  const nowMs = options.nowMs ?? Date.now();
  return ResultAsync.fromPromise(resolveNewsletterAudience(db, input.audience, nowMs), (error) =>
    apiError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Failed to resolve newsletter audience",
      service: "admin-newsletters",
      originalError: error,
    }),
  ).andThen((recipients) => {
    if (recipients.length === 0) {
      return errAsync(
        apiError({
          code: "BAD_REQUEST",
          message: "No hay destinatarias suscritas que coincidan con el filtro seleccionado.",
          service: "admin-newsletters",
        }),
      );
    }

    const doc = buildScheduledCampaignDoc(input, recipients, {
      createdBy: options.createdBy,
      nowMs,
    });

    return ResultAsync.fromPromise(
      db.collection<NewsletterCampaignDoc>(NEWSLETTER_CAMPAIGNS_COLLECTION).insertOne(doc),
      (error) =>
        apiError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to schedule newsletter campaign",
          service: "admin-newsletters",
          originalError: error,
        }),
    ).map(() => toCampaignItem(doc));
  });
}

export function cancelNewsletterCampaign(
  db: Db,
  id: string,
): ResultAsync<{ id: string; status: "cancelled" }, ApiError> {
  if (!ObjectId.isValid(id)) {
    return errAsync(
      apiError({
        code: "BAD_REQUEST",
        message: "Invalid campaign id",
        service: "admin-newsletters",
      }),
    );
  }

  return ResultAsync.fromPromise(
    db
      .collection<NewsletterCampaignDoc>(NEWSLETTER_CAMPAIGNS_COLLECTION)
      .findOneAndUpdate(
        { _id: new ObjectId(id), status: { $in: ["scheduled", "sending"] } },
        { $set: { status: "cancelled" } },
        { returnDocument: "after" },
      ),
    (error) =>
      apiError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to cancel campaign",
        service: "admin-newsletters",
        originalError: error,
      }),
  ).andThen((updated) => {
    if (!updated) {
      return errAsync(
        apiError({
          code: "NOT_FOUND",
          message: "Campaña no encontrada o ya finalizada",
          service: "admin-newsletters",
        }),
      );
    }
    return okAsync({ id, status: "cancelled" as const });
  });
}
