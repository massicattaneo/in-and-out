import {
  canonicalizePublicWebOrigin,
  stripTrailingSlashes,
  type NewsletterLocale,
} from "@in-and-out/domain";
import {
  buildNewsletterConfirmEmailMessage,
  buildNewsletterUnsubscribeEmailMessage,
  buildNewsletterWelcomeEmailMessage,
  type AuthMailer,
} from "../../auth/mailer.js";
import type { NewsletterTokenService } from "../../newsletter/tokens.js";

function buildNewsletterPageUrl(
  baseOrigin: string,
  locale: NewsletterLocale,
  action: "confirm" | "unsubscribe",
  token: string,
): string {
  const cleanOrigin = canonicalizePublicWebOrigin(baseOrigin);
  const params = new URLSearchParams({ action, token });
  return `${cleanOrigin}/${locale}/newsletter?${params.toString()}`;
}

function buildOneClickUnsubscribeUrl(baseOrigin: string, token: string): string {
  const cleanOrigin = stripTrailingSlashes(baseOrigin);
  const params = new URLSearchParams({ token });
  return `${cleanOrigin}/api/newsletter/one-click-unsubscribe?${params.toString()}`;
}

export interface WelcomeEmailDeliveryParams {
  mailer: AuthMailer;
  tokenService: NewsletterTokenService;
  email: string;
  locale: NewsletterLocale;
  webOrigin: string;
  apiOrigin: string;
  nowMs: number;
  onDeliveryError?: (mailErr: unknown) => void;
}

export interface ConfirmEmailDeliveryParams {
  mailer: AuthMailer;
  tokenService: NewsletterTokenService;
  email: string;
  locale: NewsletterLocale;
  webOrigin: string;
  nowMs: number;
}

export interface UnsubscribeEmailDeliveryParams {
  mailer: AuthMailer;
  tokenService: NewsletterTokenService;
  email: string;
  locale: NewsletterLocale;
  webOrigin: string;
  apiOrigin: string;
  nowMs: number;
}

/** Signs an unsubscribe token and dispatches the localized newsletter welcome email. */
export async function deliverNewsletterWelcomeEmail(
  params: WelcomeEmailDeliveryParams,
): Promise<void> {
  const unsubToken = params.tokenService.signUnsubscribeToken(
    params.email,
    params.locale,
    params.nowMs,
  );
  await params.mailer
    .sendEmail(
      buildNewsletterWelcomeEmailMessage({
        email: params.email,
        locale: params.locale,
        unsubscribeUrl: buildNewsletterPageUrl(
          params.webOrigin,
          params.locale,
          "unsubscribe",
          unsubToken,
        ),
        oneClickUnsubscribeUrl: buildOneClickUnsubscribeUrl(params.apiOrigin, unsubToken),
      }),
    )
    .catch((mailErr: unknown) => {
      params.onDeliveryError?.(mailErr);
    });
}

/** Signs a confirmation token and dispatches the localized double opt-in email. */
export async function deliverNewsletterConfirmEmail(
  params: ConfirmEmailDeliveryParams,
): Promise<void> {
  const confirmToken = params.tokenService.signConfirmToken(
    params.email,
    params.locale,
    params.nowMs,
  );
  await params.mailer
    .sendEmail(
      buildNewsletterConfirmEmailMessage({
        email: params.email,
        locale: params.locale,
        confirmUrl: buildNewsletterPageUrl(
          params.webOrigin,
          params.locale,
          "confirm",
          confirmToken,
        ),
      }),
    )
    .catch((mailErr: unknown) => {
      console.warn("[newsletter] Failed to send double opt-in confirmation email", mailErr);
    });
}

/** Signs an unsubscribe token and dispatches the localized unsubscribe confirmation email. */
export async function deliverNewsletterUnsubscribeEmail(
  params: UnsubscribeEmailDeliveryParams,
): Promise<void> {
  const unsubToken = params.tokenService.signUnsubscribeToken(
    params.email,
    params.locale,
    params.nowMs,
  );
  await params.mailer
    .sendEmail(
      buildNewsletterUnsubscribeEmailMessage({
        email: params.email,
        locale: params.locale,
        unsubscribeUrl: buildNewsletterPageUrl(
          params.webOrigin,
          params.locale,
          "unsubscribe",
          unsubToken,
        ),
        oneClickUnsubscribeUrl: buildOneClickUnsubscribeUrl(params.apiOrigin, unsubToken),
      }),
    )
    .catch(() => {});
}
