import {
  desktopCatalogFinderResponseSchema,
  roundCurrency,
  type DesktopCatalogFinderItem,
  type DesktopCatalogFinderResponse,
} from "@in-and-out/domain";
import type { Db } from "mongodb";
import { readFiniteNumber, readString } from "./clientRecordQueries.js";

const FINDER_TYPE_PRIORITY: Record<DesktopCatalogFinderItem["type"], number> = {
  promotions: 1,
  bonusCards: 2,
  treatments: 3,
  products: 4,
};

interface PromotionHeader {
  id: string;
  title: string;
  from: number;
  to: number;
}

function indexCatalogPrices(
  rawTreatments: readonly unknown[],
  rawProducts: readonly unknown[],
  rawBonusCards: readonly unknown[],
): Map<string, number> {
  const itemPriceById = new Map<string, number>();
  for (const row of [...rawTreatments, ...rawProducts, ...rawBonusCards]) {
    const record = row as Record<string, unknown>;
    if (
      typeof record.id === "string" &&
      typeof record.price === "number" &&
      Number.isFinite(record.price)
    ) {
      itemPriceById.set(record.id, record.price);
    }
  }
  return itemPriceById;
}

function createPromotionFinderItem(params: {
  key: string;
  promo: PromotionHeader;
  price: number;
  cart: string[];
}): DesktopCatalogFinderItem {
  const { key, promo, price, cart } = params;
  return {
    key,
    id: promo.id,
    type: "promotions",
    label: promo.title,
    price,
    cart,
    active: true,
    canBookOnline: false,
    available: true,
    quantity: "",
    credit: 0,
    treatments: [],
    promoFrom: promo.from,
    promoTo: promo.to,
    disabled: false,
  };
}

function buildAndPromotionItem(
  promo: PromotionHeader,
  andDiscounts: readonly Record<string, unknown>[],
  itemPriceById: ReadonlyMap<string, number>,
): DesktopCatalogFinderItem | null {
  if (andDiscounts.length === 0) return null;

  const cart: string[] = [];
  let total = 0;
  for (const discount of andDiscounts) {
    const targetId = readString(discount.id);
    if (!targetId) continue;
    const qty =
      typeof discount.quantity === "number" && discount.quantity > 0
        ? Math.trunc(discount.quantity)
        : 1;
    const mult = readFiniteNumber(discount.multiplier, 1);
    cart.push(...new Array<string>(qty).fill(targetId));
    total += (itemPriceById.get(targetId) ?? 0) * mult * qty;
  }

  if (cart.length === 0) return null;
  return createPromotionFinderItem({ key: promo.id, promo, price: roundCurrency(total), cart });
}

function buildOrPromotionItems(
  promo: PromotionHeader,
  orDiscounts: readonly Record<string, unknown>[],
  itemPriceById: ReadonlyMap<string, number>,
): DesktopCatalogFinderItem[] {
  const results: DesktopCatalogFinderItem[] = [];
  for (const discount of orDiscounts) {
    const targetId = readString(discount.id);
    if (!targetId) continue;
    const mult = readFiniteNumber(discount.multiplier, 1);
    const price = roundCurrency((itemPriceById.get(targetId) ?? 0) * mult);
    results.push(
      createPromotionFinderItem({
        key: `${promo.id}-${targetId}`,
        promo,
        price,
        cart: [targetId],
      }),
    );
  }
  return results;
}

function mapPromotionFinderItems(
  rawPromotions: readonly unknown[],
  itemPriceById: ReadonlyMap<string, number>,
  nowMs: number,
): DesktopCatalogFinderItem[] {
  const items: DesktopCatalogFinderItem[] = [];

  for (const raw of rawPromotions) {
    const promo = raw as Record<string, unknown>;
    const id = readString(promo.id);
    const title = readString(promo.title);
    const from = typeof promo.from === "number" ? promo.from : 0;
    const to = typeof promo.to === "number" ? promo.to : 0;
    if (!id || !title || to < nowMs) continue;

    const discounts = Array.isArray(promo.discounts)
      ? promo.discounts.filter(
          (d): d is Record<string, unknown> => d !== null && typeof d === "object",
        )
      : [];
    const header: PromotionHeader = { id, title, from, to };

    const andItem = buildAndPromotionItem(
      header,
      discounts.filter((d) => d.operator === "and"),
      itemPriceById,
    );
    if (andItem) items.push(andItem);

    const orItems = buildOrPromotionItems(
      header,
      discounts.filter((d) => d.operator === "or"),
      itemPriceById,
    );
    items.push(...orItems);
  }

  return items;
}

function parseBonusCardTreatments(rawTreatments: unknown): Array<{ id: string; quantity: number }> {
  if (!Array.isArray(rawTreatments)) return [];
  const items: Array<{ id: string; quantity: number }> = [];
  for (const entry of rawTreatments) {
    if (!entry || typeof entry !== "object") continue;
    const tr = entry as Record<string, unknown>;
    if (typeof tr.id === "string" && typeof tr.quantity === "number" && tr.quantity > 0) {
      items.push({ id: tr.id, quantity: Math.trunc(tr.quantity) });
    }
  }
  return items;
}

function mapBonusCardFinderItems(rawBonusCards: readonly unknown[]): DesktopCatalogFinderItem[] {
  const items: DesktopCatalogFinderItem[] = [];
  for (const raw of rawBonusCards) {
    const card = raw as Record<string, unknown>;
    const id = readString(card.id);
    const title = readString(card.title);
    if (!id || !title) continue;

    items.push({
      key: id,
      id,
      type: "bonusCards",
      label: title,
      price: roundCurrency(readFiniteNumber(card.price)),
      cart: [id],
      active: true,
      canBookOnline: false,
      available: true,
      quantity: "",
      credit: roundCurrency(readFiniteNumber(card.credit)),
      treatments: parseBonusCardTreatments(card.treatments),
      promoFrom: null,
      promoTo: null,
      disabled: false,
    });
  }
  return items;
}

function mapTreatmentFinderItems(rawTreatments: readonly unknown[]): DesktopCatalogFinderItem[] {
  const items: DesktopCatalogFinderItem[] = [];
  for (const raw of rawTreatments) {
    const trt = raw as Record<string, unknown>;
    const id = readString(trt.id);
    const title = readString(trt.title);
    const type = readString(trt.type);
    if (!id || !title) continue;

    items.push({
      key: id,
      id,
      type: "treatments",
      label: type ? `${type}: ${title}` : title,
      price: roundCurrency(readFiniteNumber(trt.price)),
      cart: [id],
      active: Boolean(trt.active),
      canBookOnline: Boolean(trt.canBookOnline),
      available: true,
      quantity: "",
      credit: 0,
      treatments: [],
      promoFrom: null,
      promoTo: null,
      disabled: false,
    });
  }
  return items;
}

function mapProductFinderItems(rawProducts: readonly unknown[]): DesktopCatalogFinderItem[] {
  const items: DesktopCatalogFinderItem[] = [];
  for (const raw of rawProducts) {
    const prod = raw as Record<string, unknown>;
    const id = readString(prod.id);
    const title = readString(prod.title);
    if (!id || !title) continue;

    items.push({
      key: id,
      id,
      type: "products",
      label: title,
      price: roundCurrency(readFiniteNumber(prod.price)),
      cart: [id],
      active: true,
      canBookOnline: false,
      available: Boolean(prod.available),
      quantity: readString(prod.quantity),
      credit: 0,
      treatments: [],
      promoFrom: null,
      promoTo: null,
      disabled: false,
    });
  }
  return items;
}

function compareFinderItems(a: DesktopCatalogFinderItem, b: DesktopCatalogFinderItem): number {
  const pa = FINDER_TYPE_PRIORITY[a.type];
  const pb = FINDER_TYPE_PRIORITY[b.type];
  if (pa !== pb) return pa - pb;
  if (a.type === "promotions" && b.type === "promotions") {
    return (b.promoFrom ?? 0) - (a.promoFrom ?? 0);
  }
  return a.label.localeCompare(b.label, "es");
}

/** Fetches non-deleted promotions, bonusCards, treatments, and products for the right Finder sidebar. */
export async function fetchDesktopCatalogFinder(
  db: Db,
  nowMs = Date.now(),
): Promise<DesktopCatalogFinderResponse> {
  const [rawPromotions, rawBonusCards, rawTreatments, rawProducts] = await Promise.all([
    db
      .collection("promotions")
      .find({ deleted: { $ne: true } })
      .toArray(),
    db
      .collection("bonusCards")
      .find({ deleted: { $ne: true } })
      .toArray(),
    db
      .collection("treatments")
      .find({ deleted: { $ne: true } })
      .toArray(),
    db
      .collection("products")
      .find({ deleted: { $ne: true } })
      .toArray(),
  ]);

  const itemPriceById = indexCatalogPrices(rawTreatments, rawProducts, rawBonusCards);
  const items = [
    ...mapPromotionFinderItems(rawPromotions, itemPriceById, nowMs),
    ...mapBonusCardFinderItems(rawBonusCards),
    ...mapTreatmentFinderItems(rawTreatments),
    ...mapProductFinderItems(rawProducts),
  ].sort(compareFinderItems);

  return desktopCatalogFinderResponseSchema.parse({ items });
}
