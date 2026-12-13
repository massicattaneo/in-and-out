import {
  apiError,
  type AdminNewsletterCampaignItem,
  type ApiError,
  type CreateNewsletterCampaignInput,
  type ListAdminNewsletterCampaignsOutput,
  type NewsletterAudienceEstimateOutput,
  type NewsletterAudienceFilter,
  type NewsletterCampaignStatus,
  type SendTestNewsletterInput,
} from "@in-and-out/domain";
import { ObjectId, type Db } from "mongodb";
import { errAsync, okAsync, ResultAsync } from "neverthrow";
import type { AuthMailer, SendEmailPayload } from "../auth/mailer.js";
import type { NewsletterTokenService } from "../newsletter/tokens.js";

export const NEWSLETTER_CAMPAIGNS_COLLECTION = "newsletter_campaigns";
const DAY_MS = 24 * 60 * 60 * 1000;
const BASIC_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface BrevoConfig {
  apiKey: string;
  senderEmail: string;
  senderName?: string;
}

export interface NewsletterRecipient {
  email: string;
  name: string;
  locale: "es" | "en";
}

export interface NewsletterCampaignDoc {
  _id: ObjectId;
  subject: string;
  headline: string;
  body: string;
  imageUrl: string;
  ctaLabel: string;
  ctaUrl: string;
  audience: NewsletterAudienceFilter;
  status: NewsletterCampaignStatus;
  sendFromDate: string;
  recipients: NewsletterRecipient[];
  totalRecipients: number;
  sentCount: number;
  failedCount: number;
  provider: "brevo" | "smtp" | null;
  createdBy: string;
  createdAtMs: number;
  lastBatchAtMs: number | null;
  completedAtMs: number | null;
  lastError: string | null;
}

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

/** Builds a clean, escaped, branded HTML + plain-text newsletter email with RFC 8058 unsubscribe headers. */
export function buildNewsletterCampaignEmailMessage(params: {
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
}): SendEmailPayload {
  const locale = params.locale ?? "es";
  const isEn = locale === "en";
  const cleanWeb = params.webOrigin.replace(/\/+$/, "");
  const cleanApi = (params.apiOrigin ?? params.webOrigin).replace(/\/+$/, "");
  const safeImage = sanitizeHttpUrl(params.imageUrl ?? "");
  const safeCtaUrl = sanitizeHttpUrl(params.ctaUrl ?? "");
  const ctaLabel = params.ctaLabel?.trim() || "";

  let unsubscribePageUrl = `${cleanWeb}/${locale}/newsletter`;
  let oneClickUrl: string | undefined;
  if (params.newsletterTokens) {
    const token = params.newsletterTokens.signUnsubscribeToken(params.toEmail, locale);
    unsubscribePageUrl = `${cleanWeb}/${locale}/newsletter?action=unsubscribe&token=${encodeURIComponent(token)}`;
    oneClickUrl = `${cleanApi}/api/newsletter/one-click-unsubscribe?token=${encodeURIComponent(token)}`;
  }

  const greeting = params.recipientName?.trim()
    ? isEn
      ? `Hi ${params.recipientName.trim()},`
      : `Hola ${params.recipientName.trim()},`
    : "";

  const paragraphs = params.body
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  const htmlParagraphs = paragraphs
    .map(
      (p) =>
        `<p style="margin:0 0 14px;font-size:15px;line-height:1.65;color:#333333;">${escapeHtml(p).replace(/\n/g, "<br/>")}</p>`,
    )
    .join("");

  const html = `<!doctype html>
<html lang="${locale}">
  <body style="margin:0;padding:0;background:#f4f4f2;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:24px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e5e5e2;">
            <tr>
              <td style="background:#141414;padding:20px 28px;color:#ffffff;">
                <div style="font-size:16px;font-weight:700;letter-spacing:0.04em;">IN&amp;OUT BELLEZA</div>
                <div style="font-size:12px;color:#a8a29e;margin-top:2px;">Málaga</div>
              </td>
            </tr>
            ${
              safeImage
                ? `<tr><td><img src="${escapeHtml(safeImage)}" alt="${escapeHtml(params.headline)}" style="display:block;width:100%;max-height:320px;object-fit:cover;" /></td></tr>`
                : ""
            }
            <tr>
              <td style="padding:28px;">
                <h1 style="margin:0 0 14px;font-size:22px;line-height:1.3;color:#111111;">${escapeHtml(params.headline)}</h1>
                ${greeting ? `<p style="margin:0 0 14px;font-size:15px;color:#333333;">${escapeHtml(greeting)}</p>` : ""}
                ${htmlParagraphs}
                ${
                  safeCtaUrl && ctaLabel
                    ? `<div style="margin:24px 0 8px;"><a href="${escapeHtml(safeCtaUrl)}" style="display:inline-block;background:#56ab29;color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;padding:12px 22px;border-radius:10px;">${escapeHtml(ctaLabel)}</a></div>`
                    : ""
                }
              </td>
            </tr>
            <tr>
              <td style="background:#fafaf9;border-top:1px solid #e7e5e4;padding:18px 28px;font-size:12px;color:#78716c;line-height:1.5;">
                ${
                  isEn
                    ? `You receive this email because you subscribed to In&amp;Out Belleza updates. <a href="${escapeHtml(unsubscribePageUrl)}" style="color:#57534e;">Unsubscribe</a>.`
                    : `Recibes este correo porque estás suscrita a las novedades de In&amp;Out Belleza. <a href="${escapeHtml(unsubscribePageUrl)}" style="color:#57534e;">Darse de baja</a>.`
                }
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const textParts = [
    params.headline,
    greeting,
    params.body,
    safeCtaUrl && ctaLabel ? `${ctaLabel}: ${safeCtaUrl}` : "",
    isEn ? `Unsubscribe: ${unsubscribePageUrl}` : `Darse de baja: ${unsubscribePageUrl}`,
  ].filter(Boolean);

  return {
    to: params.toEmail,
    subject: params.subject,
    text: textParts.join("\n\n"),
    html,
    ...(oneClickUrl
      ? {
          headers: {
            "List-Unsubscribe": `<${oneClickUrl}>, <${unsubscribePageUrl}>`,
            "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
          },
        }
      : {}),
  };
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
      throw new Error(`Brevo API error ${res.status}: ${bodyText.slice(0, 200)}`);
    }
    return "brevo";
  }

  if (!mailer) {
    throw new Error("No newsletter transport configured (neither Brevo nor SMTP)");
  }

  await mailer.sendEmail(payload);
  return "smtp";
}

/** Resolves deduplicated subscribed recipients matching the requested audience segment. */
export async function resolveNewsletterAudience(
  db: Db,
  filter: NewsletterAudienceFilter,
  nowMs = Date.now(),
): Promise<NewsletterRecipient[]> {
  const needLiveMetrics = filter.segment === "vip" || filter.segment === "at_risk";
  const yearCutoffMs = nowMs - 365 * DAY_MS;

  const [rawUsers, rawSubscribers, rawRecentBookings, rawRecentCash] = await Promise.all([
    db
      .collection("users")
      .find(
        {
          deleted: { $ne: true },
          "notifications.promotions": { $ne: "none" },
        },
        {
          projection: {
            _id: 1,
            email: 1,
            name: 1,
            lang: 1,
            lastVisited: 1,
            lastVisitedCenterIndex: 1,
            stats: 1,
          },
        },
      )
      .toArray(),
    db
      .collection("newsletter_subscribers")
      .find({}, { projection: { email: 1, status: 1, locale: 1 } })
      .toArray(),
    needLiveMetrics
      ? db
          .collection("bookings")
          .find(
            {
              start: { $gte: yearCutoffMs, $lte: nowMs },
              processId: { $ne: 96 },
            },
            { projection: { clientId: 1, start: 1 } },
          )
          .toArray()
      : Promise.resolve([]),
    filter.segment === "vip"
      ? db
          .collection("cash")
          .find(
            { date: { $gte: yearCutoffMs, $lte: nowMs } },
            { projection: { clientId: 1, amount: 1 } },
          )
          .toArray()
      : Promise.resolve([]),
  ]);

  const liveVisitsByClient = new Map<string, number>();
  const liveLastVisitByClient = new Map<string, number>();
  for (const b of rawRecentBookings) {
    const cid = b.clientId ? String(b.clientId).trim() : "";
    const start = typeof b.start === "number" ? b.start : 0;
    if (!cid || start <= 0) continue;
    liveVisitsByClient.set(cid, (liveVisitsByClient.get(cid) ?? 0) + 1);
    const prev = liveLastVisitByClient.get(cid) ?? 0;
    if (start > prev) liveLastVisitByClient.set(cid, start);
  }

  const liveSpentByClient = new Map<string, number>();
  for (const c of rawRecentCash) {
    const cid = c.clientId ? String(c.clientId).trim() : "";
    const amount = typeof c.amount === "number" && Number.isFinite(c.amount) ? c.amount : 0;
    if (!cid || amount <= 0) continue;
    liveSpentByClient.set(cid, (liveSpentByClient.get(cid) ?? 0) + amount);
  }

  const explicitlyUnsubscribed = new Set<string>();
  const webSubscribers: Array<{ email: string; locale: "es" | "en" }> = [];
  for (const sub of rawSubscribers) {
    const email = typeof sub.email === "string" ? sub.email.trim().toLowerCase() : "";
    if (!email || !BASIC_EMAIL_RE.test(email)) continue;
    if (sub.status === "unsubscribed") {
      explicitlyUnsubscribed.add(email);
    } else if (sub.status === "subscribed") {
      webSubscribers.push({
        email,
        locale: sub.locale === "en" ? "en" : "es",
      });
    }
  }

  const byEmail = new Map<string, NewsletterRecipient>();
  const atRiskMinMs = nowMs - 180 * DAY_MS;
  const atRiskMaxMs = nowMs - 60 * DAY_MS;

  for (const u of rawUsers) {
    const email = typeof u.email === "string" ? u.email.trim().toLowerCase() : "";
    if (!email || !BASIC_EMAIL_RE.test(email) || explicitlyUnsubscribed.has(email)) continue;

    const userId = u._id ? String(u._id) : "";
    const stats =
      u.stats && typeof u.stats === "object"
        ? (u.stats as {
            visitsCountYear?: number;
            totalSpentYear?: number;
            favoriteCenterIndex?: number;
          })
        : undefined;
    const docLastVisited = typeof u.lastVisited === "number" ? u.lastVisited : 0;
    const lastVisited = Math.max(docLastVisited, liveLastVisitByClient.get(userId) ?? 0);
    const visitsCountYear = Math.max(
      stats?.visitsCountYear ?? 0,
      liveVisitsByClient.get(userId) ?? 0,
    );
    const totalSpentYear = Math.max(
      stats?.totalSpentYear ?? 0,
      liveSpentByClient.get(userId) ?? 0,
    );
    const lastCenterIndex =
      typeof u.lastVisitedCenterIndex === "number" ? u.lastVisitedCenterIndex : undefined;

    if (filter.segment === "center") {
      if (filter.centerIndex === undefined) continue;
      const matchesCenter =
        lastCenterIndex === filter.centerIndex ||
        stats?.favoriteCenterIndex === filter.centerIndex;
      if (!matchesCenter) continue;
    } else if (filter.segment === "vip") {
      const isVip = visitsCountYear >= 5 || totalSpentYear >= 400;
      if (!isVip) continue;
    } else if (filter.segment === "at_risk") {
      const isAtRisk =
        visitsCountYear >= 2 && lastVisited >= atRiskMinMs && lastVisited <= atRiskMaxMs;
      if (!isAtRisk) continue;
    }

    if (!byEmail.has(email)) {
      byEmail.set(email, {
        email,
        name: typeof u.name === "string" ? u.name.trim() : "",
        locale: u.lang === "en" ? "en" : "es",
      });
    }
  }

  // Include standalone web newsletter subscribers only for the "all" segment.
  if (filter.segment === "all") {
    for (const sub of webSubscribers) {
      if (!byEmail.has(sub.email)) {
        byEmail.set(sub.email, {
          email: sub.email,
          name: "",
          locale: sub.locale,
        });
      }
    }
  }

  return Array.from(byEmail.values()).sort((a, b) => a.email.localeCompare(b.email));
}

export async function estimateNewsletterAudience(
  db: Db,
  filter: NewsletterAudienceFilter,
  options: { dailyLimit: number; brevo?: BrevoConfig; nowMs?: number },
): Promise<NewsletterAudienceEstimateOutput> {
  const recipients = await resolveNewsletterAudience(db, filter, options.nowMs);
  const dailyLimit = Math.max(1, options.dailyLimit);
  return {
    totalRecipients: recipients.length,
    dailyLimit,
    estimatedDays: recipients.length === 0 ? 0 : Math.ceil(recipients.length / dailyLimit),
    provider: options.brevo?.apiKey ? "brevo" : "smtp",
  };
}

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
  return ResultAsync.fromPromise(
    resolveNewsletterAudience(db, input.audience, nowMs),
    (error) =>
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

    const doc: NewsletterCampaignDoc = {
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
      createdAtMs: nowMs,
      lastBatchAtMs: null,
      completedAtMs: null,
      lastError: null,
    };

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
    db.collection<NewsletterCampaignDoc>(NEWSLETTER_CAMPAIGNS_COLLECTION).findOneAndUpdate(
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

export async function sendTestNewsletterEmail(
  input: SendTestNewsletterInput,
  options: {
    brevo?: BrevoConfig;
    mailer?: AuthMailer;
    newsletterTokens?: NewsletterTokenService;
    webOrigin: string;
    apiOrigin?: string;
  },
): Promise<{ sent: true; provider: "brevo" | "smtp" }> {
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

  const provider = await dispatchNewsletterEmail({
    payload,
    brevo: options.brevo,
    mailer: options.mailer,
  });

  return { sent: true, provider };
}
