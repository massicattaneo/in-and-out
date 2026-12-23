import type { Db } from "mongodb";
import { fetchActiveBeautyParties } from "../beautyParties.js";
import { fetchActiveBonusCards, fetchAllNonDeletedTreatments } from "../bonuses.js";
import { fetchActiveProductPromotions, fetchActiveProducts } from "../products.js";
import {
  buildPublicTreatments,
  fetchActiveTreatmentPromotions,
  fetchActiveTreatments,
} from "../treatments.js";
import { fetchCheckoutSettings, type CheckoutSettings } from "./checkoutSettings.js";

type ActiveTreatmentRecord = ReturnType<typeof buildPublicTreatments>[number];
type ActiveProductRecord = Awaited<ReturnType<typeof fetchActiveProducts>>[number];
type ActiveProductPromoRecord = Awaited<ReturnType<typeof fetchActiveProductPromotions>>[number];
type ActiveBonusCardRecord = Awaited<ReturnType<typeof fetchActiveBonusCards>>[number];
type NonDeletedTreatmentRecord = Awaited<ReturnType<typeof fetchAllNonDeletedTreatments>>[number];
type ActiveBeautyPartyRecord = Awaited<ReturnType<typeof fetchActiveBeautyParties>>[number];

export interface PublicBonusCatalogEntry {
  id: ActiveBonusCardRecord["id"];
  position: number;
  title: string;
  description: string;
  translations?: ActiveBonusCardRecord["translations"];
  price: number;
  credit: number;
  totalSessions: number;
  treatments: Array<{
    id: ActiveBonusCardRecord["treatments"][number]["id"];
    quantity: number;
    title?: string;
    type?: string;
    price?: number;
  }>;
}

export interface QuoteCatalogSnapshot {
  treatmentById: Map<string, ActiveTreatmentRecord>;
  productById: Map<string, ActiveProductRecord>;
  bonusById: Map<string, ActiveBonusCardRecord>;
  partyById: Map<string, ActiveBeautyPartyRecord>;
  bestProductMultiplier: Map<string, number>;
  publicBonuses: PublicBonusCatalogEntry[];
  settings: CheckoutSettings;
}

function buildBestProductMultipliers(
  productPromos: readonly ActiveProductPromoRecord[],
): Map<string, number> {
  const bestProductMultiplier = new Map<string, number>();

  for (const promo of productPromos) {
    for (const rule of promo.discounts) {
      const isSingleProductDiscount =
        rule.id.startsWith("PRD-") &&
        rule.quantity <= 1 &&
        rule.multiplier > 0 &&
        rule.multiplier < 1;
      if (!isSingleProductDiscount) continue;

      const existing = bestProductMultiplier.get(rule.id);
      if (existing === undefined || rule.multiplier < existing) {
        bestProductMultiplier.set(rule.id, rule.multiplier);
      }
    }
  }

  return bestProductMultiplier;
}

function buildPublicBonusCatalog(
  activeBonusCards: readonly ActiveBonusCardRecord[],
  allTreatmentsForBonuses: readonly NonDeletedTreatmentRecord[],
): PublicBonusCatalogEntry[] {
  const treatmentLookup = new Map(allTreatmentsForBonuses.map((tr) => [tr.id, tr]));

  return activeBonusCards
    .filter((card) => card.treatments.length > 0 && card.credit <= 0)
    .map((card) => ({
      id: card.id,
      position: card.position,
      title: card.title,
      description: card.description,
      ...(card.translations ? { translations: card.translations } : {}),
      price: card.price,
      credit: card.credit,
      totalSessions: card.treatments.reduce((sum, item) => sum + item.quantity, 0),
      treatments: card.treatments.map((item) => {
        const treatment = treatmentLookup.get(item.id);
        return {
          id: item.id,
          quantity: item.quantity,
          ...(treatment
            ? { title: treatment.title, type: treatment.type, price: treatment.price }
            : {}),
        };
      }),
    }));
}

/** Loads active catalog records, promotions, bonus packs, and shipping settings for order quoting. */
export async function fetchQuoteCatalogSnapshot(
  db: Db,
  nowMs: number,
): Promise<QuoteCatalogSnapshot> {
  const [
    activeTreatments,
    treatmentPromos,
    activeProducts,
    productPromos,
    activeBonusCards,
    allTreatmentsForBonuses,
    activeParties,
    settings,
  ] = await Promise.all([
    fetchActiveTreatments(db),
    fetchActiveTreatmentPromotions(db, nowMs),
    fetchActiveProducts(db),
    fetchActiveProductPromotions(db, nowMs),
    fetchActiveBonusCards(db, nowMs),
    fetchAllNonDeletedTreatments(db),
    fetchActiveBeautyParties(db),
    fetchCheckoutSettings(db),
  ]);

  const publicTreatments = buildPublicTreatments(activeTreatments, treatmentPromos);

  return {
    treatmentById: new Map(publicTreatments.map((treatment) => [treatment.id, treatment])),
    productById: new Map(activeProducts.map((product) => [product.id, product])),
    bonusById: new Map(activeBonusCards.map((bonus) => [bonus.id, bonus])),
    partyById: new Map(activeParties.map((party) => [party.id, party])),
    bestProductMultiplier: buildBestProductMultipliers(productPromos),
    publicBonuses: buildPublicBonusCatalog(activeBonusCards, allTreatmentsForBonuses),
    settings,
  };
}
