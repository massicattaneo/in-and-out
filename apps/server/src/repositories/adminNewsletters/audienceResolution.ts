import {
  isBasicEmail,
  isVipClient,
  type NewsletterAudienceEstimateOutput,
  type NewsletterAudienceFilter,
} from "@in-and-out/domain";
import type { Db } from "mongodb";
import { fetchClientsWithUpcomingBookings } from "../upcomingBookingClients.js";
import type { BrevoConfig, NewsletterRecipient } from "./campaignTypes.js";

const DAY_MS = 24 * 60 * 60 * 1000;

interface RawUserRecord extends Record<string, unknown> {
  _id?: unknown;
  email?: unknown;
  name?: unknown;
  lang?: unknown;
  lastVisited?: unknown;
  lastVisitedCenterIndex?: unknown;
  stats?: unknown;
}

interface RawSubscriberRecord extends Record<string, unknown> {
  email?: unknown;
  status?: unknown;
  locale?: unknown;
}

interface RawBookingRecord extends Record<string, unknown> {
  clientId?: unknown;
  start?: unknown;
}

interface RawCashRecord extends Record<string, unknown> {
  clientId?: unknown;
  amount?: unknown;
}

interface UserStats {
  visitsCountYear?: number;
  totalSpentYear?: number;
  favoriteCenterIndex?: number;
}

interface LiveClientMetrics {
  visitsByClient: Map<string, number>;
  lastVisitByClient: Map<string, number>;
  spentByClient: Map<string, number>;
}

interface UserEngagement {
  lastVisited: number;
  visitsCountYear: number;
  totalSpentYear: number;
  lastCenterIndex: number | undefined;
  favoriteCenterIndex: number | undefined;
}

interface AtRiskWindow {
  minMs: number;
  maxMs: number;
}

interface AudienceSources {
  rawUsers: RawUserRecord[];
  rawSubscribers: RawSubscriberRecord[];
  rawRecentBookings: RawBookingRecord[];
  rawRecentCash: RawCashRecord[];
  clientsWithUpcomingBookings: ReadonlySet<string>;
}

interface PartitionedSubscribers {
  explicitlyUnsubscribed: Set<string>;
  webSubscribers: Array<{ email: string; locale: "es" | "en" }>;
}

function normalizeValidEmail(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const email = raw.trim().toLowerCase();
  if (!email || !isBasicEmail(email)) return null;
  return email;
}

const USER_AUDIENCE_PROJECTION = {
  _id: 1,
  email: 1,
  name: 1,
  lang: 1,
  lastVisited: 1,
  lastVisitedCenterIndex: 1,
  stats: 1,
} as const;

async function loadAudienceSources(
  db: Db,
  filter: NewsletterAudienceFilter,
  nowMs: number,
): Promise<AudienceSources> {
  const needLiveMetrics = filter.segment === "vip" || filter.segment === "at_risk";
  const yearCutoffMs = nowMs - 365 * DAY_MS;
  const userFilter = {
    deleted: { $ne: true },
    emailBounced: { $ne: true },
    "notifications.promotions": { $ne: "none" },
  };
  const bookingsPromise = needLiveMetrics
    ? db
        .collection("bookings")
        .find(
          { start: { $gte: yearCutoffMs, $lte: nowMs }, processId: { $ne: 96 } },
          { projection: { clientId: 1, start: 1 } },
        )
        .toArray()
    : Promise.resolve([]);
  const cashPromise =
    filter.segment === "vip"
      ? db
          .collection("cash")
          .find(
            { date: { $gte: yearCutoffMs, $lte: nowMs } },
            { projection: { clientId: 1, amount: 1 } },
          )
          .toArray()
      : Promise.resolve([]);
  const upcomingPromise =
    filter.segment === "at_risk"
      ? fetchClientsWithUpcomingBookings(db, nowMs)
      : Promise.resolve(new Set<string>());

  const [rawUsers, rawSubscribers, rawRecentBookings, rawRecentCash, clientsWithUpcomingBookings] =
    await Promise.all([
      db.collection("users").find(userFilter, { projection: USER_AUDIENCE_PROJECTION }).toArray(),
      db
        .collection("newsletter_subscribers")
        .find({}, { projection: { email: 1, status: 1, locale: 1 } })
        .toArray(),
      bookingsPromise,
      cashPromise,
      upcomingPromise,
    ]);

  return {
    rawUsers,
    rawSubscribers,
    rawRecentBookings,
    rawRecentCash,
    clientsWithUpcomingBookings,
  };
}

function aggregateBookingVisits(rawRecentBookings: RawBookingRecord[]): {
  visitsByClient: Map<string, number>;
  lastVisitByClient: Map<string, number>;
} {
  const visitsByClient = new Map<string, number>();
  const lastVisitByClient = new Map<string, number>();

  for (const booking of rawRecentBookings) {
    const clientId = booking.clientId ? String(booking.clientId).trim() : "";
    const start = typeof booking.start === "number" ? booking.start : 0;
    if (!clientId || start <= 0) continue;

    visitsByClient.set(clientId, (visitsByClient.get(clientId) ?? 0) + 1);
    const prev = lastVisitByClient.get(clientId) ?? 0;
    if (start > prev) lastVisitByClient.set(clientId, start);
  }

  return { visitsByClient, lastVisitByClient };
}

function aggregateCashSpend(rawRecentCash: RawCashRecord[]): Map<string, number> {
  const spentByClient = new Map<string, number>();

  for (const cash of rawRecentCash) {
    const clientId = cash.clientId ? String(cash.clientId).trim() : "";
    const amount =
      typeof cash.amount === "number" && Number.isFinite(cash.amount) ? cash.amount : 0;
    if (!clientId || amount <= 0) continue;

    spentByClient.set(clientId, (spentByClient.get(clientId) ?? 0) + amount);
  }

  return spentByClient;
}

function partitionWebSubscribers(rawSubscribers: RawSubscriberRecord[]): PartitionedSubscribers {
  const explicitlyUnsubscribed = new Set<string>();
  const webSubscribers: Array<{ email: string; locale: "es" | "en" }> = [];

  for (const sub of rawSubscribers) {
    const email = normalizeValidEmail(sub.email);
    if (!email) continue;

    if (sub.status === "unsubscribed") {
      explicitlyUnsubscribed.add(email);
    } else if (sub.status === "subscribed") {
      webSubscribers.push({
        email,
        locale: sub.locale === "en" ? "en" : "es",
      });
    }
  }

  return { explicitlyUnsubscribed, webSubscribers };
}

function readUserStats(rawStats: unknown): UserStats | undefined {
  return rawStats && typeof rawStats === "object" ? (rawStats as UserStats) : undefined;
}

function extractUserEngagement(
  user: RawUserRecord,
  liveMetrics: LiveClientMetrics,
): UserEngagement {
  const userId = user._id ? String(user._id) : "";
  const stats = readUserStats(user.stats);
  const docLastVisited = typeof user.lastVisited === "number" ? user.lastVisited : 0;

  return {
    lastVisited: Math.max(docLastVisited, liveMetrics.lastVisitByClient.get(userId) ?? 0),
    visitsCountYear: Math.max(
      stats?.visitsCountYear ?? 0,
      liveMetrics.visitsByClient.get(userId) ?? 0,
    ),
    totalSpentYear: Math.max(
      stats?.totalSpentYear ?? 0,
      liveMetrics.spentByClient.get(userId) ?? 0,
    ),
    lastCenterIndex:
      typeof user.lastVisitedCenterIndex === "number" ? user.lastVisitedCenterIndex : undefined,
    favoriteCenterIndex: stats?.favoriteCenterIndex,
  };
}

function matchesAudienceSegment(
  engagement: UserEngagement,
  filter: NewsletterAudienceFilter,
  atRiskWindow: AtRiskWindow,
): boolean {
  switch (filter.segment) {
    case "all":
      return true;
    case "center":
      return (
        filter.centerIndex !== undefined &&
        (engagement.lastCenterIndex === filter.centerIndex ||
          engagement.favoriteCenterIndex === filter.centerIndex)
      );
    case "vip":
      return isVipClient(engagement.visitsCountYear, engagement.totalSpentYear);
    case "at_risk":
      return (
        engagement.visitsCountYear >= 2 &&
        engagement.lastVisited >= atRiskWindow.minMs &&
        engagement.lastVisited <= atRiskWindow.maxMs
      );
  }
}

function toUserRecipient(email: string, user: RawUserRecord): NewsletterRecipient {
  return {
    email,
    name: typeof user.name === "string" ? user.name.trim() : "",
    locale: user.lang === "en" ? "en" : "es",
  };
}

function collectMatchingUserRecipients(params: {
  rawUsers: RawUserRecord[];
  explicitlyUnsubscribed: Set<string>;
  liveMetrics: LiveClientMetrics;
  filter: NewsletterAudienceFilter;
  atRiskWindow: AtRiskWindow;
  clientsWithUpcomingBookings: ReadonlySet<string>;
}): Map<string, NewsletterRecipient> {
  const byEmail = new Map<string, NewsletterRecipient>();

  for (const user of params.rawUsers) {
    const email = normalizeValidEmail(user.email);
    if (!email || params.explicitlyUnsubscribed.has(email)) continue;

    const userId = user._id ? String(user._id).trim() : "";
    if (
      params.filter.segment === "at_risk" &&
      userId &&
      params.clientsWithUpcomingBookings.has(userId)
    ) {
      continue;
    }

    const engagement = extractUserEngagement(user, params.liveMetrics);
    if (!matchesAudienceSegment(engagement, params.filter, params.atRiskWindow)) continue;

    if (!byEmail.has(email)) {
      byEmail.set(email, toUserRecipient(email, user));
    }
  }

  return byEmail;
}

function mergeStandaloneWebSubscribers(
  byEmail: Map<string, NewsletterRecipient>,
  webSubscribers: Array<{ email: string; locale: "es" | "en" }>,
): void {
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

/** Resolves deduplicated subscribed recipients matching the requested audience segment. */
export async function resolveNewsletterAudience(
  db: Db,
  filter: NewsletterAudienceFilter,
  nowMs = Date.now(),
): Promise<NewsletterRecipient[]> {
  const sources = await loadAudienceSources(db, filter, nowMs);
  const { visitsByClient, lastVisitByClient } = aggregateBookingVisits(sources.rawRecentBookings);
  const spentByClient = aggregateCashSpend(sources.rawRecentCash);
  const { explicitlyUnsubscribed, webSubscribers } = partitionWebSubscribers(
    sources.rawSubscribers,
  );

  const byEmail = collectMatchingUserRecipients({
    rawUsers: sources.rawUsers,
    explicitlyUnsubscribed,
    liveMetrics: { visitsByClient, lastVisitByClient, spentByClient },
    filter,
    atRiskWindow: {
      minMs: nowMs - 180 * DAY_MS,
      maxMs: nowMs - 60 * DAY_MS,
    },
    clientsWithUpcomingBookings: sources.clientsWithUpcomingBookings,
  });

  // Include standalone web newsletter subscribers only for the "all" segment.
  if (filter.segment === "all") {
    mergeStandaloneWebSubscribers(byEmail, webSubscribers);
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
