import {
  getNewsItemSlug,
  homeHighlightsSchema,
  newsDetailSchema,
  newsDocSchema,
  newsPageSchema,
  promotionDocSchema,
  publicNewsSchema,
  slugifyCatalogText,
  type BonusCardDoc,
  type HomeHighlights,
  type NewsDetail,
  type NewsDoc,
  type NewsPage,
  type ProductDoc,
  type PromotionDoc,
  type PublicNews,
  type TreatmentDoc,
} from "@in-and-out/domain";
import type { Db } from "mongodb";
import {
  fetchReferencedPromotionTargets,
  toPublicPromotion,
  type PromotionTargetIndex,
} from "./highlights/promotionTargets.js";

/** Fetches currently active, non-deleted promotions ordered newest-first. */
export async function fetchActivePromotions(db: Db, nowMs = Date.now()): Promise<PromotionDoc[]> {
  const rawPromotions = await db
    .collection("promotions")
    .find({ deleted: { $ne: true }, from: { $lte: nowMs }, to: { $gte: nowMs } })
    .sort({ created: -1, from: -1 })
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

/** Fetches the latest non-deleted news items (`novedades`) ordered by publish date descending. */
export async function fetchLatestNews(db: Db, limit = 3): Promise<NewsDoc[]> {
  if (limit <= 0) return [];
  const rawNews = await db
    .collection("news")
    .find({ deleted: { $ne: true } })
    .sort({ date: -1, _id: -1 })
    .limit(Math.max(limit * 2, 6))
    .toArray();

  const items: NewsDoc[] = [];
  for (const raw of rawNews) {
    const parsed = newsDocSchema.safeParse(raw);
    if (parsed.success) {
      items.push(parsed.data);
      if (items.length >= limit) break;
    }
  }
  return items;
}

export interface HomeHighlightsBuildContext {
  treatments?: readonly TreatmentDoc[];
  bonuses?: readonly BonusCardDoc[];
  products?: readonly ProductDoc[];
  authenticated?: boolean;
  nowMs?: number;
}

function isNewsWithinPastMonth(dateMs: number, nowMs: number): boolean {
  const cutoff = new Date(nowMs);
  cutoff.setUTCMonth(cutoff.getUTCMonth() - 1);
  return dateMs >= cutoff.getTime();
}

function toPublicNews(item: NewsDoc): PublicNews {
  return publicNewsSchema.parse({
    id: item.id,
    title: item.title.trim(),
    description: item.description,
    photo: item.photo.trim(),
    date: item.date,
    ...(item.translations ? { translations: item.translations } : {}),
  });
}

/** Projects active promotions and recent/latest news into public DTOs (active promos + latest news from the past month when present, or 3 news if no promos). */
export function buildHomeHighlights(
  promotions: readonly PromotionDoc[],
  news: readonly NewsDoc[],
  context: HomeHighlightsBuildContext = {},
): HomeHighlights {
  const nowMs = context.nowMs ?? Date.now();
  const index: PromotionTargetIndex = {
    authenticated: context.authenticated ?? false,
    treatmentsById: new Map((context.treatments ?? []).map((t) => [t.id, t])),
    bonusesById: new Map((context.bonuses ?? []).map((b) => [b.id, b])),
    productsById: new Map((context.products ?? []).map((p) => [p.id, p])),
  };

  const visiblePromos = promotions.slice(0, 3);
  const selectedNews =
    visiblePromos.length === 0
      ? news.slice(0, 3)
      : visiblePromos.length < 3
        ? news.filter((item) => isNewsWithinPastMonth(item.date, nowMs)).slice(0, 1)
        : [];

  return homeHighlightsSchema.parse({
    promotions: visiblePromos.map((promo) => toPublicPromotion(promo, index)),
    news: selectedNews.map(toPublicNews),
  });
}

/** Fetches active monthly promotions and latest news for the home page selection section. */
export async function listHomeHighlights(
  db: Db,
  options: { nowMs?: number; authenticated?: boolean } = {},
): Promise<HomeHighlights> {
  const nowMs = options.nowMs ?? Date.now();
  const activePromotions = await fetchActivePromotions(db, nowMs);
  const visiblePromos = activePromotions.slice(0, 3);
  const neededNewsCount = visiblePromos.length === 0 ? 3 : visiblePromos.length < 3 ? 1 : 0;

  const [latestNews, targets] = await Promise.all([
    neededNewsCount > 0 ? fetchLatestNews(db, neededNewsCount) : Promise.resolve([]),
    visiblePromos.length > 0
      ? fetchReferencedPromotionTargets(db, visiblePromos)
      : Promise.resolve({ treatments: [], bonuses: [], products: [] }),
  ]);

  return buildHomeHighlights(visiblePromos, latestNews, {
    ...targets,
    authenticated: options.authenticated,
    nowMs,
  });
}

/** Fetches a paginated slice of non-deleted news ordered newest-first for infinite scroll listing. */
export async function listNewsPage(
  db: Db,
  options: { offset?: number; limit?: number } = {},
): Promise<NewsPage> {
  const offset = Math.max(0, Math.trunc(options.offset ?? 0));
  const limit = Math.min(30, Math.max(1, Math.trunc(options.limit ?? 12)));
  const filter = { deleted: { $ne: true } };

  const [total, rawNews] = await Promise.all([
    db.collection("news").countDocuments(filter),
    db
      .collection("news")
      .find(filter)
      .sort({ date: -1, _id: -1 })
      .skip(offset)
      .limit(limit)
      .toArray(),
  ]);

  const items: PublicNews[] = [];
  for (const raw of rawNews) {
    const parsed = newsDocSchema.safeParse(raw);
    if (parsed.success) {
      items.push(toPublicNews(parsed.data));
    }
  }

  const nextOffset =
    rawNews.length > 0 && offset + rawNews.length < total ? offset + rawNews.length : null;

  return newsPageSchema.parse({
    items,
    total,
    nextOffset,
  });
}

/** Resolves a single non-deleted news article by SEO slug (or code ID) along with 3 related items. */
export async function findNewsBySlug(db: Db, slug: string): Promise<NewsDetail | null> {
  const normalized = slug.trim().toLowerCase();
  if (!normalized) return null;

  const rawNews = await db
    .collection("news")
    .find({ deleted: { $ne: true } })
    .sort({ date: -1, _id: -1 })
    .toArray();

  const items: PublicNews[] = [];
  for (const raw of rawNews) {
    const parsed = newsDocSchema.safeParse(raw);
    if (parsed.success) {
      items.push(toPublicNews(parsed.data));
    }
  }

  const matched = items.find((item) => {
    const esSlug = getNewsItemSlug(item, items, "es");
    const enSlug = getNewsItemSlug(item, items, "en");
    const esTitleSlug = slugifyCatalogText(item.title);
    const enTitleSlug = item.translations?.en.title
      ? slugifyCatalogText(item.translations.en.title)
      : "";
    const idSlug = slugifyCatalogText(item.id);
    return (
      esSlug === normalized ||
      enSlug === normalized ||
      esTitleSlug === normalized ||
      (enTitleSlug && enTitleSlug === normalized) ||
      `${esTitleSlug}-${idSlug}` === normalized ||
      (enTitleSlug && `${enTitleSlug}-${idSlug}` === normalized) ||
      idSlug === normalized
    );
  });

  if (!matched) return null;

  const esSlug = getNewsItemSlug(matched, items, "es");
  const enSlug = getNewsItemSlug(matched, items, "en");

  return newsDetailSchema.parse({
    item: matched,
    related: items.filter((other) => other.id !== matched.id).slice(0, 3),
    slug: esSlug,
    slugs: {
      es: esSlug,
      en: enSlug,
    },
  });
}
