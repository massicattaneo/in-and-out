import {
  apiError,
  newsletterConfirmResponseSchema,
  newsletterMyStatusResponseSchema,
  newsletterRequestUnsubscribeResponseSchema,
  newsletterSubscribeResponseSchema,
  newsletterUnsubscribeTokenResponseSchema,
  stripTrailingSlashes,
  type ApiError,
  type AuthSessionUser,
  type NewsletterConfirmResponse,
  type NewsletterLocale,
  type NewsletterMyStatusResponse,
  type NewsletterRequestUnsubscribeInput,
  type NewsletterRequestUnsubscribeResponse,
  type NewsletterSource,
  type NewsletterSubscribeInput,
  type NewsletterSubscribeResponse,
  type NewsletterUnsubscribeTokenResponse,
} from "@in-and-out/domain";
import { errAsync, ResultAsync } from "neverthrow";
import type { Db } from "mongodb";
import {
  buildNewsletterConfirmEmailMessage,
  buildNewsletterUnsubscribeEmailMessage,
  buildNewsletterWelcomeEmailMessage,
  type AuthMailer,
} from "../auth/mailer.js";
import type { NewsletterTokenService } from "../newsletter/tokens.js";
import { findLegacyUserByEmail, normalizeEmail } from "./customerAccount.js";

const COLLECTION_NAME = "newsletter_subscribers";

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildNewsletterPageUrl(
  baseOrigin: string,
  locale: NewsletterLocale,
  action: "confirm" | "unsubscribe",
  token: string,
): string {
  const cleanOrigin = stripTrailingSlashes(baseOrigin);
  const params = new URLSearchParams({ action, token });
  return `${cleanOrigin}/${locale}/newsletter?${params.toString()}`;
}

function buildOneClickUnsubscribeUrl(baseOrigin: string, token: string): string {
  const cleanOrigin = stripTrailingSlashes(baseOrigin);
  const params = new URLSearchParams({ token });
  return `${cleanOrigin}/api/newsletter/one-click-unsubscribe?${params.toString()}`;
}

async function syncLegacyUsersPromotionPref(
  db: Db,
  email: string,
  subscribed: boolean,
  locale: NewsletterLocale,
  nowMs: number,
): Promise<string | null> {
  const normalized = normalizeEmail(email);
  if (!normalized) return null;

  const caseInsensitive = new RegExp(`^${escapeRegex(normalized)}$`, "i");
  const legacy = await findLegacyUserByEmail(db, normalized);

  await db.collection("users").updateMany(
    {
      deleted: { $ne: true },
      $or: [{ email: normalized }, { email: caseInsensitive }, { _email: normalized }],
    },
    {
      $set: {
        "notifications.promotions": subscribed ? "email" : "none",
        ...(!subscribed ? { "notifications.news": "none" } : { privacy: true }),
        lang: locale,
        lastActionOnline: nowMs,
      },
    },
  );

  return legacy?._id ?? null;
}

async function upsertSubscriberRecord(
  db: Db,
  params: {
    email: string;
    status: "pending" | "subscribed" | "unsubscribed";
    locale: NewsletterLocale;
    source: NewsletterSource;
    legacyUserId: string | null;
    nowMs: number;
  },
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

  await db.collection(COLLECTION_NAME).updateOne(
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
  const subscriber = await db.collection(COLLECTION_NAME).findOne({ email });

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

export interface NewsletterServiceOptions {
  tokenService: NewsletterTokenService;
  mailer?: AuthMailer;
  webOrigin: string;
  apiOrigin?: string;
  authenticatedCustomer?: AuthSessionUser | null;
  nowMs?: number;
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

  const isOwnVerifiedAccount = Boolean(
    options.authenticatedCustomer &&
    options.authenticatedCustomer.emailVerified &&
    normalizeEmail(options.authenticatedCustomer.email) === email,
  );

  return ResultAsync.fromPromise(
    (async () => {
      if (isOwnVerifiedAccount) {
        const legacyUserId = await syncLegacyUsersPromotionPref(
          db,
          email,
          true,
          input.locale,
          nowMs,
        );
        await upsertSubscriberRecord(db, {
          email,
          status: "subscribed",
          locale: input.locale,
          source: input.source,
          legacyUserId: legacyUserId ?? options.authenticatedCustomer?.legacyUserId ?? null,
          nowMs,
        });

        if (options.mailer) {
          const unsubToken = options.tokenService.signUnsubscribeToken(email, input.locale, nowMs);
          await options.mailer
            .sendEmail(
              buildNewsletterWelcomeEmailMessage({
                email,
                locale: input.locale,
                unsubscribeUrl: buildNewsletterPageUrl(
                  options.webOrigin,
                  input.locale,
                  "unsubscribe",
                  unsubToken,
                ),
                oneClickUnsubscribeUrl: buildOneClickUnsubscribeUrl(apiOrigin, unsubToken),
              }),
            )
            .catch(() => {});
        }

        return newsletterSubscribeResponseSchema.parse({ status: "subscribed" });
      }

      const existing = await db.collection(COLLECTION_NAME).findOne({ email });
      if (!existing || existing.status !== "subscribed") {
        const legacy = await findLegacyUserByEmail(db, email);
        await upsertSubscriberRecord(db, {
          email,
          status: "pending",
          locale: input.locale,
          source: input.source,
          legacyUserId: legacy?._id ?? null,
          nowMs,
        });
      }

      if (options.mailer) {
        const confirmToken = options.tokenService.signConfirmToken(email, input.locale, nowMs);
        await options.mailer
          .sendEmail(
            buildNewsletterConfirmEmailMessage({
              email,
              locale: input.locale,
              confirmUrl: buildNewsletterPageUrl(
                options.webOrigin,
                input.locale,
                "confirm",
                confirmToken,
              ),
            }),
          )
          .catch(() => {});
      }

      return newsletterSubscribeResponseSchema.parse({ status: "pending_confirmation" });
    })(),
    (error) =>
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
    (async () => {
      const legacyUserId = await syncLegacyUsersPromotionPref(
        db,
        verified.email,
        true,
        verified.locale,
        nowMs,
      );
      await upsertSubscriberRecord(db, {
        email: verified.email,
        status: "subscribed",
        locale: verified.locale,
        source: "newsletter-page",
        legacyUserId,
        nowMs,
      });

      if (options.mailer) {
        const unsubToken = options.tokenService.signUnsubscribeToken(
          verified.email,
          verified.locale,
          nowMs,
        );
        await options.mailer
          .sendEmail(
            buildNewsletterWelcomeEmailMessage({
              email: verified.email,
              locale: verified.locale,
              unsubscribeUrl: buildNewsletterPageUrl(
                options.webOrigin,
                verified.locale,
                "unsubscribe",
                unsubToken,
              ),
              oneClickUnsubscribeUrl: buildOneClickUnsubscribeUrl(apiOrigin, unsubToken),
            }),
          )
          .catch(() => {});
      }

      return newsletterConfirmResponseSchema.parse({
        status: "subscribed",
        email: verified.email,
      });
    })(),
    (error) =>
      apiError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to confirm newsletter subscription",
        service: "newsletter",
        originalError: error,
      }),
  );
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

  const isOwnVerifiedAccount = Boolean(
    options.authenticatedCustomer &&
    options.authenticatedCustomer.emailVerified &&
    normalizeEmail(options.authenticatedCustomer.email) === email,
  );

  return ResultAsync.fromPromise(
    (async () => {
      if (isOwnVerifiedAccount) {
        const legacyUserId = await syncLegacyUsersPromotionPref(
          db,
          email,
          false,
          input.locale,
          nowMs,
        );
        await upsertSubscriberRecord(db, {
          email,
          status: "unsubscribed",
          locale: input.locale,
          source: "newsletter-page",
          legacyUserId: legacyUserId ?? options.authenticatedCustomer?.legacyUserId ?? null,
          nowMs,
        });

        return newsletterRequestUnsubscribeResponseSchema.parse({ status: "unsubscribed" });
      }

      const [subscriber, legacy] = await Promise.all([
        db.collection(COLLECTION_NAME).findOne({ email }),
        findLegacyUserByEmail(db, email),
      ]);

      const isCurrentlySubscribed =
        subscriber?.status === "subscribed" ||
        (!subscriber && legacy?.notifications.promotions === "email");

      if (isCurrentlySubscribed && options.mailer) {
        const unsubToken = options.tokenService.signUnsubscribeToken(email, input.locale, nowMs);
        await options.mailer
          .sendEmail(
            buildNewsletterUnsubscribeEmailMessage({
              email,
              locale: input.locale,
              unsubscribeUrl: buildNewsletterPageUrl(
                options.webOrigin,
                input.locale,
                "unsubscribe",
                unsubToken,
              ),
              oneClickUnsubscribeUrl: buildOneClickUnsubscribeUrl(apiOrigin, unsubToken),
            }),
          )
          .catch(() => {});
      }

      return newsletterRequestUnsubscribeResponseSchema.parse({ status: "confirmation_sent" });
    })(),
    (error) =>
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
    (async () => {
      const legacyUserId = await syncLegacyUsersPromotionPref(
        db,
        verified.email,
        false,
        verified.locale,
        nowMs,
      );
      await upsertSubscriberRecord(db, {
        email: verified.email,
        status: "unsubscribed",
        locale: verified.locale,
        source: "newsletter-page",
        legacyUserId,
        nowMs,
      });

      return newsletterUnsubscribeTokenResponseSchema.parse({
        status: "unsubscribed",
        email: verified.email,
      });
    })(),
    (error) =>
      apiError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to unsubscribe from newsletter",
        service: "newsletter",
        originalError: error,
      }),
  );
}
