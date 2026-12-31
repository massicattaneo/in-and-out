import { canonicalizePublicWebOrigin, type SendTestNewsletterInput } from "@in-and-out/domain";
import type { AuthMailer, SendEmailPayload } from "../../auth/mailer.js";
import {
  renderCustomerEmailFooterRows,
  renderEmailBrandLogoHtml,
  renderEmailFontFaceStyle,
} from "../../auth/mailer/emailLayout.js";
import type { NewsletterTokenService } from "../../newsletter/tokens.js";
import type { BrevoConfig } from "./campaignTypes.js";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function sanitizeHttpUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function resolveUnsubscribeLinks(params: {
  toEmail: string;
  locale: "es" | "en";
  cleanWeb: string;
  cleanApi: string;
  newsletterTokens?: NewsletterTokenService;
}): { unsubscribePageUrl: string; oneClickUrl?: string } {
  const { toEmail, locale, cleanWeb, cleanApi, newsletterTokens } = params;
  if (!newsletterTokens) {
    return { unsubscribePageUrl: `${cleanWeb}/${locale}/newsletter` };
  }
  const token = newsletterTokens.signUnsubscribeToken(toEmail, locale);
  const encodedToken = encodeURIComponent(token);
  return {
    unsubscribePageUrl: `${cleanWeb}/${locale}/newsletter?action=unsubscribe&token=${encodedToken}`,
    oneClickUrl: `${cleanApi}/api/newsletter/one-click-unsubscribe?token=${encodedToken}`,
  };
}

function formatGreeting(recipientName: string | undefined, locale: "es" | "en"): string {
  const trimmed = recipientName?.trim();
  if (!trimmed) return "";
  return locale === "en" ? `Hi ${trimmed},` : `Hola ${trimmed},`;
}

function renderBodyParagraphsHtml(body: string): string {
  return body
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
    .map(
      (paragraph) =>
        `<p style="margin:0 0 14px;font-size:15px;line-height:1.65;color:#333333;">${escapeHtml(paragraph).replace(/\n/g, "<br/>")}</p>`,
    )
    .join("");
}

function renderBannerImageRow(safeImage: string | null, headline: string): string {
  if (!safeImage) return "";
  return `<tr><td><img src="${escapeHtml(safeImage)}" alt="${escapeHtml(headline)}" style="display:block;width:100%;max-height:320px;object-fit:cover;" /></td></tr>`;
}

function renderCtaBlock(safeCtaUrl: string | null, ctaLabel: string): string {
  if (!safeCtaUrl || !ctaLabel) return "";
  return `<div style="margin:24px 0 8px;"><a href="${escapeHtml(safeCtaUrl)}" style="display:inline-block;background:#56ab29;color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;padding:12px 22px;border-radius:10px;">${escapeHtml(ctaLabel)}</a></div>`;
}

function renderUnsubscribeFooter(unsubscribePageUrl: string, locale: "es" | "en"): string {
  const escapedUrl = escapeHtml(unsubscribePageUrl);
  if (locale === "en") {
    return `You receive this email because you subscribed to In&amp;Out Belleza updates. <a href="${escapedUrl}" style="color:#57534e;">Unsubscribe</a>.`;
  }
  return `Recibes este correo porque estás suscrita a las novedades de In&amp;Out Belleza. <a href="${escapedUrl}" style="color:#57534e;">Darse de baja</a>.`;
}

function renderCampaignHtml(params: {
  locale: "es" | "en";
  headline: string;
  greeting: string;
  htmlParagraphs: string;
  safeImage: string | null;
  safeCtaUrl: string | null;
  ctaLabel: string;
  unsubscribePageUrl: string;
  webOrigin: string;
}): string {
  const greetingBlock = params.greeting
    ? `<p style="margin:0 0 14px;font-size:15px;color:#333333;">${escapeHtml(params.greeting)}</p>`
    : "";

  const origin = canonicalizePublicWebOrigin(params.webOrigin);

  return `<!doctype html>
<html lang="${params.locale}">
  <head>
    <meta charset="UTF-8" />
    ${renderEmailFontFaceStyle(origin)}
  </head>
  <body style="margin:0;padding:0;background:#f4f4f2;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:24px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e5e5e2;">
            <tr>
              <td style="background:#141414;padding:18px 28px;color:#ffffff;">
                ${renderEmailBrandLogoHtml({ origin, tone: "light", size: "md" })}
                <div style="font-size:12px;color:#a8a29e;margin-top:8px;">Málaga</div>
              </td>
            </tr>
            ${renderBannerImageRow(params.safeImage, params.headline)}
            <tr>
              <td style="padding:28px;">
                <h1 style="margin:0 0 14px;font-size:22px;line-height:1.3;color:#111111;">${escapeHtml(params.headline)}</h1>
                ${greetingBlock}
                ${params.htmlParagraphs}
                ${renderCtaBlock(params.safeCtaUrl, params.ctaLabel)}
              </td>
            </tr>
            <tr>
              <td style="background:#fafaf9;border-top:1px solid #e7e5e4;padding:16px 28px;font-size:12px;color:#57534e;line-height:1.5;text-align:center;">
                ${renderUnsubscribeFooter(params.unsubscribePageUrl, params.locale)}
              </td>
            </tr>
            ${renderCustomerEmailFooterRows({
              webOrigin: params.webOrigin,
              locale: params.locale,
              unsubscribeUrl: params.unsubscribePageUrl,
            })}
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function buildPlainTextBody(params: {
  headline: string;
  greeting: string;
  body: string;
  safeCtaUrl: string | null;
  ctaLabel: string;
  unsubscribePageUrl: string;
  locale: "es" | "en";
}): string {
  const ctaLine =
    params.safeCtaUrl && params.ctaLabel ? `${params.ctaLabel}: ${params.safeCtaUrl}` : "";
  const unsubscribeLine =
    params.locale === "en"
      ? `Unsubscribe: ${params.unsubscribePageUrl}`
      : `Darse de baja: ${params.unsubscribePageUrl}`;

  return [params.headline, params.greeting, params.body, ctaLine, unsubscribeLine]
    .filter(Boolean)
    .join("\n\n");
}

interface NewsletterCampaignEmailParams {
  toEmail: string;
  recipientName?: string;
  locale?: "es" | "en";
  subject: string;
  headline: string;
  body: string;
  imageUrl?: string;
  ctaLabel?: string;
  ctaUrl?: string;
  webOrigin: string;
  apiOrigin?: string;
  newsletterTokens?: NewsletterTokenService;
}

function buildUnsubscribeHeaders(
  unsubscribePageUrl: string,
  oneClickUrl: string | undefined,
): Record<string, string> | undefined {
  if (!oneClickUrl) return undefined;
  return {
    "List-Unsubscribe": `<${oneClickUrl}>, <${unsubscribePageUrl}>`,
    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
  };
}

/** Builds a clean, escaped, branded HTML + plain-text newsletter email with RFC 8058 unsubscribe headers. */
export function buildNewsletterCampaignEmailMessage(
  params: NewsletterCampaignEmailParams,
): SendEmailPayload {
  const locale = params.locale ?? "es";
  const cleanWeb = canonicalizePublicWebOrigin(params.webOrigin);
  const cleanApi = canonicalizePublicWebOrigin(params.apiOrigin ?? params.webOrigin);
  const safeImage = sanitizeHttpUrl(params.imageUrl ?? "");
  const safeCtaUrl = sanitizeHttpUrl(params.ctaUrl ?? "");
  const ctaLabel = params.ctaLabel?.trim() || "";

  const { unsubscribePageUrl, oneClickUrl } = resolveUnsubscribeLinks({
    toEmail: params.toEmail,
    locale,
    cleanWeb,
    cleanApi,
    newsletterTokens: params.newsletterTokens,
  });

  const greeting = formatGreeting(params.recipientName, locale);
  const html = renderCampaignHtml({
    locale,
    headline: params.headline,
    greeting,
    htmlParagraphs: renderBodyParagraphsHtml(params.body),
    safeImage,
    safeCtaUrl,
    ctaLabel,
    unsubscribePageUrl,
    webOrigin: cleanWeb,
  });
  const text = buildPlainTextBody({
    headline: params.headline,
    greeting,
    body: params.body,
    safeCtaUrl,
    ctaLabel,
    unsubscribePageUrl,
    locale,
  });
  const headers = buildUnsubscribeHeaders(unsubscribePageUrl, oneClickUrl);

  return {
    to: params.toEmail,
    subject: params.subject,
    text,
    html,
    ...(headers ? { headers } : {}),
  };
}

async function sendViaBrevo(
  payload: SendEmailPayload,
  brevo: BrevoConfig,
  fetchImpl: typeof fetch,
): Promise<void> {
  const res = await fetchImpl("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      "api-key": brevo.apiKey,
    },
    body: JSON.stringify({
      sender: {
        name: brevo.senderName ?? "In&Out Belleza",
        email: brevo.senderEmail,
      },
      to: [{ email: payload.to }],
      subject: payload.subject,
      htmlContent: payload.html,
      textContent: payload.text,
      ...(payload.headers ? { headers: payload.headers } : {}),
    }),
    signal: AbortSignal.timeout(15_000),
  });

  if (!res.ok) {
    const bodyText = await res.text().catch(() => "");
    let detail = bodyText.slice(0, 260);
    try {
      const parsed = JSON.parse(bodyText) as { message?: unknown };
      if (typeof parsed?.message === "string" && parsed.message.trim()) {
        detail = parsed.message.trim();
      }
    } catch {
      // Keep raw response excerpt when body is not JSON.
    }
    throw new Error(`Brevo API error ${res.status}: ${detail}`);
  }
}

/** Sends a single email via Brevo REST API if configured, otherwise via SMTP `AuthMailer`. */
export async function dispatchNewsletterEmail(params: {
  payload: SendEmailPayload;
  brevo?: BrevoConfig;
  mailer?: AuthMailer;
  fetchImpl?: typeof fetch;
}): Promise<"brevo" | "smtp"> {
  const { payload, brevo, mailer, fetchImpl = fetch } = params;

  if (brevo?.apiKey) {
    await sendViaBrevo(payload, brevo, fetchImpl);
    return "brevo";
  }

  if (!mailer) {
    throw new Error("No newsletter transport configured (neither Brevo nor SMTP)");
  }

  await mailer.sendEmail(payload);
  return "smtp";
}

/** Sends a single test newsletter email strictly via SMTP (`AuthMailer`), reserving Brevo for bulk campaigns. */
export async function sendTestNewsletterEmail(
  input: SendTestNewsletterInput,
  options: {
    mailer?: AuthMailer;
    newsletterTokens?: NewsletterTokenService;
    webOrigin: string;
    apiOrigin?: string;
  },
): Promise<{ sent: true; provider: "smtp" }> {
  if (!options.mailer) {
    throw new Error("No SMTP mailer configured for test newsletter");
  }

  const payload = buildNewsletterCampaignEmailMessage({
    toEmail: input.toEmail,
    recipientName: "Prueba",
    locale: "es",
    subject: `[PRUEBA] ${input.subject}`,
    headline: input.headline,
    body: input.body,
    imageUrl: input.imageUrl,
    ctaLabel: input.ctaLabel,
    ctaUrl: input.ctaUrl,
    webOrigin: options.webOrigin,
    apiOrigin: options.apiOrigin,
    newsletterTokens: options.newsletterTokens,
  });

  await options.mailer.sendEmail(payload);

  return { sent: true, provider: "smtp" };
}
