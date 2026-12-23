export interface BonusCardSummary {
  id: string;
  title: string;
  price: number;
  credit: number;
  treatments: Array<{ id: string; quantity: number }>;
}

export interface CatalogLookup {
  treatmentTitleById: Map<string, string>;
  treatmentPriceById: Map<string, number>;
  productTitleById: Map<string, string>;
  bonusCardById: Map<string, BonusCardSummary>;
}

function parseBonusCardTreatmentQuantities(
  rawTreatments: unknown,
): Array<{ id: string; quantity: number }> {
  if (!Array.isArray(rawTreatments)) return [];
  const parsed: Array<{ id: string; quantity: number }> = [];
  for (const entry of rawTreatments) {
    if (!entry || typeof entry !== "object") continue;
    const item = entry as Record<string, unknown>;
    if (typeof item.id === "string" && typeof item.quantity === "number") {
      parsed.push({ id: item.id, quantity: item.quantity });
    }
  }
  return parsed;
}

function indexTreatments(rawTreatments: readonly Record<string, unknown>[]) {
  const treatmentTitleById = new Map<string, string>();
  const treatmentPriceById = new Map<string, number>();

  for (const row of rawTreatments) {
    if (typeof row.id !== "string") continue;
    if (typeof row.title === "string") {
      treatmentTitleById.set(row.id, row.title);
    }
    if (typeof row.price === "number" && Number.isFinite(row.price)) {
      treatmentPriceById.set(row.id, row.price);
    }
  }

  return { treatmentTitleById, treatmentPriceById };
}

function indexProducts(rawProducts: readonly Record<string, unknown>[]): Map<string, string> {
  const productTitleById = new Map<string, string>();
  for (const row of rawProducts) {
    if (typeof row.id === "string" && typeof row.title === "string") {
      productTitleById.set(row.id, row.title);
    }
  }
  return productTitleById;
}

function indexBonusCards(
  rawBonusCards: readonly Record<string, unknown>[],
): Map<string, BonusCardSummary> {
  const bonusCardById = new Map<string, BonusCardSummary>();
  for (const row of rawBonusCards) {
    if (typeof row.id !== "string") continue;
    bonusCardById.set(row.id, {
      id: row.id,
      title: typeof row.title === "string" ? row.title : row.id,
      price: typeof row.price === "number" ? row.price : 0,
      credit: typeof row.credit === "number" ? row.credit : 0,
      treatments: parseBonusCardTreatmentQuantities(row.treatments),
    });
  }
  return bonusCardById;
}

export function buildCatalogLookup(
  rawTreatments: readonly Record<string, unknown>[],
  rawProducts: readonly Record<string, unknown>[],
  rawBonusCards: readonly Record<string, unknown>[],
): CatalogLookup {
  const { treatmentTitleById, treatmentPriceById } = indexTreatments(rawTreatments);
  const productTitleById = indexProducts(rawProducts);
  const bonusCardById = indexBonusCards(rawBonusCards);

  return { treatmentTitleById, treatmentPriceById, productTitleById, bonusCardById };
}
