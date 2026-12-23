import { centsToEur, eurToCents } from "../formatting/numbers.js";
import type {
  DesktopBookingBonusCard,
  DesktopBookingPromotion,
  DesktopBookingTreatment,
} from "../schemas/desktopBookings.js";

interface PricedPromoCandidate {
  promo: DesktopBookingPromotion;
  /** When set, each full AND-rule bundle match is charged this exact minor-unit price instead of a float ratio. */
  fixedBundlePriceCents?: number;
}

interface DiscountedLineItem {
  id: string;
  multiplier: number;
}

interface CartEvaluationAccumulator {
  remaining: string[];
  discounted: DiscountedLineItem[];
  fixedBundleRegularCents: number;
  fixedBundleRealCents: number;
}

function intersectIds(a: readonly string[], b: readonly string[]): string[] {
  const pool = [...a];
  const matched: string[] = [];
  for (const id of b) {
    const idx = pool.indexOf(id);
    if (idx !== -1) {
      pool.splice(idx, 1);
      matched.push(id);
    }
  }
  return matched;
}

function applyMatchedAndBundle(
  accumulator: CartEvaluationAccumulator,
  candidate: PricedPromoCandidate,
  matched: readonly string[],
  priceCentsById: ReadonlyMap<string, number>,
): void {
  const { promo, fixedBundlePriceCents } = candidate;
  for (const id of matched) {
    const idx = accumulator.remaining.indexOf(id);
    if (idx !== -1) accumulator.remaining.splice(idx, 1);
    if (fixedBundlePriceCents !== undefined) {
      accumulator.fixedBundleRegularCents += priceCentsById.get(id) ?? 0;
      continue;
    }
    const rule = promo.discounts.find((d) => d.id === id);
    accumulator.discounted.push({ id, multiplier: rule?.multiplier ?? 1 });
  }
  if (fixedBundlePriceCents !== undefined) {
    accumulator.fixedBundleRealCents += fixedBundlePriceCents;
  }
}

function applyAndDiscountRules(
  accumulator: CartEvaluationAccumulator,
  candidate: PricedPromoCandidate,
  priceCentsById: ReadonlyMap<string, number>,
): void {
  const andIds = candidate.promo.discounts
    .filter((d) => d.operator === "and")
    .flatMap((d) => new Array<string>(Math.max(0, Math.trunc(d.quantity))).fill(d.id));
  if (andIds.length === 0) return;

  let matched = intersectIds(accumulator.remaining, andIds);
  while (matched.length === andIds.length && matched.length > 0) {
    applyMatchedAndBundle(accumulator, candidate, matched, priceCentsById);
    matched = intersectIds(accumulator.remaining, andIds);
  }
}

function applyOrDiscountRules(
  accumulator: CartEvaluationAccumulator,
  promo: DesktopBookingPromotion,
): void {
  const orRules = promo.discounts.filter((d) => d.operator === "or");
  for (const rule of orRules) {
    let idx = accumulator.remaining.indexOf(rule.id);
    while (idx !== -1) {
      accumulator.discounted.push({ id: rule.id, multiplier: rule.multiplier });
      accumulator.remaining.splice(idx, 1);
      idx = accumulator.remaining.indexOf(rule.id);
    }
  }
}

function summarizeCartTotals(
  accumulator: CartEvaluationAccumulator,
  priceCentsById: ReadonlyMap<string, number>,
): { total: number; discount: number; real: number } {
  let totalCents = accumulator.fixedBundleRegularCents;
  let realCents = accumulator.fixedBundleRealCents;

  for (const id of accumulator.remaining) {
    const unitCents = priceCentsById.get(id) ?? 0;
    totalCents += unitCents;
    realCents += unitCents;
  }
  for (const entry of accumulator.discounted) {
    const unitCents = priceCentsById.get(entry.id) ?? 0;
    totalCents += unitCents;
    realCents += Math.round(unitCents * entry.multiplier);
  }

  const discountCents = totalCents - realCents;
  return {
    total: centsToEur(totalCents),
    discount: centsToEur(discountCents),
    real: centsToEur(realCents),
  };
}

function evaluateStandardCartTotal(
  cart: readonly string[],
  priceCentsById: ReadonlyMap<string, number>,
  candidates: readonly PricedPromoCandidate[],
): { total: number; discount: number; real: number } {
  const accumulator: CartEvaluationAccumulator = {
    remaining: [...cart],
    discounted: [],
    fixedBundleRegularCents: 0,
    fixedBundleRealCents: 0,
  };

  for (const candidate of candidates) {
    applyAndDiscountRules(accumulator, candidate, priceCentsById);
    applyOrDiscountRules(accumulator, candidate.promo);
  }

  return summarizeCartTotals(accumulator, priceCentsById);
}

function buildActivePromoCandidates(
  promotions: readonly DesktopBookingPromotion[],
  nowMs: number,
): PricedPromoCandidate[] {
  return [...promotions]
    .filter((p) => p.from <= nowMs && p.to >= nowMs)
    .sort((a, b) => b.created - a.created)
    .map((promo) => ({ promo }));
}

function toBonusCardPromoCandidate(
  card: DesktopBookingBonusCard,
  treatmentIds: readonly string[],
  priceCentsById: ReadonlyMap<string, number>,
  nowMs: number,
): PricedPromoCandidate | null {
  if (card.to < nowMs || card.credit > 0 || card.treatments.length === 0) return null;
  const cardIds = card.treatments.map((t) => t.id);
  if (intersectIds(treatmentIds, cardIds).length === 0) return null;

  const regularPriceCents = card.treatments.reduce(
    (sum, t) => sum + (priceCentsById.get(t.id) ?? 0) * t.quantity,
    0,
  );
  if (regularPriceCents <= 0) return null;

  const bundlePriceCents = eurToCents(card.price);
  const multiplier = bundlePriceCents / regularPriceCents;
  return {
    fixedBundlePriceCents: bundlePriceCents,
    promo: {
      id: card.id,
      title: card.title,
      from: card.from,
      to: card.to,
      created: 0,
      discounts: card.treatments.map((t) => ({
        id: t.id,
        quantity: t.quantity,
        multiplier,
        operator: "and" as const,
      })),
    },
  };
}

function buildBonusCardCandidates(
  bonusCards: readonly DesktopBookingBonusCard[],
  treatmentIds: readonly string[],
  priceCentsById: ReadonlyMap<string, number>,
  nowMs: number,
): PricedPromoCandidate[] {
  const candidates: PricedPromoCandidate[] = [];
  for (const card of bonusCards) {
    const candidate = toBonusCardPromoCandidate(card, treatmentIds, priceCentsById, nowMs);
    if (candidate !== null) candidates.push(candidate);
  }
  candidates.sort((a, b) => b.promo.discounts.length - a.promo.discounts.length);
  return candidates;
}

/**
 * Computes total price for a list of treatment IDs matching legacy `getCartTotal`
 * (evaluating active `bonusCards` bundles and `promotions`).
 *
 * Uses integer minor-unit arithmetic and exact bundle prices so `total - discount === real`
 * holds without floating-point ratio drift.
 */
export function calculateDesktopTreatmentsTotal(params: {
  treatmentIds: readonly string[];
  treatments: readonly Pick<DesktopBookingTreatment, "id" | "price">[];
  promotions: readonly DesktopBookingPromotion[];
  bonusCards: readonly DesktopBookingBonusCard[];
  nowMs?: number;
}): { total: number; discount: number; real: number } {
  const nowMs = params.nowMs ?? Date.now();
  if (params.treatmentIds.length === 0) {
    return { total: 0, discount: 0, real: 0 };
  }

  const priceCentsById = new Map<string, number>();
  for (const tr of params.treatments) {
    priceCentsById.set(tr.id, eurToCents(tr.price));
  }

  const activePromos = buildActivePromoCandidates(params.promotions, nowMs);
  const bonusCandidates = buildBonusCardCandidates(
    params.bonusCards,
    params.treatmentIds,
    priceCentsById,
    nowMs,
  );
  const candidates = [...bonusCandidates, ...activePromos];
  if (candidates.length === 0) {
    return evaluateStandardCartTotal(params.treatmentIds, priceCentsById, []);
  }

  let best = evaluateStandardCartTotal(params.treatmentIds, priceCentsById, [candidates[0]!]);
  for (let i = 1; i < candidates.length; i += 1) {
    const current = evaluateStandardCartTotal(params.treatmentIds, priceCentsById, [
      candidates[i]!,
    ]);
    if (current.real < best.real) {
      best = current;
    }
  }
  return best;
}
