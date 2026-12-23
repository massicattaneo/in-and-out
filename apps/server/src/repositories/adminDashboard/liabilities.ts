import {
  bonusDocSchema,
  DESKTOP_BUY_EXPIRATION_MS,
  orderDocSchema,
  type AdminDashboardLiabilities,
  type BonusDoc,
  type OrderDoc,
} from "@in-and-out/domain";
import { round2 } from "./periodBounds.js";

type GiftEntry = OrderDoc["gifts"][number];

interface LiabilityBucketSummary {
  validCount: number;
  validEur: number;
  expiredCount: number;
  expiredEur: number;
}

function sumUnusedCartCatalogEur(
  unusedCartItems: GiftEntry["cart"],
  priceById: ReadonlyMap<string, number>,
): { catalogSum: number; missingCount: number } {
  let catalogSum = 0;
  let missingCount = 0;
  for (const item of unusedCartItems) {
    const price = priceById.get(item.id);
    if (price !== undefined && price > 0) {
      catalogSum += price;
    } else {
      missingCount += 1;
    }
  }
  return { catalogSum, missingCount };
}

function isGiftCompletelyUnused(gift: GiftEntry, unusedCartCount: number): boolean {
  const allCartUnused = unusedCartCount === gift.cart.length;
  const creditIntact = gift.credit.amount <= 0 || !gift.credit.used;
  return allCartUnused && creditIntact;
}

function estimatePartialGiftRemainingEur(params: {
  gift: GiftEntry;
  unusedCredit: number;
  unusedCartItems: GiftEntry["cart"];
  priceById: ReadonlyMap<string, number>;
}): number {
  const { gift, unusedCredit, unusedCartItems, priceById } = params;
  const { catalogSum, missingCount } = sumUnusedCartCatalogEur(unusedCartItems, priceById);

  let estimated = unusedCredit + catalogSum;
  if (missingCount > 0 && gift.cart.length > 0) {
    const fallbackPerItem = Math.max(0, gift.amount - gift.credit.amount) / gift.cart.length;
    estimated += fallbackPerItem * missingCount;
  }

  const capped = gift.amount > 0 ? Math.min(gift.amount, estimated) : estimated;
  return Math.max(0, round2(capped));
}

function computeGiftRemainingEur(
  gift: GiftEntry,
  priceById: ReadonlyMap<string, number>,
): { hasUnused: boolean; remainingEur: number } {
  const unusedCredit = !gift.credit.used && gift.credit.amount > 0 ? gift.credit.amount : 0;
  const unusedCartItems = gift.cart.filter((item) => !item.used);
  if (unusedCredit <= 0 && unusedCartItems.length === 0) {
    return { hasUnused: false, remainingEur: 0 };
  }

  // If nothing has been used yet, the remaining liability is the exact gift amount
  if (isGiftCompletelyUnused(gift, unusedCartItems.length)) {
    return { hasUnused: true, remainingEur: Math.max(0, round2(gift.amount)) };
  }

  return {
    hasUnused: true,
    remainingEur: estimatePartialGiftRemainingEur({
      gift,
      unusedCredit,
      unusedCartItems,
      priceById,
    }),
  };
}

function resolveBonusTreatmentUnitPrice(
  bonus: BonusDoc,
  priceById: ReadonlyMap<string, number>,
): number {
  if (typeof bonus.price === "number" && bonus.price > 0) {
    return bonus.price / bonus.treatments.length;
  }
  if (typeof bonus.payed === "number" && bonus.payed > 0) {
    return bonus.payed / bonus.treatments.length;
  }

  // Fallback: average catalog price of treatments in the bonus
  const catalogPrices = bonus.treatments
    .map((code) => priceById.get(code) ?? 0)
    .filter((p) => p > 0);
  if (catalogPrices.length === 0) return 0;

  return catalogPrices.reduce((acc, p) => acc + p, 0) / catalogPrices.length;
}

function computeBonusRemainingEur(bonus: BonusDoc, priceById: ReadonlyMap<string, number>): number {
  if (bonus.finished) return 0;

  let remaining = Math.max(0, bonus.credit);
  if (bonus.treatments.length === 0) {
    return Math.max(0, round2(remaining));
  }

  const usedTreatmentsCount = bonus.transactions.filter(
    (tx) => "treatmentId" in tx && typeof tx.treatmentId === "string",
  ).length;
  const remainingCount = Math.max(0, bonus.treatments.length - usedTreatmentsCount);

  if (remainingCount > 0) {
    remaining += resolveBonusTreatmentUnitPrice(bonus, priceById) * remainingCount;
  }

  return Math.max(0, round2(remaining));
}

function summarizeGiftLiabilities(
  rawGiftOrders: unknown[],
  priceById: ReadonlyMap<string, number>,
  nowMs: number,
): LiabilityBucketSummary {
  let validCount = 0;
  let validEur = 0;
  let expiredCount = 0;
  let expiredEur = 0;

  for (const raw of rawGiftOrders) {
    const parsed = orderDocSchema.safeParse(raw);
    if (!parsed.success || !parsed.data.payed) continue;
    const order = parsed.data;
    const expired = nowMs - order.timestamp > DESKTOP_BUY_EXPIRATION_MS;

    for (const gift of order.gifts) {
      const { hasUnused, remainingEur } = computeGiftRemainingEur(gift, priceById);
      if (!hasUnused || remainingEur <= 0) continue;
      if (expired) {
        expiredCount += 1;
        expiredEur += remainingEur;
      } else {
        validCount += 1;
        validEur += remainingEur;
      }
    }
  }

  return {
    validCount,
    validEur: round2(validEur),
    expiredCount,
    expiredEur: round2(expiredEur),
  };
}

function summarizeBonusLiabilities(
  rawOpenBonuses: unknown[],
  priceById: ReadonlyMap<string, number>,
  nowMs: number,
): LiabilityBucketSummary {
  let validCount = 0;
  let validEur = 0;
  let expiredCount = 0;
  let expiredEur = 0;

  for (const raw of rawOpenBonuses) {
    const parsed = bonusDocSchema.safeParse(raw);
    if (!parsed.success || parsed.data.finished) continue;
    const bonus = parsed.data;
    const remainingEur = computeBonusRemainingEur(bonus, priceById);
    if (remainingEur <= 0) continue;

    if (nowMs - bonus.created > DESKTOP_BUY_EXPIRATION_MS) {
      expiredCount += 1;
      expiredEur += remainingEur;
    } else {
      validCount += 1;
      validEur += remainingEur;
    }
  }

  return {
    validCount,
    validEur: round2(validEur),
    expiredCount,
    expiredEur: round2(expiredEur),
  };
}

export function computeDashboardLiabilities(params: {
  rawGiftOrders: unknown[];
  rawOpenBonuses: unknown[];
  priceById: ReadonlyMap<string, number>;
  nowMs: number;
}): AdminDashboardLiabilities {
  const gifts = summarizeGiftLiabilities(params.rawGiftOrders, params.priceById, params.nowMs);
  const bonuses = summarizeBonusLiabilities(params.rawOpenBonuses, params.priceById, params.nowMs);

  return {
    giftsValidCount: gifts.validCount,
    giftsValidEur: gifts.validEur,
    giftsExpiredCount: gifts.expiredCount,
    giftsExpiredEur: gifts.expiredEur,
    bonusesValidCount: bonuses.validCount,
    bonusesValidEur: bonuses.validEur,
    bonusesExpiredCount: bonuses.expiredCount,
    bonusesExpiredEur: bonuses.expiredEur,
    totalActiveLiabilityEur: round2(gifts.validEur + bonuses.validEur),
  };
}
