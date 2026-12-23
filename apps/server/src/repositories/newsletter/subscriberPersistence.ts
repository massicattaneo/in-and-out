import {
  newsletterMyStatusResponseSchema,
  type AuthSessionUser,
  type NewsletterLocale,
  type NewsletterMyStatusResponse,
  type NewsletterSource,
} from "@in-and-out/domain";
import type { Db } from "mongodb";
import type { AuthMailer } from "../../auth/mailer.js";
import type { NewsletterTokenService } from "../../newsletter/tokens.js";
import { findLegacyUserByEmail, normalizeEmail } from "../customerAccount.js";

export const NEWSLETTER_SUBSCRIBERS_COLLECTION = "newsletter_subscribers";

export interface NewsletterServiceOptions {
  tokenService: NewsletterTokenService;
  mailer?: AuthMailer;
  webOrigin: string;
  apiOrigin?: string;
  authenticatedCustomer?: AuthSessionUser | null;
  nowMs?: number;
}

export interface LegacyPromotionSyncParams {
  email: string;
  subscriptionState: "subscribed" | "unsubscribed";
  locale: NewsletterLocale;
  nowMs: number;
}

export interface UpsertSubscriberParams {
  email: string;
  status: "pending" | "subscribed" | "unsubscribed";
  locale: NewsletterLocale;
  source: NewsletterSource;
  legacyUserId: string | null;
  nowMs: number;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Checks whether the authenticated customer owns and has verified the normalized target email. */
export function isVerifiedAccountOwner(
  customer: AuthSessionUser | null | undefined,
  normalizedEmail: string,
): boolean {
  return Boolean(
    customer && customer.emailVerified && normalizeEmail(customer.email) === normalizedEmail,
  );
}

/** Mirrors a subscription state change onto matching non-deleted legacy `users` records. */
export async function syncLegacyUsersPromotionPreference(
  db: Db,
  params: LegacyPromotionSyncParams,
): Promise<string | null> {
  const normalized = normalizeEmail(params.email);
  if (!normalized) return null;

  const isSubscribed = params.subscriptionState === "subscribed";
  const caseInsensitive = new RegExp(`^${escapeRegex(normalized)}$`, "i");
  const legacy = await findLegacyUserByEmail(db, normalized);

  await db.collection("users").updateMany(
    {
      deleted: { $ne: true },
      $or: [{ email: normalized }, { email: caseInsensitive }, { _email: normalized }],
    },
    {
      $set: {
        "notifications.promotions": isSubscribed ? "email" : "none",
        ...(!isSubscribed ? { "notifications.news": "none" } : { privacy: true }),
        lang: params.locale,
        lastActionOnline: params.nowMs,
      },
    },
  );

  return legacy?._id ?? null;
}

/** Upserts a subscriber document in `newsletter_subscribers` with consent/unsubscribe timestamps. */
export async function upsertSubscriberRecord(
  db: Db,
  params: UpsertSubscriberParams,
): Promise<void> {
  const normalized = normalizeEmail(params.email);
  const setFields: Record<string, unknown> = {
    email: normalized,
    status: params.status,
    locale: params.locale,
    source: params.source,
    legacyUserId: params.legacyUserId,
    updatedAt: params.nowMs,
  };

  if (params.status === "subscribed") {
    setFields.consentedAt = params.nowMs;
    setFields.unsubscribedAt = null;
  } else if (params.status === "unsubscribed") {
    setFields.unsubscribedAt = params.nowMs;
  }

  await db.collection(NEWSLETTER_SUBSCRIBERS_COLLECTION).updateOne(
    { email: normalized },
    {
      $set: setFields,
      $setOnInsert: {
        createdAt: params.nowMs,
      },
    },
    { upsert: true },
  );
}

/** Keeps `newsletter_subscribers` aligned when a customer updates notification preferences in `/mi-cuenta`. */
export async function syncNewsletterSubscriberFromProfile(
  db: Db,
  params: {
    email: string;
    promotionsPref: "email" | "push" | "none";
    locale: NewsletterLocale;
    legacyUserId: string | null;
    nowMs?: number;
  },
): Promise<void> {
  const nowMs = params.nowMs ?? Date.now();
  await upsertSubscriberRecord(db, {
    email: params.email,
    status: params.promotionsPref === "email" ? "subscribed" : "unsubscribed",
    locale: params.locale,
    source: "account-profile",
    legacyUserId: params.legacyUserId,
    nowMs,
  });
}

/** Returns the current newsletter subscription status for an authenticated customer. */
export async function fetchAuthenticatedNewsletterStatus(
  db: Db,
  customer: AuthSessionUser,
): Promise<NewsletterMyStatusResponse> {
  const email = normalizeEmail(customer.email);
  const subscriber = await db.collection(NEWSLETTER_SUBSCRIBERS_COLLECTION).findOne({ email });

  if (subscriber && typeof subscriber.status === "string") {
    return newsletterMyStatusResponseSchema.parse({
      subscribed: subscriber.status === "subscribed",
      email,
    });
  }

  const legacy = await findLegacyUserByEmail(db, email);
  const subscribed =
    legacy?.notifications.promotions === "email" || customer.notifications?.promotions === "email";

  return newsletterMyStatusResponseSchema.parse({
    subscribed,
    email,
  });
}
