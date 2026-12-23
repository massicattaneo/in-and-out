import {
  apiError,
  newsletterRequestUnsubscribeResponseSchema,
  newsletterUnsubscribeTokenResponseSchema,
  stripTrailingSlashes,
  type ApiError,
  type NewsletterLocale,
  type NewsletterRequestUnsubscribeInput,
  type NewsletterRequestUnsubscribeResponse,
  type NewsletterUnsubscribeTokenResponse,
} from "@in-and-out/domain";
import { errAsync, ResultAsync } from "neverthrow";
import type { Db } from "mongodb";
import type { NewsletterTokenService } from "../../newsletter/tokens.js";
import { findLegacyUserByEmail, normalizeEmail } from "../customerAccount.js";
import { deliverNewsletterUnsubscribeEmail } from "./newsletterEmailDelivery.js";
import {
  isVerifiedAccountOwner,
  NEWSLETTER_SUBSCRIBERS_COLLECTION,
  syncLegacyUsersPromotionPreference,
  upsertSubscriberRecord,
  type NewsletterServiceOptions,
} from "./subscriberPersistence.js";

interface UnsubscribeRequestContext {
  email: string;
  input: NewsletterRequestUnsubscribeInput;
  options: NewsletterServiceOptions;
  apiOrigin: string;
  nowMs: number;
}

async function unsubscribeVerifiedAccountOwner(
  db: Db,
  context: UnsubscribeRequestContext,
): Promise<NewsletterRequestUnsubscribeResponse> {
  const legacyUserId = await syncLegacyUsersPromotionPreference(db, {
    email: context.email,
    subscriptionState: "unsubscribed",
    locale: context.input.locale,
    nowMs: context.nowMs,
  });
  await upsertSubscriberRecord(db, {
    email: context.email,
    status: "unsubscribed",
    locale: context.input.locale,
    source: "newsletter-page",
    legacyUserId: legacyUserId ?? context.options.authenticatedCustomer?.legacyUserId ?? null,
    nowMs: context.nowMs,
  });

  return newsletterRequestUnsubscribeResponseSchema.parse({ status: "unsubscribed" });
}

async function sendGuestUnsubscribeConfirmation(
  db: Db,
  context: UnsubscribeRequestContext,
): Promise<NewsletterRequestUnsubscribeResponse> {
  const [subscriber, legacy] = await Promise.all([
    db.collection(NEWSLETTER_SUBSCRIBERS_COLLECTION).findOne({ email: context.email }),
    findLegacyUserByEmail(db, context.email),
  ]);

  const isCurrentlySubscribed =
    subscriber?.status === "subscribed" ||
    (!subscriber && legacy?.notifications.promotions === "email");

  if (isCurrentlySubscribed && context.options.mailer) {
    await deliverNewsletterUnsubscribeEmail({
      mailer: context.options.mailer,
      tokenService: context.options.tokenService,
      email: context.email,
      locale: context.input.locale,
      webOrigin: context.options.webOrigin,
      apiOrigin: context.apiOrigin,
      nowMs: context.nowMs,
    });
  }

  return newsletterRequestUnsubscribeResponseSchema.parse({ status: "confirmation_sent" });
}

async function applyTokenUnsubscribe(
  db: Db,
  params: { email: string; locale: NewsletterLocale; nowMs: number },
): Promise<NewsletterUnsubscribeTokenResponse> {
  const legacyUserId = await syncLegacyUsersPromotionPreference(db, {
    email: params.email,
    subscriptionState: "unsubscribed",
    locale: params.locale,
    nowMs: params.nowMs,
  });
  await upsertSubscriberRecord(db, {
    email: params.email,
    status: "unsubscribed",
    locale: params.locale,
    source: "newsletter-page",
    legacyUserId,
    nowMs: params.nowMs,
  });

  return newsletterUnsubscribeTokenResponseSchema.parse({
    status: "unsubscribed",
    email: params.email,
  });
}

/** Unsubscribes the authenticated owner immediately or emails a signed unsubscribe link without leaking email existence. */
export function requestNewsletterUnsubscribe(
  db: Db,
  input: NewsletterRequestUnsubscribeInput,
  options: NewsletterServiceOptions,
): ResultAsync<NewsletterRequestUnsubscribeResponse, ApiError> {
  const nowMs = options.nowMs ?? Date.now();
  const email = normalizeEmail(input.email);
  const apiOrigin = stripTrailingSlashes(options.apiOrigin ?? options.webOrigin);
  const context: UnsubscribeRequestContext = { email, input, options, apiOrigin, nowMs };

  const task = isVerifiedAccountOwner(options.authenticatedCustomer, email)
    ? unsubscribeVerifiedAccountOwner(db, context)
    : sendGuestUnsubscribeConfirmation(db, context);

  return ResultAsync.fromPromise(task, (error) =>
    apiError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Failed to process newsletter unsubscription",
      service: "newsletter",
      originalError: error,
    }),
  );
}

/** Verifies a signed unsubscribe token and marks the email unsubscribed in both `newsletter_subscribers` and `users`. */
export function unsubscribeNewsletterWithToken(
  db: Db,
  token: string,
  options: { tokenService: NewsletterTokenService; nowMs?: number },
): ResultAsync<NewsletterUnsubscribeTokenResponse, ApiError> {
  const nowMs = options.nowMs ?? Date.now();
  const verified = options.tokenService.verifyToken(token, "unsubscribe", nowMs);
  if (!verified) {
    return errAsync(
      apiError({
        code: "BAD_REQUEST",
        message: "Invalid or expired unsubscribe link",
        service: "newsletter",
      }),
    );
  }

  return ResultAsync.fromPromise(
    applyTokenUnsubscribe(db, {
      email: verified.email,
      locale: verified.locale,
      nowMs,
    }),
    (error) =>
      apiError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to unsubscribe from newsletter",
        service: "newsletter",
        originalError: error,
      }),
  );
}
