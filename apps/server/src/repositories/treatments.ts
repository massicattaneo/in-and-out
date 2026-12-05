import {
  promotionDocSchema,
  publicTreatmentSchema,
  treatmentDocSchema,
  type PromotionDoc,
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
  const bestMultiplierByTreatment = new Map<string, { multiplier: number; title: string }>();

  for (const promo of promotions) {
    for (const rule of promo.discounts) {
      if (!rule.id.startsWith("TRT-") || rule.quantity > 1) continue;
      if (rule.multiplier <= 0 || rule.multiplier >= 1) continue;
      const existing = bestMultiplierByTreatment.get(rule.id);
      if (!existing || rule.multiplier < existing.multiplier) {
        bestMultiplierByTreatment.set(rule.id, {
          multiplier: rule.multiplier,
          title: promo.title,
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
