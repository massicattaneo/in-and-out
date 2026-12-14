import {
  canViewProductPrice,
  PRODUCT_PRICE_VISIBILITY_CONFIG,
  productDocSchema,
  promotionDocSchema,
  publicProductSchema,
  requiresAuthForProductPrice,
  type ProductDoc,
  type ProductPriceVisibilityConfig,
  type PromotionDoc,
  type PromotionTranslations,
  type PublicProduct,
} from "@in-and-out/domain";
import type { Db } from "mongodb";

/** Fetches and validates online, available, non-deleted product documents from MongoDB. */
export async function fetchActiveProducts(db: Db): Promise<ProductDoc[]> {
  const rawProducts = await db
    .collection("products")
    .find({ online: true, available: true, deleted: { $ne: true } })
    .sort({ position: 1, title: 1 })
    .toArray();

  return rawProducts.map((raw) => productDocSchema.parse(raw));
}

/** Fetches currently active promotions that may discount products. */
export async function fetchActiveProductPromotions(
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

export interface BuildPublicProductsOptions {
  authenticated: boolean;
  visibilityConfig?: ProductPriceVisibilityConfig;
}

/** Projects product documents and active promotions into public DTOs, respecting price visibility rules. */
export function buildPublicProducts(
  products: readonly ProductDoc[],
  promotions: readonly PromotionDoc[] = [],
  options?: BuildPublicProductsOptions,
): PublicProduct[] {
  const resolvedOptions = options ?? { authenticated: false };
  const visibilityConfig = resolvedOptions.visibilityConfig ?? PRODUCT_PRICE_VISIBILITY_CONFIG;
  const bestMultiplierByProduct = new Map<
    string,
    { multiplier: number; title: string; translations?: PromotionTranslations }
  >();

  for (const promo of promotions) {
    for (const rule of promo.discounts) {
      if (!rule.id.startsWith("PRD-") || rule.quantity > 1) continue;
      if (rule.multiplier <= 0 || rule.multiplier >= 1) continue;
      const existing = bestMultiplierByProduct.get(rule.id);
      if (!existing || rule.multiplier < existing.multiplier) {
        bestMultiplierByProduct.set(rule.id, {
          multiplier: rule.multiplier,
          title: promo.title,
          translations: promo.translations,
        });
      }
    }
  }

  return products.map((product) => {
    const brand = product.brand.trim() || product.brand;
    const priceRequiresAuth = requiresAuthForProductPrice({ brand }, visibilityConfig);
    const showPrice = canViewProductPrice(
      { brand },
      resolvedOptions.authenticated,
      visibilityConfig,
    );

    const promo = bestMultiplierByProduct.get(product.id);
    const promoPrice =
      showPrice && promo ? Math.round(product.price * promo.multiplier * 100) / 100 : undefined;

    return publicProductSchema.parse({
      id: product.id,
      brand,
      category: product.category.trim(),
      position: product.position,
      title: product.title.trim(),
      quantity: product.quantity.trim(),
      ...(showPrice ? { price: product.price } : {}),
      ...(showPrice && promoPrice !== undefined ? { promoPrice } : {}),
      ...(showPrice && promo ? { promotionTitle: promo.title } : {}),
      ...(showPrice && promo?.translations ? { promotionTranslations: promo.translations } : {}),
      priceRequiresAuth,
      description: product.description,
      photo: product.photo.trim(),
      color: product.color.trim(),
      launchDate: product.launchDate,
      ...(product.translations ? { translations: product.translations } : {}),
    });
  });
}

/** Fetches active public products from MongoDB with active promotions and visibility policy applied. */
export async function listPublicProducts(
  db: Db,
  options?: BuildPublicProductsOptions & { nowMs?: number },
): Promise<PublicProduct[]> {
  const resolvedOptions = options ?? { authenticated: false };
  const [products, promotions] = await Promise.all([
    fetchActiveProducts(db),
    fetchActiveProductPromotions(db, resolvedOptions.nowMs),
  ]);

  return buildPublicProducts(products, promotions, resolvedOptions);
}

const RECENT_CASH_SAMPLE_LIMIT = 2000;
const TOP_SOLD_CACHE_TTL_MS = 10 * 60 * 1000;

interface TopSoldCacheEntry {
  expiresAt: number;
  counts: Map<string, number>;
}

const topSoldCacheByDb = new WeakMap<Db, TopSoldCacheEntry>();

/** Aggregates product sales frequencies across recent `cash` receipts using the `_id` index plus a short TTL cache. */
export async function fetchTopSoldProductIds(
  db: Db,
  limit = 25,
  options: { sampleLimit?: number; cacheTtlMs?: number; nowMs?: number } = {},
): Promise<Map<string, number>> {
  const nowMs = options.nowMs ?? Date.now();
  const cacheTtlMs = options.cacheTtlMs ?? TOP_SOLD_CACHE_TTL_MS;
  const sampleLimit = options.sampleLimit ?? RECENT_CASH_SAMPLE_LIMIT;

  if (cacheTtlMs > 0) {
    const cached = topSoldCacheByDb.get(db);
    if (cached && cached.expiresAt > nowMs) {
      return cached.counts;
    }
  }

  const rows = await db
    .collection("cash")
    .aggregate<{ _id: unknown; count: unknown }>([
      { $sort: { _id: -1 } },
      { $limit: sampleLimit },
      { $project: { _id: 0, cart: 1 } },
      { $unwind: "$cart" },
      { $group: { _id: "$cart", count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ])
    .toArray();

  const counts = new Map<string, number>();
  for (const row of rows) {
    if (typeof row._id !== "string" || typeof row.count !== "number") continue;
    const trimmed = row._id.trim();
    if (!trimmed.startsWith("PRD-")) continue;
    counts.set(trimmed, row.count);
    if (counts.size >= limit) break;
  }

  if (cacheTtlMs > 0) {
    topSoldCacheByDb.set(db, {
      expiresAt: nowMs + cacheTtlMs,
      counts,
    });
  }

  return counts;
}

/** Selects the top selling active products using `cash` sales counts with position fallback. */
export function buildBestSellingProducts(
  products: readonly ProductDoc[],
  promotions: readonly PromotionDoc[] = [],
  salesCounts: ReadonlyMap<string, number> = new Map(),
  options?: BuildPublicProductsOptions & { limit?: number },
): PublicProduct[] {
  const resolvedOptions = options ?? { authenticated: false };
  const limit = resolvedOptions.limit ?? 5;
  const publicProducts = buildPublicProducts(products, promotions, resolvedOptions);

  return [...publicProducts]
    .sort((a, b) => {
      const diff = (salesCounts.get(b.id) ?? 0) - (salesCounts.get(a.id) ?? 0);
      if (diff !== 0) return diff;
      if (a.position !== b.position) return a.position - b.position;
      return a.title.localeCompare(b.title);
    })
    .slice(0, limit);
}

/** Fetches the top selling public products ordered by historical sales popularity. */
export async function listBestSellingProducts(
  db: Db,
  options?: BuildPublicProductsOptions & { limit?: number; nowMs?: number },
): Promise<PublicProduct[]> {
  const resolvedOptions = options ?? { authenticated: false };
  const limit = resolvedOptions.limit ?? 5;
  const [products, promotions, salesCounts] = await Promise.all([
    fetchActiveProducts(db),
    fetchActiveProductPromotions(db, resolvedOptions.nowMs),
    fetchTopSoldProductIds(db, Math.max(limit * 5, 25)),
  ]);

  return buildBestSellingProducts(products, promotions, salesCounts, resolvedOptions);
}
