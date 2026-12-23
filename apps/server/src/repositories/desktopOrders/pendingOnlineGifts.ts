import {
  DESKTOP_BUY_EXPIRATION_MS,
  desktopPendingOnlineGiftSchema,
  roundCurrency,
  type ApiError,
  type DesktopPendingGiftItem,
  type DesktopPendingOnlineGift,
  type DesktopPendingProductOrderClient,
  type DesktopUseOnlineGiftInput,
} from "@in-and-out/domain";
import type { Db } from "mongodb";
import { errAsync, type ResultAsync } from "neverthrow";
import { fromMongoPromise } from "../../trpc/helpers.js";
import {
  asFiniteNumber,
  asIdString,
  asString,
  BONUS_CARD_ID_PREFIX,
  buildDesktopOrderError,
  buildMongoIdFilter,
  cloneOrderGifts,
  fetchClientLookupByIds,
  findOrderGiftById,
  isGiftUnused,
  isRecord,
  markGiftEntriesUsed,
  TREATMENT_ID_PREFIX,
} from "./orderDocument.js";

interface CandidateOnlineGift {
  orderId: string;
  buyerId: string;
  timestamp: number;
  gift: Record<string, unknown>;
}

interface GiftCatalogLookups {
  buyerById: Map<string, DesktopPendingProductOrderClient>;
  treatmentById: Map<string, { title: string; type: string }>;
  bonusCardTitleById: Map<string, string>;
}

interface PendingGiftCollection {
  buyerIds: Set<string>;
  treatmentIds: Set<string>;
  bonusCardIds: Set<string>;
  candidates: CandidateOnlineGift[];
}

function collectGiftCartCatalogIds(
  rawCart: unknown,
  treatmentIds: Set<string>,
  bonusCardIds: Set<string>,
): void {
  if (!Array.isArray(rawCart)) return;
  for (const entry of rawCart) {
    if (!isRecord(entry) || typeof entry.id !== "string") continue;
    if (entry.id.startsWith(TREATMENT_ID_PREFIX)) treatmentIds.add(entry.id);
    if (entry.id.startsWith(BONUS_CARD_ID_PREFIX)) bonusCardIds.add(entry.id);
  }
}

function collectOrderPendingGifts(rawOrder: unknown, collected: PendingGiftCollection): void {
  if (!isRecord(rawOrder)) return;
  const orderId = asIdString(rawOrder._id);
  if (!orderId) return;

  const buyerId = asIdString(rawOrder.userId).trim();
  const timestamp = asFiniteNumber(rawOrder.timestamp, 0);
  const gifts = Array.isArray(rawOrder.gifts) ? rawOrder.gifts : [];

  for (const rawGift of gifts) {
    if (!isRecord(rawGift)) continue;
    if (typeof rawGift.id !== "string" || !rawGift.id.trim()) continue;
    if (!isGiftUnused(rawGift)) continue;

    if (buyerId) collected.buyerIds.add(buyerId);
    collectGiftCartCatalogIds(rawGift.cart, collected.treatmentIds, collected.bonusCardIds);
    collected.candidates.push({ orderId, buyerId, timestamp, gift: rawGift });
  }
}

async function fetchTreatmentSummaryByIds(
  db: Db,
  treatmentIds: Set<string>,
): Promise<Map<string, { title: string; type: string }>> {
  if (treatmentIds.size === 0) return new Map();

  const rawTreatments = await db
    .collection("treatments")
    .find({ id: { $in: Array.from(treatmentIds) } }, { projection: { id: 1, title: 1, type: 1 } })
    .toArray();

  const treatmentById = new Map<string, { title: string; type: string }>();
  for (const raw of rawTreatments) {
    if (!isRecord(raw) || typeof raw.id !== "string") continue;
    treatmentById.set(raw.id, {
      title: asString(raw.title, raw.id),
      type: asString(raw.type),
    });
  }
  return treatmentById;
}

async function fetchBonusCardTitlesByIds(
  db: Db,
  bonusCardIds: Set<string>,
): Promise<Map<string, string>> {
  if (bonusCardIds.size === 0) return new Map();

  const rawBonusCards = await db
    .collection("bonusCards")
    .find({ id: { $in: Array.from(bonusCardIds) } }, { projection: { id: 1, title: 1 } })
    .toArray();

  const titleById = new Map<string, string>();
  for (const raw of rawBonusCards) {
    if (!isRecord(raw) || typeof raw.id !== "string") continue;
    titleById.set(raw.id, asString(raw.title, raw.id));
  }
  return titleById;
}

function summarizeGiftCart(rawCart: unknown): {
  cartIds: string[];
  groupedCounts: Map<string, number>;
} {
  const cartIds: string[] = [];
  const groupedCounts = new Map<string, number>();

  if (!Array.isArray(rawCart)) return { cartIds, groupedCounts };

  for (const entry of rawCart) {
    if (!isRecord(entry) || typeof entry.id !== "string" || !entry.id.trim()) continue;
    cartIds.push(entry.id);
    if (!entry.used) {
      groupedCounts.set(entry.id, (groupedCounts.get(entry.id) ?? 0) + 1);
    }
  }
  return { cartIds, groupedCounts };
}

function resolvePendingGiftItem(
  itemId: string,
  count: number,
  lookups: GiftCatalogLookups,
): DesktopPendingGiftItem {
  const treatment = lookups.treatmentById.get(itemId);
  if (treatment) {
    return {
      id: itemId,
      title: treatment.title,
      type: treatment.type,
      kind: "treatment",
      count,
    };
  }

  const bonusTitle = lookups.bonusCardTitleById.get(itemId);
  if (bonusTitle !== undefined) {
    return {
      id: itemId,
      title: bonusTitle,
      type: "",
      kind: "bonusCard",
      count,
    };
  }

  return {
    id: itemId,
    title: itemId,
    type: "",
    kind: "unknown",
    count,
  };
}

function extractUnusedCreditEur(gift: Record<string, unknown>): number {
  if (!isRecord(gift.credit) || gift.credit.used) return 0;
  return roundCurrency(asFiniteNumber(gift.credit.amount, 0));
}

function buildPendingOnlineGift(
  candidate: CandidateOnlineGift,
  lookups: GiftCatalogLookups,
  nowMs: number,
): DesktopPendingOnlineGift {
  const { orderId, buyerId, timestamp, gift } = candidate;
  const { cartIds, groupedCounts } = summarizeGiftCart(gift.cart);
  const items = Array.from(groupedCounts.entries()).map(([itemId, count]) =>
    resolvePendingGiftItem(itemId, count, lookups),
  );
  const expired = timestamp > 0 && nowMs - timestamp > DESKTOP_BUY_EXPIRATION_MS;

  return desktopPendingOnlineGiftSchema.parse({
    giftId: String(gift.id),
    orderId,
    timestamp,
    expired,
    recipientName: asString(gift.name),
    amountEur: roundCurrency(asFiniteNumber(gift.amount, 0)),
    creditAmountEur: extractUnusedCreditEur(gift),
    buyer: buyerId ? (lookups.buyerById.get(buyerId) ?? null) : null,
    cartIds,
    items,
  });
}

async function loadDesktopPendingOnlineGifts(
  db: Db,
  nowMs: number,
): Promise<DesktopPendingOnlineGift[]> {
  const rawOrders = await db
    .collection("orders")
    .find({
      payed: true,
      "gifts.0": { $exists: true },
    })
    .sort({ timestamp: -1 })
    .toArray();

  if (rawOrders.length === 0) return [];

  const collected: PendingGiftCollection = {
    buyerIds: new Set<string>(),
    treatmentIds: new Set<string>(),
    bonusCardIds: new Set<string>(),
    candidates: [],
  };
  for (const rawOrder of rawOrders) {
    collectOrderPendingGifts(rawOrder, collected);
  }

  if (collected.candidates.length === 0) return [];

  const [buyerById, treatmentById, bonusCardTitleById] = await Promise.all([
    fetchClientLookupByIds(db, collected.buyerIds),
    fetchTreatmentSummaryByIds(db, collected.treatmentIds),
    fetchBonusCardTitlesByIds(db, collected.bonusCardIds),
  ]);
  const lookups: GiftCatalogLookups = { buyerById, treatmentById, bonusCardTitleById };

  return collected.candidates.map((candidate) => buildPendingOnlineGift(candidate, lookups, nowMs));
}

/**
 * Fetches unused online gifts from paid orders, sorted from newest to oldest.
 */
export function fetchDesktopPendingOnlineGifts(
  db: Db,
  nowMs = Date.now(),
): ResultAsync<DesktopPendingOnlineGift[], ApiError> {
  return fromMongoPromise(
    loadDesktopPendingOnlineGifts(db, nowMs),
    "Failed to load pending online gifts",
  );
}

/** Marks an online gift (all cart items and credit) as used. */
export function markDesktopOnlineGiftUsed(
  db: Db,
  input: DesktopUseOnlineGiftInput,
  nowMs = Date.now(),
): ResultAsync<{ ok: true }, ApiError> {
  return fromMongoPromise(
    db.collection("orders").findOne(buildMongoIdFilter(input.orderId)),
    "Failed to load online order",
  ).andThen((doc) => {
    if (!isRecord(doc)) {
      return errAsync(buildDesktopOrderError("NOT_FOUND", "Pedido no encontrado"));
    }

    const gifts = cloneOrderGifts(doc.gifts);
    const target = findOrderGiftById(gifts, input.giftId);
    if (!target) {
      return errAsync(buildDesktopOrderError("NOT_FOUND", "Regalo no encontrado"));
    }
    if (!isGiftUnused(target)) {
      return errAsync(buildDesktopOrderError("BAD_REQUEST", "Este regalo online ya fue utilizado"));
    }

    markGiftEntriesUsed(target, nowMs);

    return fromMongoPromise(
      db
        .collection("orders")
        .updateOne(buildMongoIdFilter(input.orderId), { $set: { gifts } })
        .then(() => ({ ok: true as const })),
      "Failed to mark online gift as used",
    );
  });
}
