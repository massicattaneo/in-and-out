import type { BonusTranslations, PublicBonus } from "../schemas/catalog.js";

export interface PricedTreatmentInput {
  id: string;
  unitPrice: number;
  quantity?: number;
}

export interface AppliedBonusDiscount {
  bonusId: string;
  title: string;
  translations?: BonusTranslations;
  quantity: number;
  regularPrice: number;
  bundlePrice: number;
  savings: number;
}

export interface BonusBundlePricingResult {
  originalTotal: number;
  discount: number;
  finalTotal: number;
  appliedBonuses: AppliedBonusDiscount[];
}

interface CandidateBundle {
  bonus: PublicBonus;
  requirements: Array<{ index: number; quantity: number }>;
  regularPrice: number;
  savings: number;
  totalSessions: number;
}

interface SearchOutcome {
  savings: number;
  picks: number[];
}

const MAX_MEMO_STATES = 5000;

function roundCents(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Computes optimal non-overlapping bonus pack discounts when individual treatments
 * in a cart or gift match active `bonusCards` bundles.
 */
export function calculateBonusBundlePricing(
  entries: readonly PricedTreatmentInput[],
  bonuses: readonly PublicBonus[],
): BonusBundlePricingResult {
  const countsById = new Map<string, number>();
  const unitPriceById = new Map<string, number>();
  let originalTotal = 0;

  for (const entry of entries) {
    const qty = entry.quantity ?? 1;
    if (!entry.id || !Number.isFinite(qty) || qty <= 0) continue;
    if (!Number.isFinite(entry.unitPrice) || entry.unitPrice < 0) continue;

    countsById.set(entry.id, (countsById.get(entry.id) ?? 0) + qty);
    if (!unitPriceById.has(entry.id)) {
      unitPriceById.set(entry.id, entry.unitPrice);
    }
    originalTotal += entry.unitPrice * qty;
  }

  originalTotal = roundCents(originalTotal);

  if (countsById.size === 0 || bonuses.length === 0) {
    return {
      originalTotal,
      discount: 0,
      finalTotal: originalTotal,
      appliedBonuses: [],
    };
  }

  // Collect only bonuses whose required treatments are completely present with positive savings.
  const eligibleBonuses: Array<{
    bonus: PublicBonus;
    regularPrice: number;
    savings: number;
  }> = [];

  for (const bonus of bonuses) {
    if (bonus.credit > 0 || bonus.treatments.length === 0) continue;

    let fits = true;
    let regularPrice = 0;
    for (const req of bonus.treatments) {
      if (req.quantity <= 0) {
        fits = false;
        break;
      }
      const available = countsById.get(req.id) ?? 0;
      const unitPrice = unitPriceById.get(req.id);
      if (available < req.quantity || unitPrice === undefined) {
        fits = false;
        break;
      }
      regularPrice += unitPrice * req.quantity;
    }

    if (!fits) continue;

    const roundedRegular = roundCents(regularPrice);
    const savings = roundCents(roundedRegular - bonus.price);
    if (savings > 0) {
      eligibleBonuses.push({ bonus, regularPrice: roundedRegular, savings });
    }
  }

  if (eligibleBonuses.length === 0) {
    return {
      originalTotal,
      discount: 0,
      finalTotal: originalTotal,
      appliedBonuses: [],
    };
  }

  // Sort by highest savings, then higher session count (prefer single 10-pack over two 5-packs).
  eligibleBonuses.sort(
    (a, b) =>
      b.savings - a.savings ||
      b.bonus.totalSessions - a.bonus.totalSessions ||
      a.bonus.id.localeCompare(b.bonus.id),
  );

  // Index only treatment IDs referenced by at least one eligible bonus.
  const relevantIds = Array.from(
    new Set(eligibleBonuses.flatMap((entry) => entry.bonus.treatments.map((t) => t.id))),
  ).sort((a, b) => a.localeCompare(b));
  const idToIndex = new Map<string, number>(relevantIds.map((id, index) => [id, index]));

  const initialCounts = relevantIds.map((id) => countsById.get(id) ?? 0);
  const candidates: CandidateBundle[] = eligibleBonuses.map((entry) => ({
    bonus: entry.bonus,
    regularPrice: entry.regularPrice,
    savings: entry.savings,
    totalSessions: entry.bonus.totalSessions,
    requirements: entry.bonus.treatments.map((req) => ({
      index: idToIndex.get(req.id)!,
      quantity: req.quantity,
    })),
  }));

  const memo = new Map<string, SearchOutcome>();

  const isBetter = (a: SearchOutcome, b: SearchOutcome): boolean => {
    if (Math.abs(a.savings - b.savings) > 1e-6) {
      return a.savings > b.savings;
    }
    return a.picks.length < b.picks.length;
  };

  const solve = (counts: number[], startIdx: number): SearchOutcome => {
    if (startIdx >= candidates.length) {
      return { savings: 0, picks: [] };
    }

    const key = `${startIdx}:${counts.join(",")}`;
    const cached = memo.get(key);
    if (cached) return cached;

    const candidate = candidates[startIdx]!;
    const canApply = candidate.requirements.every((req) => counts[req.index]! >= req.quantity);

    if (memo.size >= MAX_MEMO_STATES) {
      if (canApply) {
        const nextCounts = counts.slice();
        for (const req of candidate.requirements) {
          nextCounts[req.index] = nextCounts[req.index]! - req.quantity;
        }
        const tail = solve(nextCounts, startIdx);
        return {
          savings: roundCents(candidate.savings + tail.savings),
          picks: [startIdx, ...tail.picks],
        };
      }
      return solve(counts, startIdx + 1);
    }

    let best = solve(counts, startIdx + 1);

    if (canApply) {
      const nextCounts = counts.slice();
      for (const req of candidate.requirements) {
        nextCounts[req.index] = nextCounts[req.index]! - req.quantity;
      }
      const takenTail = solve(nextCounts, startIdx);
      const taken: SearchOutcome = {
        savings: roundCents(candidate.savings + takenTail.savings),
        picks: [startIdx, ...takenTail.picks],
      };
      if (isBetter(taken, best)) {
        best = taken;
      }
    }

    memo.set(key, best);
    return best;
  };

  const optimal = solve(initialCounts, 0);
  if (optimal.savings <= 0 || optimal.picks.length === 0) {
    return {
      originalTotal,
      discount: 0,
      finalTotal: originalTotal,
      appliedBonuses: [],
    };
  }

  const groupedPicks = new Map<string, AppliedBonusDiscount>();
  for (const candidateIdx of optimal.picks) {
    const candidate = candidates[candidateIdx]!;
    const existing = groupedPicks.get(candidate.bonus.id);
    if (existing) {
      existing.quantity += 1;
      existing.regularPrice = roundCents(existing.regularPrice + candidate.regularPrice);
      existing.bundlePrice = roundCents(existing.bundlePrice + candidate.bonus.price);
      existing.savings = roundCents(existing.savings + candidate.savings);
    } else {
      groupedPicks.set(candidate.bonus.id, {
        bonusId: candidate.bonus.id,
        title: candidate.bonus.title,
        ...(candidate.bonus.translations ? { translations: candidate.bonus.translations } : {}),
        quantity: 1,
        regularPrice: candidate.regularPrice,
        bundlePrice: candidate.bonus.price,
        savings: candidate.savings,
      });
    }
  }

  const discount = roundCents(Math.min(originalTotal, optimal.savings));
  const finalTotal = roundCents(Math.max(0, originalTotal - discount));

  return {
    originalTotal,
    discount,
    finalTotal,
    appliedBonuses: Array.from(groupedPicks.values()),
  };
}
