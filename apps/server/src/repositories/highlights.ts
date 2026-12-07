import {
  bonusCardDocSchema,
  canViewProductPrice,
  getNewsItemSlug,
  homeHighlightsSchema,
  newsDetailSchema,
  newsDocSchema,
  newsPageSchema,
  PRODUCT_PRICE_VISIBILITY_CONFIG,
  productDocSchema,
  promotionDocSchema,
  publicNewsSchema,
  publicPromotionSchema,
  slugifyCatalogText,
  treatmentDocSchema,
  type BonusCardDoc,
  type HomeHighlights,
  type NewsDetail,
  type NewsDoc,
  type NewsPage,
  type ProductDoc,
  type PromotionDoc,
  type PublicNews,
  type PublicPromotion,
  type TreatmentDoc,
} from "@in-and-out/domain";
import type { Db } from "mongodb";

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
}

function findSingleDiscountTarget(promo: PromotionDoc) {
  const validRules = promo.discounts.filter((rule) => rule.multiplier > 0 && rule.multiplier < 1);
  if (validRules.length === 0) {
    return { discountPercent: undefined, singleRule: undefined };
  }

  const percents = new Set(validRules.map((rule) => Math.round((1 - rule.multiplier) * 100)));
  const discountPercent = percents.size === 1 ? [...percents][0] : undefined;
  const singleRule =
    validRules.length === 1 && validRules[0]?.quantity === 1 ? validRules[0] : undefined;

  return {
    discountPercent: discountPercent && discountPercent > 0 ? discountPercent : undefined,
    singleRule,
  };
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

/** Projects active promotions and latest news into public DTOs (active promotions only when present, or 3 news if no promos). */
export function buildHomeHighlights(
  promotions: readonly PromotionDoc[],
  news: readonly NewsDoc[],
  context: HomeHighlightsBuildContext = {},
): HomeHighlights {
  const authenticated = context.authenticated ?? false;
  const treatmentsById = new Map<string, TreatmentDoc>(
    (context.treatments ?? []).map((t) => [t.id, t]),
  );
  const bonusesById = new Map<string, BonusCardDoc>((context.bonuses ?? []).map((b) => [b.id, b]));
  const productsById = new Map<string, ProductDoc>((context.products ?? []).map((p) => [p.id, p]));

  const visiblePromos = promotions.slice(0, 3);
  const neededNewsCount = visiblePromos.length === 0 ? 3 : 0;

  const publicPromotions: PublicPromotion[] = visiblePromos.map((promo) => {
    const { discountPercent, singleRule } = findSingleDiscountTarget(promo);
    let price: number | undefined;
    let originalPrice: number | undefined;
    let targetKind: "treatment" | "product" | "bonus" | undefined;
    let targetId: string | undefined;
    let photo = promo.photo.trim();

    if (singleRule) {
      if (singleRule.id.startsWith("TRT-")) {
        const tr = treatmentsById.get(singleRule.id);
        if (tr) {
          targetKind = "treatment";
          targetId = tr.id;
          originalPrice = tr.price;
          price = Math.round(tr.price * singleRule.multiplier * 100) / 100;
          if (!photo && tr.photo.trim()) {
            photo = tr.photo.trim();
          }
        }
      } else if (singleRule.id.startsWith("TAR-")) {
        const bonus = bonusesById.get(singleRule.id);
        if (bonus) {
          targetKind = "bonus";
          targetId = bonus.id;
          originalPrice = bonus.price;
          price = Math.round(bonus.price * singleRule.multiplier * 100) / 100;
        }
      } else if (singleRule.id.startsWith("PRD-")) {
        const product = productsById.get(singleRule.id);
        if (product) {
          targetKind = "product";
          targetId = product.id;
          if (
            canViewProductPrice(
              { brand: product.brand.trim() || product.brand },
              authenticated,
              PRODUCT_PRICE_VISIBILITY_CONFIG,
            )
          ) {
            originalPrice = product.price;
            price = Math.round(product.price * singleRule.multiplier * 100) / 100;
          }
          if (!photo && product.photo.trim()) {
            photo = product.photo.trim();
          }
        }
      }
    }

    return publicPromotionSchema.parse({
      id: promo.id,
      title: promo.title.trim(),
      description: promo.description,
      photo,
      from: promo.from,
      to: promo.to,
      ...(promo.translations ? { translations: promo.translations } : {}),
      ...(discountPercent !== undefined ? { discountPercent } : {}),
      ...(price !== undefined && originalPrice !== undefined && price < originalPrice
        ? { price, originalPrice }
        : {}),
      ...(targetKind ? { targetKind } : {}),
      ...(targetId ? { targetId } : {}),
    });
  });

  const publicNews: PublicNews[] = news.slice(0, neededNewsCount).map(toPublicNews);

  return homeHighlightsSchema.parse({
    promotions: publicPromotions,
    news: publicNews,
  });
}

async function fetchReferencedTargets(db: Db, promotions: readonly PromotionDoc[]) {
  const treatmentIds = new Set<string>();
  const bonusIds = new Set<string>();
  const productIds = new Set<string>();

  for (const promo of promotions) {
    const { singleRule } = findSingleDiscountTarget(promo);
    if (!singleRule) continue;
    if (singleRule.id.startsWith("TRT-")) treatmentIds.add(singleRule.id);
    else if (singleRule.id.startsWith("TAR-")) bonusIds.add(singleRule.id);
    else if (singleRule.id.startsWith("PRD-")) productIds.add(singleRule.id);
  }

  const [rawTreatments, rawBonuses, rawProducts] = await Promise.all([
    treatmentIds.size > 0
      ? db
          .collection("treatments")
          .find({ id: { $in: [...treatmentIds] }, deleted: { $ne: true } })
          .toArray()
      : Promise.resolve([]),
    bonusIds.size > 0
      ? db
          .collection("bonusCards")
          .find({ id: { $in: [...bonusIds] }, deleted: { $ne: true } })
          .toArray()
      : Promise.resolve([]),
    productIds.size > 0
      ? db
          .collection("products")
          .find({ id: { $in: [...productIds] }, deleted: { $ne: true } })
          .toArray()
      : Promise.resolve([]),
  ]);

  const treatments: TreatmentDoc[] = [];
  for (const raw of rawTreatments) {
    const parsed = treatmentDocSchema.safeParse(raw);
    if (parsed.success) treatments.push(parsed.data);
  }
  const bonuses: BonusCardDoc[] = [];
  for (const raw of rawBonuses) {
    const parsed = bonusCardDocSchema.safeParse(raw);
    if (parsed.success) bonuses.push(parsed.data);
  }
  const products: ProductDoc[] = [];
  for (const raw of rawProducts) {
    const parsed = productDocSchema.safeParse(raw);
    if (parsed.success) products.push(parsed.data);
  }

  return { treatments, bonuses, products };
}

/** Fetches active monthly promotions and latest news for the home page selection section. */
export async function listHomeHighlights(
  db: Db,
  options: { nowMs?: number; authenticated?: boolean } = {},
): Promise<HomeHighlights> {
  const nowMs = options.nowMs ?? Date.now();
  const activePromotions = await fetchActivePromotions(db, nowMs);
  const visiblePromos = activePromotions.slice(0, 3);
  const neededNewsCount = visiblePromos.length === 0 ? 3 : 0;

  const [latestNews, targets] = await Promise.all([
    neededNewsCount > 0 ? fetchLatestNews(db, neededNewsCount) : Promise.resolve([]),
    visiblePromos.length > 0
      ? fetchReferencedTargets(db, visiblePromos)
      : Promise.resolve({ treatments: [], bonuses: [], products: [] }),
  ]);

  return buildHomeHighlights(visiblePromos, latestNews, {
    ...targets,
    authenticated: options.authenticated,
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
