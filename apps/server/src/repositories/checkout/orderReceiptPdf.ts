import {
  centsToEur,
  checkoutOrderConfirmationSchema,
  trimChar,
  type CheckoutOrderConfirmation,
  type CheckoutSendToInput,
} from "@in-and-out/domain";
import type { Db, Document } from "mongodb";
import type { CreateOrderPdfInput, OrderPdfLineCategory } from "../../pdf/createOrderPdf.js";
import { fetchActiveBeautyParties } from "../beautyParties.js";
import { fetchActiveBonusCards, fetchAllNonDeletedTreatments } from "../bonuses.js";
import { fetchActivePhysicalCenters } from "../centers.js";
import { fetchActiveProducts } from "../products.js";

export interface ResolvedOrderItemTitle {
  id: string;
  title: string;
  quantity: number;
}

interface CartUsageBucket {
  quantity: number;
  usedCount: number;
}

interface ParsedOrderGiftRecord {
  id: string;
  index: number;
  name: string;
  amountEur: number;
  creditEur: number;
  treatmentsCount: number;
}

interface CatalogTitleEntry {
  id: string;
  title: string;
  translations?: { en?: { title?: string } };
}

function extractCartEntryId(entry: unknown): string {
  if (!entry || typeof entry !== "object" || !("id" in entry)) {
    return "";
  }
  return typeof entry.id === "string" ? entry.id.trim() : "";
}

function isCartEntryUsed(entry: unknown): boolean {
  return Boolean(entry && typeof entry === "object" && "used" in entry && entry.used === true);
}

function countOrderCartBuckets(orderDoc: Document): Map<string, CartUsageBucket> {
  const rawCart = Array.isArray(orderDoc.cart) ? orderDoc.cart : [];
  const buckets = new Map<string, CartUsageBucket>();

  for (const entry of rawCart) {
    const id = extractCartEntryId(entry);
    if (!id) continue;
    const bucket = buckets.get(id) ?? { quantity: 0, usedCount: 0 };
    bucket.quantity += 1;
    if (isCartEntryUsed(entry)) {
      bucket.usedCount += 1;
    }
    buckets.set(id, bucket);
  }

  return buckets;
}

function resolveLocalizedTitle(
  fallback: string,
  locale: "es" | "en",
  translations?: { en?: { title?: string } },
): string {
  const englishTitle = translations?.en?.title?.trim();
  return locale === "en" && englishTitle ? englishTitle : fallback;
}

function registerCatalogTitles(
  titleById: Map<string, string>,
  entries: readonly CatalogTitleEntry[],
  locale: "es" | "en",
): void {
  for (const entry of entries) {
    titleById.set(entry.id, resolveLocalizedTitle(entry.title, locale, entry.translations));
  }
}

async function loadCatalogTitleMap(db: Db, locale: "es" | "en"): Promise<Map<string, string>> {
  const [treatments, products, bonuses, parties] = await Promise.all([
    fetchAllNonDeletedTreatments(db),
    fetchActiveProducts(db),
    fetchActiveBonusCards(db),
    fetchActiveBeautyParties(db),
  ]);

  const titleById = new Map<string, string>();
  registerCatalogTitles(titleById, treatments, locale);
  registerCatalogTitles(titleById, products, locale);
  registerCatalogTitles(titleById, bonuses, locale);
  registerCatalogTitles(titleById, parties, locale);
  return titleById;
}

function parseOrderGiftRecord(
  rawGift: unknown,
  orderId: string,
  index: number,
): ParsedOrderGiftRecord {
  const gift = (rawGift && typeof rawGift === "object" ? rawGift : {}) as {
    id?: unknown;
    name?: unknown;
    amount?: unknown;
    cart?: unknown;
    credit?: { amount?: unknown };
  };

  return {
    id: typeof gift.id === "string" && gift.id ? gift.id : `${orderId}-${index}`,
    index,
    name: typeof gift.name === "string" ? gift.name : "",
    amountEur: typeof gift.amount === "number" ? gift.amount : 0,
    creditEur: typeof gift.credit?.amount === "number" ? gift.credit.amount : 0,
    treatmentsCount: Array.isArray(gift.cart) ? gift.cart.length : 0,
  };
}

function parseOrderGiftRecords(orderDoc: Document, orderId: string): ParsedOrderGiftRecord[] {
  const rawGifts = Array.isArray(orderDoc.gifts) ? orderDoc.gifts : [];
  return rawGifts.map((rawGift: unknown, index: number) =>
    parseOrderGiftRecord(rawGift, orderId, index),
  );
}

function extractOrderSendTo(orderDoc: Document): CheckoutSendToInput | undefined {
  return orderDoc.sendTo && typeof orderDoc.sendTo === "object"
    ? (orderDoc.sendTo as CheckoutSendToInput)
    : undefined;
}

function classifyOrderLineCategory(id: string): OrderPdfLineCategory {
  if (id.startsWith("PRD-")) return "product";
  if (id.startsWith("TAR-")) return "bonus";
  if (id.startsWith("BEA-")) return "beautyParty";
  return "treatment";
}

export function sanitizePdfAttachmentName(rawName: string): string {
  const clean = trimChar(
    rawName
      .normalize("NFD")
      .replace(/\p{Diacritic}/gu, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-"),
    "-",
  );
  return clean ? `regalo-${clean}.pdf` : "tarjeta-regalo.pdf";
}

/** Resolves total paid in EUR from an `orders` document (stored in integer cents). */
export function resolveOrderTotalEur(orderDoc: Document): number {
  const raw =
    typeof orderDoc.amount === "number" && Number.isFinite(orderDoc.amount) ? orderDoc.amount : 0;
  if (raw <= 0) return 0;
  return centsToEur(raw);
}

export async function resolveOrderItemTitles(
  db: Db,
  orderDoc: Document,
): Promise<ResolvedOrderItemTitle[]> {
  const buckets = countOrderCartBuckets(orderDoc);
  if (buckets.size === 0) return [];

  const titleById = await loadCatalogTitleMap(db, "es");
  return Array.from(buckets.entries()).map(([id, bucket]) => ({
    id,
    title: titleById.get(id) ?? id,
    quantity: bucket.quantity,
  }));
}

export function mapOrderToConfirmation(
  orderDoc: Document,
  items: ResolvedOrderItemTitle[],
  receiptToken?: string,
): CheckoutOrderConfirmation {
  const orderId = String(orderDoc._id);
  const gifts = parseOrderGiftRecords(orderDoc, orderId);
  const sendTo = extractOrderSendTo(orderDoc);

  return checkoutOrderConfirmationSchema.parse({
    orderId,
    amountCents: typeof orderDoc.amount === "number" ? orderDoc.amount : 0,
    currency: "EUR",
    payed: Boolean(orderDoc.payed),
    email: typeof orderDoc.email === "string" ? orderDoc.email : "",
    created: typeof orderDoc.created === "string" ? orderDoc.created : "",
    timestamp: typeof orderDoc.timestamp === "number" ? orderDoc.timestamp : 0,
    hasProducts: items.some((item) => item.id.startsWith("PRD-")),
    ...(sendTo ? { sendTo } : {}),
    items,
    gifts,
    ...(receiptToken ? { receiptToken } : {}),
  });
}

/** Builds a structured bilingual payload to render an order receipt PDF from MongoDB. */
export async function buildOrderPdfPayloadFromDoc(
  db: Db,
  orderDoc: Document,
  options: {
    locale: "es" | "en";
    webOrigin: string;
    totalEurOverride?: number;
    logger?: { warn: (obj: Record<string, unknown>, msg: string) => void };
  },
): Promise<CreateOrderPdfInput> {
  const orderId = String(orderDoc._id);
  const buckets = countOrderCartBuckets(orderDoc);

  const [titleById, centers] = await Promise.all([
    loadCatalogTitleMap(db, options.locale),
    fetchActivePhysicalCenters(db).catch((err: unknown) => {
      options.logger?.warn(
        { err, orderId },
        "Failed to load active physical centers for order PDF",
      );
      return [];
    }),
  ]);

  const items = Array.from(buckets.entries()).map(([id, bucket]) => ({
    id,
    title: titleById.get(id) ?? id,
    category: classifyOrderLineCategory(id),
    quantity: bucket.quantity,
    used: bucket.usedCount >= bucket.quantity && bucket.quantity > 0,
  }));

  const gifts = parseOrderGiftRecords(orderDoc, orderId).map((gift) => ({
    id: gift.id,
    name: gift.name,
    amountEur: gift.amountEur,
    creditEur: gift.creditEur,
    treatmentsCount: gift.treatmentsCount,
  }));
  const sendTo = extractOrderSendTo(orderDoc);

  return {
    orderId,
    email: typeof orderDoc.email === "string" ? orderDoc.email : "",
    totalEur: options.totalEurOverride ?? resolveOrderTotalEur(orderDoc),
    payed: Boolean(orderDoc.payed),
    timestamp: typeof orderDoc.timestamp === "number" ? orderDoc.timestamp : 0,
    locale: options.locale,
    siteOrigin: options.webOrigin,
    items,
    gifts,
    ...(sendTo ? { sendTo } : {}),
    centers: centers.map((center) => ({
      label: center.label,
      address: center.address,
      phone: center.phone,
    })),
  };
}
