import {
  promotionDocSchema,
  publicTreatmentSchema,
  treatmentDocSchema,
  type PromotionDoc,
  type PromotionTranslations,
  type PublicTreatment,
  type TreatmentDoc,
} from "@in-and-out/domain";
import type { Db } from "mongodb";

/** Fetches and validates active, non-deleted treatment documents from MongoDB. */
export async function fetchActiveTreatments(db: Db): Promise<TreatmentDoc[]> {
  const rawTreatments = await db
    .collection("treatments")
    .find({ active: true, deleted: { $ne: true } })
    .sort({ position: 1, title: 1 })
    .toArray();

  return rawTreatments.map((raw) => treatmentDocSchema.parse(raw));
}

/** Fetches currently active promotions that may discount treatments. */
export async function fetchActiveTreatmentPromotions(
  db: Db,
  nowMs = Date.now(),
): Promise<PromotionDoc[]> {
  const rawPromotions = await db
    .collection("promotions")
    .find({ deleted: { $ne: true }, from: { $lte: nowMs }, to: { $gte: nowMs } })
    .toArray();

  const promotions: PromotionDoc[] = [];
  for (const raw of rawPromotions) {
    const parsed = promotionDocSchema.safeParse(raw);
    if (parsed.success) {
      promotions.push(parsed.data);
    }
  }
  return promotions;
}

/** Projects treatment documents and active promotions into public DTOs. */
export function buildPublicTreatments(
  treatments: readonly TreatmentDoc[],
  promotions: readonly PromotionDoc[] = [],
): PublicTreatment[] {
  const bestMultiplierByTreatment = new Map<
    string,
    { multiplier: number; title: string; translations?: PromotionTranslations }
  >();

  for (const promo of promotions) {
    for (const rule of promo.discounts) {
      if (!rule.id.startsWith("TRT-") || rule.quantity > 1) continue;
      if (rule.multiplier <= 0 || rule.multiplier >= 1) continue;
      const existing = bestMultiplierByTreatment.get(rule.id);
      if (!existing || rule.multiplier < existing.multiplier) {
        bestMultiplierByTreatment.set(rule.id, {
          multiplier: rule.multiplier,
          title: promo.title,
          translations: promo.translations,
        });
      }
    }
  }

  return treatments.map((treatment) => {
    const promo = bestMultiplierByTreatment.get(treatment.id);
    const promoPrice = promo
      ? Math.round(treatment.price * promo.multiplier * 100) / 100
      : undefined;

    return publicTreatmentSchema.parse({
      ...treatment,
      promoPrice,
      promotionTitle: promo?.title,
      ...(promo?.translations ? { promotionTranslations: promo.translations } : {}),
    });
  });
}

/** Fetches active public treatments from MongoDB with any currently active promotion pricing. */
export async function listPublicTreatments(db: Db, nowMs = Date.now()): Promise<PublicTreatment[]> {
  const [treatments, promotions] = await Promise.all([
    fetchActiveTreatments(db),
    fetchActiveTreatmentPromotions(db, nowMs),
  ]);

  return buildPublicTreatments(treatments, promotions);
}

const RECENT_BOOKINGS_SAMPLE_LIMIT = 1000;
const TOP_REQUESTED_CACHE_TTL_MS = 10 * 60 * 1000;

interface TopRequestedCacheEntry {
  expiresAt: number;
  counts: Map<string, number>;
}

const topRequestedCacheByDb = new WeakMap<Db, TopRequestedCacheEntry>();

function readCachedTopRequestedCounts(
  db: Db,
  nowMs: number,
  cacheTtlMs: number,
): Map<string, number> | undefined {
  if (cacheTtlMs <= 0) return undefined;
  const cached = topRequestedCacheByDb.get(db);
  return cached && cached.expiresAt > nowMs ? cached.counts : undefined;
}

function parseTopRequestedBookingCounts(
  rows: readonly { _id: unknown; count: unknown }[],
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const row of rows) {
    if (typeof row._id !== "string" || typeof row.count !== "number") continue;
    const treatmentId = row._id.trim();
    if (treatmentId) {
      counts.set(treatmentId, row.count);
    }
  }
  return counts;
}

/** Aggregates booking frequencies across the most recent bookings using the `_id` index plus a short TTL cache. */
export async function fetchTopRequestedTreatmentIds(
  db: Db,
  limit = 25,
  options: { sampleLimit?: number; cacheTtlMs?: number; nowMs?: number } = {},
): Promise<Map<string, number>> {
  const nowMs = options.nowMs ?? Date.now();
  const cacheTtlMs = options.cacheTtlMs ?? TOP_REQUESTED_CACHE_TTL_MS;
  const sampleLimit = options.sampleLimit ?? RECENT_BOOKINGS_SAMPLE_LIMIT;

  const cached = readCachedTopRequestedCounts(db, nowMs, cacheTtlMs);
  if (cached) {
    return cached;
  }

  const rows = await db
    .collection("bookings")
    .aggregate<{ _id: unknown; count: unknown }>([
      { $sort: { _id: -1 } },
      { $limit: sampleLimit },
      { $project: { _id: 0, treatments: 1 } },
      { $unwind: "$treatments" },
      { $group: { _id: "$treatments", count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: limit },
    ])
    .toArray();

  const counts = parseTopRequestedBookingCounts(rows);

  if (cacheTtlMs > 0) {
    topRequestedCacheByDb.set(db, {
      expiresAt: nowMs + cacheTtlMs,
      counts,
    });
  }

  return counts;
}

/** Selects the top requested active treatments using booking counts with position fallback. */
export function buildMostRequestedTreatments(
  treatments: readonly TreatmentDoc[],
  promotions: readonly PromotionDoc[] = [],
  bookingCounts: ReadonlyMap<string, number> = new Map(),
  limit = 5,
): PublicTreatment[] {
  const publicTreatments = buildPublicTreatments(treatments, promotions);
  const mongoIdByPublicId = new Map<string, string>();
  for (const treatment of treatments) {
    mongoIdByPublicId.set(treatment.id, String(treatment._id));
  }

  const getCount = (treatmentId: string) => {
    const direct = bookingCounts.get(treatmentId);
    if (direct !== undefined) return direct;
    const mongoId = mongoIdByPublicId.get(treatmentId);
    return mongoId ? (bookingCounts.get(mongoId) ?? 0) : 0;
  };

  return [...publicTreatments]
    .sort((a, b) => {
      const diff = getCount(b.id) - getCount(a.id);
      if (diff !== 0) return diff;
      if (a.position !== b.position) return a.position - b.position;
      return a.title.localeCompare(b.title);
    })
    .slice(0, limit);
}

/** Fetches the top requested public treatments ordered by booking popularity. */
export async function listMostRequestedTreatments(
  db: Db,
  limit = 5,
  nowMs = Date.now(),
): Promise<PublicTreatment[]> {
  const [treatments, promotions, bookingCounts] = await Promise.all([
    fetchActiveTreatments(db),
    fetchActiveTreatmentPromotions(db, nowMs),
    fetchTopRequestedTreatmentIds(db, Math.max(limit * 5, 25)),
  ]);

  return buildMostRequestedTreatments(treatments, promotions, bookingCounts, limit);
}
