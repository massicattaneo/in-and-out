import { centsToEur, eurToCents, roundCurrency } from "../formatting/numbers.js";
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

export interface BonusDisplayMetrics {
  regularPrice: number;
  bundlePrice: number;
  savings: number;
  discountPercent: number;
  pricePerSession: number | null;
}

/**
 * Computes consistent customer-facing savings, discount percentage, and per-session
 * price for a bonus bundle using integer minor-unit arithmetic.
 */
export function computeBonusDisplayMetrics(params: {
  regularPrice: number;
  bundlePrice: number;
  totalSessions: number;
}): BonusDisplayMetrics {
  const regularCents = Math.max(0, eurToCents(params.regularPrice));
  const bundleCents = Math.max(0, eurToCents(params.bundlePrice));
  const savingsCents = Math.max(0, regularCents - bundleCents);
  const discountPercent =
    regularCents > 0 && savingsCents > 0 ? Math.round((savingsCents / regularCents) * 100) : 0;
  const pricePerSession =
    Number.isFinite(params.totalSessions) && params.totalSessions > 0 && bundleCents > 0
      ? roundCurrency(centsToEur(bundleCents) / params.totalSessions)
      : null;

  return {
    regularPrice: centsToEur(regularCents),
    bundlePrice: centsToEur(bundleCents),
    savings: centsToEur(savingsCents),
    discountPercent,
    pricePerSession,
  };
}

interface CandidateBundle {
  bonus: PublicBonus;
  requirements: Array<{ index: number; quantity: number }>;
  regularPriceCents: number;
  bundlePriceCents: number;
  savingsCents: number;
  totalSessions: number;
}

interface SearchOutcome {
  savingsCents: number;
  picks: number[];
}

const MAX_MEMO_STATES = 5000;

interface TreatmentPricingSummary {
  countsById: Map<string, number>;
  unitPriceCentsById: Map<string, number>;
  originalTotalCents: number;
}

interface EligibleBonus {
  bonus: PublicBonus;
  regularPriceCents: number;
  bundlePriceCents: number;
  savingsCents: number;
}

function buildNoDiscountResult(originalTotal: number): BonusBundlePricingResult {
  return {
    originalTotal,
    discount: 0,
    finalTotal: originalTotal,
    appliedBonuses: [],
  };
}

function summarizePricedTreatments(
  entries: readonly PricedTreatmentInput[],
): TreatmentPricingSummary {
  const countsById = new Map<string, number>();
  const unitPriceCentsById = new Map<string, number>();
  let originalTotalCents = 0;

  for (const entry of entries) {
    const qty = entry.quantity ?? 1;
    if (!entry.id || !Number.isFinite(qty) || qty <= 0) continue;
    if (!Number.isFinite(entry.unitPrice) || entry.unitPrice < 0) continue;

    const unitCents = eurToCents(entry.unitPrice);
    countsById.set(entry.id, (countsById.get(entry.id) ?? 0) + qty);
    if (!unitPriceCentsById.has(entry.id)) {
      unitPriceCentsById.set(entry.id, unitCents);
    }
    originalTotalCents += Math.round(unitCents * qty);
  }

  return { countsById, unitPriceCentsById, originalTotalCents };
}

function evaluateEligibleBonus(
  bonus: PublicBonus,
  summary: TreatmentPricingSummary,
): EligibleBonus | null {
  if (bonus.credit > 0 || bonus.treatments.length === 0) return null;

  let regularPriceCents = 0;
  for (const req of bonus.treatments) {
    if (req.quantity <= 0) return null;
    const available = summary.countsById.get(req.id) ?? 0;
    const unitCents = summary.unitPriceCentsById.get(req.id);
    if (available < req.quantity || unitCents === undefined) return null;
    regularPriceCents += Math.round(unitCents * req.quantity);
  }

  const bundlePriceCents = eurToCents(bonus.price);
  const savingsCents = regularPriceCents - bundlePriceCents;
  if (savingsCents <= 0) return null;

  return { bonus, regularPriceCents, bundlePriceCents, savingsCents };
}

function buildCandidateBundles(
  bonuses: readonly PublicBonus[],
  summary: TreatmentPricingSummary,
): { initialCounts: number[]; candidates: CandidateBundle[] } {
  const eligibleBonuses: EligibleBonus[] = [];
  for (const bonus of bonuses) {
    const eligible = evaluateEligibleBonus(bonus, summary);
    if (eligible) eligibleBonuses.push(eligible);
  }

  if (eligibleBonuses.length === 0) {
    return { initialCounts: [], candidates: [] };
  }

  // Sort by highest savings, then higher session count (prefer single 10-pack over two 5-packs).
  eligibleBonuses.sort(
    (a, b) =>
      b.savingsCents - a.savingsCents ||
      b.bonus.totalSessions - a.bonus.totalSessions ||
      a.bonus.id.localeCompare(b.bonus.id),
  );

  // Index only treatment IDs referenced by at least one eligible bonus.
  const relevantIds = Array.from(
    new Set(eligibleBonuses.flatMap((entry) => entry.bonus.treatments.map((t) => t.id))),
  ).sort((a, b) => a.localeCompare(b));
  const idToIndex = new Map<string, number>(relevantIds.map((id, index) => [id, index]));

  const initialCounts = relevantIds.map((id) => summary.countsById.get(id) ?? 0);
  const candidates: CandidateBundle[] = eligibleBonuses.map((entry) => ({
    bonus: entry.bonus,
    regularPriceCents: entry.regularPriceCents,
    bundlePriceCents: entry.bundlePriceCents,
    savingsCents: entry.savingsCents,
    totalSessions: entry.bonus.totalSessions,
    requirements: entry.bonus.treatments.map((req) => ({
      index: idToIndex.get(req.id)!,
      quantity: req.quantity,
    })),
  }));

  return { initialCounts, candidates };
}

function isBetterSearchOutcome(candidate: SearchOutcome, incumbent: SearchOutcome): boolean {
  if (candidate.savingsCents !== incumbent.savingsCents) {
    return candidate.savingsCents > incumbent.savingsCents;
  }
  return candidate.picks.length < incumbent.picks.length;
}

function subtractBundleRequirements(
  counts: readonly number[],
  requirements: CandidateBundle["requirements"],
): number[] {
  const nextCounts = counts.slice();
  for (const req of requirements) {
    nextCounts[req.index] = nextCounts[req.index]! - req.quantity;
  }
  return nextCounts;
}

function findOptimalBundleSelection(
  candidates: readonly CandidateBundle[],
  initialCounts: number[],
): SearchOutcome {
  const memo = new Map<string, SearchOutcome>();

  const solve = (counts: number[], startIdx: number): SearchOutcome => {
    if (startIdx >= candidates.length) {
      return { savingsCents: 0, picks: [] };
    }

    const key = `${startIdx}:${counts.join(",")}`;
    const cached = memo.get(key);
    if (cached) return cached;

    const candidate = candidates[startIdx]!;
    const canApply = candidate.requirements.every((req) => counts[req.index]! >= req.quantity);

    if (memo.size >= MAX_MEMO_STATES) {
      if (!canApply) return solve(counts, startIdx + 1);
      const nextCounts = subtractBundleRequirements(counts, candidate.requirements);
      const tail = solve(nextCounts, startIdx);
      return {
        savingsCents: candidate.savingsCents + tail.savingsCents,
        picks: [startIdx, ...tail.picks],
      };
    }

    let best = solve(counts, startIdx + 1);
    if (canApply) {
      const nextCounts = subtractBundleRequirements(counts, candidate.requirements);
      const takenTail = solve(nextCounts, startIdx);
      const taken: SearchOutcome = {
        savingsCents: candidate.savingsCents + takenTail.savingsCents,
        picks: [startIdx, ...takenTail.picks],
      };
      if (isBetterSearchOutcome(taken, best)) {
        best = taken;
      }
    }

    memo.set(key, best);
    return best;
  };

  return solve(initialCounts, 0);
}

function aggregateAppliedBonuses(
  picks: readonly number[],
  candidates: readonly CandidateBundle[],
): AppliedBonusDiscount[] {
  const groupedPicks = new Map<
    string,
    {
      bonusId: string;
      title: string;
      translations?: BonusTranslations;
      quantity: number;
      regularPriceCents: number;
      bundlePriceCents: number;
      savingsCents: number;
    }
  >();

  for (const candidateIdx of picks) {
    const candidate = candidates[candidateIdx]!;
    const existing = groupedPicks.get(candidate.bonus.id);
    if (existing) {
      existing.quantity += 1;
      existing.regularPriceCents += candidate.regularPriceCents;
      existing.bundlePriceCents += candidate.bundlePriceCents;
      existing.savingsCents += candidate.savingsCents;
    } else {
      groupedPicks.set(candidate.bonus.id, {
        bonusId: candidate.bonus.id,
        title: candidate.bonus.title,
        ...(candidate.bonus.translations ? { translations: candidate.bonus.translations } : {}),
        quantity: 1,
        regularPriceCents: candidate.regularPriceCents,
        bundlePriceCents: candidate.bundlePriceCents,
        savingsCents: candidate.savingsCents,
      });
    }
  }

  return Array.from(groupedPicks.values()).map((pick) => ({
    bonusId: pick.bonusId,
    title: pick.title,
    ...(pick.translations ? { translations: pick.translations } : {}),
    quantity: pick.quantity,
    regularPrice: centsToEur(pick.regularPriceCents),
    bundlePrice: centsToEur(pick.bundlePriceCents),
    savings: centsToEur(pick.savingsCents),
  }));
}

/**
 * Computes optimal non-overlapping bonus pack discounts when individual treatments
 * in a cart or gift match active `bonusCards` bundles.
 *
 * All monetary accumulations operate in integer Euro cents so that
 * `originalTotal - discount === finalTotal` holds without floating-point drift.
 */
export function calculateBonusBundlePricing(
  entries: readonly PricedTreatmentInput[],
  bonuses: readonly PublicBonus[],
): BonusBundlePricingResult {
  const summary = summarizePricedTreatments(entries);
  const originalTotal = centsToEur(summary.originalTotalCents);

  if (summary.countsById.size === 0 || bonuses.length === 0) {
    return buildNoDiscountResult(originalTotal);
  }

  const { initialCounts, candidates } = buildCandidateBundles(bonuses, summary);
  if (candidates.length === 0) {
    return buildNoDiscountResult(originalTotal);
  }

  const optimal = findOptimalBundleSelection(candidates, initialCounts);
  if (optimal.savingsCents <= 0 || optimal.picks.length === 0) {
    return buildNoDiscountResult(originalTotal);
  }

  const discountCents = Math.min(summary.originalTotalCents, optimal.savingsCents);
  const finalTotalCents = Math.max(0, summary.originalTotalCents - discountCents);

  return {
    originalTotal,
    discount: centsToEur(discountCents),
    finalTotal: centsToEur(finalTotalCents),
    appliedBonuses: aggregateAppliedBonuses(optimal.picks, candidates),
  };
}
