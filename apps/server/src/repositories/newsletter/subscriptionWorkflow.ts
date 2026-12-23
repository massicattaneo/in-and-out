import {
  apiError,
  newsletterConfirmResponseSchema,
  newsletterSubscribeResponseSchema,
  stripTrailingSlashes,
  type ApiError,
  type NewsletterConfirmResponse,
  type NewsletterLocale,
  type NewsletterSubscribeInput,
  type NewsletterSubscribeResponse,
} from "@in-and-out/domain";
import { errAsync, ResultAsync } from "neverthrow";
import type { Db } from "mongodb";
import { findLegacyUserByEmail, normalizeEmail } from "../customerAccount.js";
import {
  deliverNewsletterConfirmEmail,
  deliverNewsletterWelcomeEmail,
} from "./newsletterEmailDelivery.js";
import {
  isVerifiedAccountOwner,
  NEWSLETTER_SUBSCRIBERS_COLLECTION,
  syncLegacyUsersPromotionPreference,
  upsertSubscriberRecord,
  type NewsletterServiceOptions,
} from "./subscriberPersistence.js";

interface SubscriptionExecutionContext {
  email: string;
  input: NewsletterSubscribeInput;
  options: NewsletterServiceOptions;
  apiOrigin: string;
  nowMs: number;
}

async function subscribeVerifiedAccountOwner(
  db: Db,
  context: SubscriptionExecutionContext,
): Promise<NewsletterSubscribeResponse> {
  const legacyUserId = await syncLegacyUsersPromotionPreference(db, {
    email: context.email,
    subscriptionState: "subscribed",
    locale: context.input.locale,
    nowMs: context.nowMs,
  });
  await upsertSubscriberRecord(db, {
    email: context.email,
    status: "subscribed",
    locale: context.input.locale,
    source: context.input.source,
    legacyUserId: legacyUserId ?? context.options.authenticatedCustomer?.legacyUserId ?? null,
    nowMs: context.nowMs,
  });

  if (context.options.mailer) {
    await deliverNewsletterWelcomeEmail({
      mailer: context.options.mailer,
      tokenService: context.options.tokenService,
      email: context.email,
      locale: context.input.locale,
      webOrigin: context.options.webOrigin,
      apiOrigin: context.apiOrigin,
      nowMs: context.nowMs,
      onDeliveryError: (mailErr) => {
        console.warn("[newsletter] Failed to send welcome email", mailErr);
      },
    });
  }

  return newsletterSubscribeResponseSchema.parse({ status: "subscribed" });
}

async function startGuestDoubleOptIn(
  db: Db,
  context: SubscriptionExecutionContext,
): Promise<NewsletterSubscribeResponse> {
  const existing = await db
    .collection(NEWSLETTER_SUBSCRIBERS_COLLECTION)
    .findOne({ email: context.email });
  if (!existing || existing.status !== "subscribed") {
    const legacy = await findLegacyUserByEmail(db, context.email);
    await upsertSubscriberRecord(db, {
      email: context.email,
      status: "pending",
      locale: context.input.locale,
      source: context.input.source,
      legacyUserId: legacy?._id ?? null,
      nowMs: context.nowMs,
    });
  }

  if (context.options.mailer) {
    await deliverNewsletterConfirmEmail({
      mailer: context.options.mailer,
      tokenService: context.options.tokenService,
      email: context.email,
      locale: context.input.locale,
      webOrigin: context.options.webOrigin,
      nowMs: context.nowMs,
    });
  }

  return newsletterSubscribeResponseSchema.parse({ status: "pending_confirmation" });
}

interface ConfirmationExecutionContext {
  email: string;
  locale: NewsletterLocale;
  options: Omit<NewsletterServiceOptions, "authenticatedCustomer">;
  apiOrigin: string;
  nowMs: number;
}

async function activateConfirmedSubscription(
  db: Db,
  context: ConfirmationExecutionContext,
): Promise<NewsletterConfirmResponse> {
  const legacyUserId = await syncLegacyUsersPromotionPreference(db, {
    email: context.email,
    subscriptionState: "subscribed",
    locale: context.locale,
    nowMs: context.nowMs,
  });
  await upsertSubscriberRecord(db, {
    email: context.email,
    status: "subscribed",
    locale: context.locale,
    source: "newsletter-page",
    legacyUserId,
    nowMs: context.nowMs,
  });

  if (context.options.mailer) {
    await deliverNewsletterWelcomeEmail({
      mailer: context.options.mailer,
      tokenService: context.options.tokenService,
      email: context.email,
      locale: context.locale,
      webOrigin: context.options.webOrigin,
      apiOrigin: context.apiOrigin,
      nowMs: context.nowMs,
    });
  }

  return newsletterConfirmResponseSchema.parse({
    status: "subscribed",
    email: context.email,
  });
}

/** Subscribes an authenticated verified user immediately or starts double opt-in for guests. */
export function subscribeToNewsletter(
  db: Db,
  input: NewsletterSubscribeInput,
  options: NewsletterServiceOptions,
): ResultAsync<NewsletterSubscribeResponse, ApiError> {
  const nowMs = options.nowMs ?? Date.now();
  const email = normalizeEmail(input.email);
  const apiOrigin = stripTrailingSlashes(options.apiOrigin ?? options.webOrigin);
  const context: SubscriptionExecutionContext = { email, input, options, apiOrigin, nowMs };

  const task = isVerifiedAccountOwner(options.authenticatedCustomer, email)
    ? subscribeVerifiedAccountOwner(db, context)
    : startGuestDoubleOptIn(db, context);

  return ResultAsync.fromPromise(task, (error) =>
    apiError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Failed to process newsletter subscription",
      service: "newsletter",
      originalError: error,
    }),
  );
}

/** Confirms a double opt-in token and activates the subscription across `newsletter_subscribers` and `users`. */
export function confirmNewsletterSubscription(
  db: Db,
  token: string,
  options: Omit<NewsletterServiceOptions, "authenticatedCustomer">,
): ResultAsync<NewsletterConfirmResponse, ApiError> {
  const nowMs = options.nowMs ?? Date.now();
  const verified = options.tokenService.verifyToken(token, "confirm", nowMs);
  if (!verified) {
    return errAsync(
      apiError({
        code: "BAD_REQUEST",
        message: "Invalid or expired confirmation link",
        service: "newsletter",
      }),
    );
  }

  const apiOrigin = stripTrailingSlashes(options.apiOrigin ?? options.webOrigin);

  return ResultAsync.fromPromise(
    activateConfirmedSubscription(db, {
      email: verified.email,
      locale: verified.locale,
      options,
      apiOrigin,
      nowMs,
    }),
    (error) =>
      apiError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to confirm newsletter subscription",
        service: "newsletter",
        originalError: error,
      }),
  );
}
