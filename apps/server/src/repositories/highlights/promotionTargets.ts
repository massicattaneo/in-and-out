import {
  bonusCardDocSchema,
  canViewProductPrice,
  PRODUCT_PRICE_VISIBILITY_CONFIG,
  productDocSchema,
  publicPromotionSchema,
  treatmentDocSchema,
  type BonusCardDoc,
  type ProductDoc,
  type PromotionDoc,
  type PublicPromotion,
  type TreatmentDoc,
} from "@in-and-out/domain";
import type { Db } from "mongodb";

interface SafeParseSchema<T> {
  safeParse(raw: unknown): { success: true; data: T } | { success: false };
}

export interface PromotionTargetIndex {
  treatmentsById: Map<string, TreatmentDoc>;
  bonusesById: Map<string, BonusCardDoc>;
  productsById: Map<string, ProductDoc>;
  authenticated: boolean;
}

interface ResolvedPromotionTarget {
  targetKind?: "treatment" | "product" | "bonus";
  targetId?: string;
  price?: number;
  originalPrice?: number;
  photo: string;
}

type PromotionDiscountRule = PromotionDoc["discounts"][number];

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

function computeDiscountedPrice(originalPrice: number, multiplier: number): number {
  return Math.round(originalPrice * multiplier * 100) / 100;
}

function resolveTreatmentTarget(
  rule: PromotionDiscountRule,
  fallbackPhoto: string,
  index: PromotionTargetIndex,
): ResolvedPromotionTarget {
  const treatment = index.treatmentsById.get(rule.id);
  if (!treatment) return { photo: fallbackPhoto };

  return {
    targetKind: "treatment",
    targetId: treatment.id,
    originalPrice: treatment.price,
    price: computeDiscountedPrice(treatment.price, rule.multiplier),
    photo: fallbackPhoto || treatment.photo.trim(),
  };
}

function resolveBonusTarget(
  rule: PromotionDiscountRule,
  fallbackPhoto: string,
  index: PromotionTargetIndex,
): ResolvedPromotionTarget {
  const bonus = index.bonusesById.get(rule.id);
  if (!bonus) return { photo: fallbackPhoto };

  return {
    targetKind: "bonus",
    targetId: bonus.id,
    originalPrice: bonus.price,
    price: computeDiscountedPrice(bonus.price, rule.multiplier),
    photo: fallbackPhoto,
  };
}

function resolveProductTarget(
  rule: PromotionDiscountRule,
  fallbackPhoto: string,
  index: PromotionTargetIndex,
): ResolvedPromotionTarget {
  const product = index.productsById.get(rule.id);
  if (!product) return { photo: fallbackPhoto };

  const canShowPrice = canViewProductPrice(
    { brand: product.brand.trim() || product.brand },
    index.authenticated,
    PRODUCT_PRICE_VISIBILITY_CONFIG,
  );

  return {
    targetKind: "product",
    targetId: product.id,
    ...(canShowPrice
      ? {
          originalPrice: product.price,
          price: computeDiscountedPrice(product.price, rule.multiplier),
        }
      : {}),
    photo: fallbackPhoto || product.photo.trim(),
  };
}

function resolvePromotionTarget(
  rule: PromotionDiscountRule | undefined,
  fallbackPhoto: string,
  index: PromotionTargetIndex,
): ResolvedPromotionTarget {
  if (!rule) return { photo: fallbackPhoto };
  if (rule.id.startsWith("TRT-")) return resolveTreatmentTarget(rule, fallbackPhoto, index);
  if (rule.id.startsWith("TAR-")) return resolveBonusTarget(rule, fallbackPhoto, index);
  if (rule.id.startsWith("PRD-")) return resolveProductTarget(rule, fallbackPhoto, index);
  return { photo: fallbackPhoto };
}

/** Projects a single active promotion and its resolved catalog target into a public DTO. */
export function toPublicPromotion(
  promo: PromotionDoc,
  index: PromotionTargetIndex,
): PublicPromotion {
  const { discountPercent, singleRule } = findSingleDiscountTarget(promo);
  const resolved = resolvePromotionTarget(singleRule, promo.photo.trim(), index);
  const hasDiscountedPrice =
    resolved.price !== undefined &&
    resolved.originalPrice !== undefined &&
    resolved.price < resolved.originalPrice;

  return publicPromotionSchema.parse({
    id: promo.id,
    title: promo.title.trim(),
    description: promo.description,
    photo: resolved.photo,
    from: promo.from,
    to: promo.to,
    ...(promo.translations ? { translations: promo.translations } : {}),
    ...(discountPercent !== undefined ? { discountPercent } : {}),
    ...(hasDiscountedPrice ? { price: resolved.price, originalPrice: resolved.originalPrice } : {}),
    ...(resolved.targetKind ? { targetKind: resolved.targetKind } : {}),
    ...(resolved.targetId ? { targetId: resolved.targetId } : {}),
  });
}

function collectPromotionTargetIds(promotions: readonly PromotionDoc[]) {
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

  return {
    treatmentIds: [...treatmentIds],
    bonusIds: [...bonusIds],
    productIds: [...productIds],
  };
}

async function fetchActiveDocsByIds<T>(
  db: Db,
  collectionName: string,
  ids: readonly string[],
  schema: SafeParseSchema<T>,
): Promise<T[]> {
  if (ids.length === 0) return [];
  const rawDocs = await db
    .collection(collectionName)
    .find({ id: { $in: [...ids] }, deleted: { $ne: true } })
    .toArray();

  const parsedDocs: T[] = [];
  for (const raw of rawDocs) {
    const parsed = schema.safeParse(raw);
    if (parsed.success) parsedDocs.push(parsed.data);
  }
  return parsedDocs;
}

/** Fetches treatments, bonus cards, and products referenced by single-rule promotions. */
export async function fetchReferencedPromotionTargets(db: Db, promotions: readonly PromotionDoc[]) {
  const { treatmentIds, bonusIds, productIds } = collectPromotionTargetIds(promotions);

  const [treatments, bonuses, products] = await Promise.all([
    fetchActiveDocsByIds(db, "treatments", treatmentIds, treatmentDocSchema),
    fetchActiveDocsByIds(db, "bonusCards", bonusIds, bonusCardDocSchema),
    fetchActiveDocsByIds(db, "products", productIds, productDocSchema),
  ]);

  return { treatments, bonuses, products };
}
