import type {
  DesktopBookingBonusCard,
  DesktopBookingPromotion,
  DesktopBookingTreatment,
} from "../schemas/desktopBookings.js";

function roundCents(value: number): number {
  return Math.round(value * 100) / 100;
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

function evaluateStandardCartTotal(
  cart: readonly string[],
  priceById: ReadonlyMap<string, number>,
  promos: readonly DesktopBookingPromotion[],
): { total: number; discount: number; real: number } {
  const remaining = [...cart];
  const discounted: Array<{ id: string; multiplier: number }> = [];

  for (const promo of promos) {
    const andIds = promo.discounts
      .filter((d) => d.operator === "and")
      .flatMap((d) => new Array<string>(Math.max(0, Math.trunc(d.quantity))).fill(d.id));

    if (andIds.length > 0) {
      let matched = intersectIds(remaining, andIds);
      while (matched.length === andIds.length && matched.length > 0) {
        for (const id of matched) {
          const idx = remaining.indexOf(id);
          if (idx !== -1) remaining.splice(idx, 1);
          const rule = promo.discounts.find((d) => d.id === id);
          discounted.push({ id, multiplier: rule?.multiplier ?? 1 });
        }
        matched = intersectIds(remaining, andIds);
      }
    }

    const orRules = promo.discounts.filter((d) => d.operator === "or");
    for (const rule of orRules) {
      let idx = remaining.indexOf(rule.id);
      while (idx !== -1) {
        discounted.push({ id: rule.id, multiplier: rule.multiplier });
        remaining.splice(idx, 1);
        idx = remaining.indexOf(rule.id);
      }
    }
  }

  let total = 0;
  let real = 0;

  for (const id of remaining) {
    const p = priceById.get(id) ?? 0;
    total += p;
    real += p;
  }
  for (const entry of discounted) {
    const p = priceById.get(entry.id) ?? 0;
    total += p;
    real += p * entry.multiplier;
  }

  const roundedTotal = roundCents(total);
  const roundedReal = roundCents(real);
  return {
    total: roundedTotal,
    discount: roundCents(roundedTotal - roundedReal),
    real: roundedReal,
  };
}

/**
 * Computes total price for a list of treatment IDs matching legacy `getCartTotal`
 * (evaluating active `bonusCards` bundles and `promotions`).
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

  const priceById = new Map<string, number>();
  for (const tr of params.treatments) {
    priceById.set(tr.id, tr.price);
  }

  const activePromos = [...params.promotions]
    .filter((p) => p.from <= nowMs && p.to >= nowMs)
    .sort((a, b) => b.created - a.created);

  const bonusPromos: DesktopBookingPromotion[] = [];
  for (const card of params.bonusCards) {
    if (card.to < nowMs || card.credit > 0 || card.treatments.length === 0) continue;
    const cardIds = card.treatments.map((t) => t.id);
    if (intersectIds(params.treatmentIds, cardIds).length === 0) continue;

    const regularPrice = card.treatments.reduce(
      (sum, t) => sum + (priceById.get(t.id) ?? 0) * t.quantity,
      0,
    );
    if (regularPrice <= 0) continue;
    const multiplier = card.price / regularPrice;

    bonusPromos.push({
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
    });
  }

  bonusPromos.sort((a, b) => b.discounts.length - a.discounts.length);
  const candidates = [...bonusPromos, ...activePromos];
  if (candidates.length === 0) {
    return evaluateStandardCartTotal(params.treatmentIds, priceById, []);
  }

  let best = evaluateStandardCartTotal(params.treatmentIds, priceById, [candidates[0]!]);
  for (let i = 1; i < candidates.length; i += 1) {
    const current = evaluateStandardCartTotal(params.treatmentIds, priceById, [candidates[i]!]);
    if (current.real < best.real) {
      best = current;
    }
  }
  return best;
}
