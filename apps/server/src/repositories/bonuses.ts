import {
  bonusCardDocSchema,
  publicBonusSchema,
  treatmentDocSchema,
  type BonusCardDoc,
  type PublicBonus,
  type PublicBonusTreatment,
  type TreatmentDoc,
} from "@in-and-out/domain";
import type { Db } from "mongodb";

/** Fetches and validates active, non-deleted bonus cards within their validity window. */
export async function fetchActiveBonusCards(db: Db, nowMs = Date.now()): Promise<BonusCardDoc[]> {
  const rawCards = await db
    .collection("bonusCards")
    .find({ deleted: { $ne: true }, from: { $lte: nowMs }, to: { $gte: nowMs } })
    .sort({ position: 1, title: 1 })
    .toArray();

  const cards: BonusCardDoc[] = [];
  for (const raw of rawCards) {
    const parsed = bonusCardDocSchema.safeParse(raw);
    if (parsed.success) {
      cards.push(parsed.data);
    }
  }
  return cards;
}

/** Fetches all non-deleted treatments so bonus packs can enrich included treatment metadata. */
export async function fetchAllNonDeletedTreatments(db: Db): Promise<TreatmentDoc[]> {
  const rawTreatments = await db
    .collection("treatments")
    .find({ deleted: { $ne: true } })
    .toArray();

  const treatments: TreatmentDoc[] = [];
  for (const raw of rawTreatments) {
    const parsed = treatmentDocSchema.safeParse(raw);
    if (parsed.success) {
      treatments.push(parsed.data);
    }
  }
  return treatments;
}

/** Projects bonus card documents and treatment metadata into public-facing bonus pack DTOs. */
export function buildPublicBonuses(
  bonusCards: readonly BonusCardDoc[],
  treatments: readonly TreatmentDoc[] = [],
): PublicBonus[] {
  const treatmentById = new Map<string, TreatmentDoc>();
  for (const treatment of treatments) {
    treatmentById.set(treatment.id, treatment);
  }

  return bonusCards
    .filter((card) => card.treatments.length > 0)
    .map((card) => {
      let regularSum = card.credit;
      let allTreatmentsFound = true;
      let totalSessions = 0;

      const enrichedTreatments: PublicBonusTreatment[] = card.treatments.map((item) => {
        totalSessions += item.quantity;
        const treatment = treatmentById.get(item.id);
        if (!treatment) {
          allTreatmentsFound = false;
          return {
            id: item.id,
            quantity: item.quantity,
          };
        }

        regularSum += treatment.price * item.quantity;
        return {
          id: item.id,
          quantity: item.quantity,
          title: treatment.title,
          type: treatment.type,
          price: treatment.price,
          photo: treatment.photo,
          averageDuration: treatment.averageDuration,
          ...(treatment.translations ? { translations: treatment.translations } : {}),
        };
      });

      const roundedRegular = Math.round(regularSum * 100) / 100;
      const regularPrice =
        allTreatmentsFound && roundedRegular > card.price ? roundedRegular : undefined;

      return publicBonusSchema.parse({
        id: card.id,
        position: card.position,
        title: card.title,
        description: card.description,
        ...(card.translations ? { translations: card.translations } : {}),
        price: card.price,
        regularPrice,
        credit: card.credit,
        totalSessions,
        treatments: enrichedTreatments,
      });
    });
}

/** Fetches active public bonus packs from MongoDB enriched with treatment details. */
export async function listPublicBonuses(db: Db, nowMs = Date.now()): Promise<PublicBonus[]> {
  const [bonusCards, treatments] = await Promise.all([
    fetchActiveBonusCards(db, nowMs),
    fetchAllNonDeletedTreatments(db),
  ]);

  return buildPublicBonuses(bonusCards, treatments);
}
