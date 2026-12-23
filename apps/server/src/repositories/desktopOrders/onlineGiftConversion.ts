import {
  roundCurrency,
  type ApiError,
  type DesktopConvertOnlineGiftInput,
  type DesktopConvertOnlineGiftResult,
} from "@in-and-out/domain";
import type { Db, ObjectId } from "mongodb";
import { err, ok, type Result, type ResultAsync } from "neverthrow";
import { fromMongoPromise } from "../../trpc/helpers.js";
import {
  asFiniteNumber,
  asIdString,
  asString,
  BONUS_CARD_ID_PREFIX,
  buildDesktopOrderError,
  buildMongoIdFilter,
  cloneOrderGifts,
  findOrderGiftById,
  isGiftUnused,
  isRecord,
  markGiftEntriesUsed,
  TREATMENT_ID_PREFIX,
} from "./orderDocument.js";

interface BonusCardCatalogEntry {
  price: number;
  credit: number;
  treatments: Array<{ id: string; quantity: number }>;
}

interface GiftConversionContext {
  inputOrderId: string;
  orderId: string;
  targetClientId: string;
  orderTimestamp: number;
  buyerId: string;
  gifts: unknown[];
  targetGift: Record<string, unknown>;
  unusedCartIds: string[];
  creditAmount: number;
  nowMs: number;
}

interface GiftConversionCatalog {
  bonusTitle: string;
  treatmentPriceById: Map<string, number>;
  bonusCardById: Map<string, BonusCardCatalogEntry>;
}

interface AggregatedGiftBonusTotals {
  allTreatments: string[];
  bonusCredit: number;
  cartPrice: number;
}

function extractUnusedCartIds(rawCart: unknown): string[] {
  if (!Array.isArray(rawCart)) return [];
  const unusedIds: string[] = [];
  for (const entry of rawCart) {
    if (!isRecord(entry) || entry.used) continue;
    if (typeof entry.id === "string" && entry.id.trim().length > 0) {
      unusedIds.push(entry.id);
    }
  }
  return unusedIds;
}

function extractUnusedPositiveCredit(gift: Record<string, unknown>): number {
  if (!isRecord(gift.credit) || gift.credit.used) return 0;
  const amount = asFiniteNumber(gift.credit.amount, 0);
  return amount > 0 ? roundCurrency(amount) : 0;
}

function resolveGiftConversionContext(params: {
  orderDoc: unknown;
  targetClientDoc: unknown;
  input: DesktopConvertOnlineGiftInput;
  nowMs: number;
}): Result<GiftConversionContext, ApiError> {
  const { orderDoc, targetClientDoc, input, nowMs } = params;
  if (!isRecord(orderDoc)) {
    return err(buildDesktopOrderError("NOT_FOUND", "Pedido no encontrado"));
  }
  if (!isRecord(targetClientDoc)) {
    return err(buildDesktopOrderError("NOT_FOUND", "Cliente destinatario no encontrado"));
  }

  const gifts = cloneOrderGifts(orderDoc.gifts);
  const targetGift = findOrderGiftById(gifts, input.giftId);
  if (!targetGift) {
    return err(buildDesktopOrderError("NOT_FOUND", "Regalo no encontrado"));
  }
  if (!isGiftUnused(targetGift)) {
    return err(buildDesktopOrderError("BAD_REQUEST", "Este regalo online ya fue utilizado"));
  }

  return ok({
    inputOrderId: input.orderId,
    orderId: asIdString(orderDoc._id),
    targetClientId: asIdString(targetClientDoc._id),
    orderTimestamp: asFiniteNumber(orderDoc.timestamp, nowMs),
    buyerId: asIdString(orderDoc.userId).trim(),
    gifts,
    targetGift,
    unusedCartIds: extractUnusedCartIds(targetGift.cart),
    creditAmount: extractUnusedPositiveCredit(targetGift),
    nowMs,
  });
}

function buildTreatmentPriceLookup(rawTreatments: unknown[]): Map<string, number> {
  const priceById = new Map<string, number>();
  for (const raw of rawTreatments) {
    if (!isRecord(raw) || typeof raw.id !== "string") continue;
    if (typeof raw.price === "number" && Number.isFinite(raw.price)) {
      priceById.set(raw.id, raw.price);
    }
  }
  return priceById;
}

function parseBonusCardTreatments(rawTreatments: unknown): Array<{ id: string; quantity: number }> {
  if (!Array.isArray(rawTreatments)) return [];
  const parsed: Array<{ id: string; quantity: number }> = [];
  for (const entry of rawTreatments) {
    if (!isRecord(entry) || typeof entry.id !== "string") continue;
    const quantity = typeof entry.quantity === "number" && entry.quantity > 0 ? entry.quantity : 1;
    parsed.push({ id: entry.id, quantity });
  }
  return parsed;
}

function buildBonusCardLookup(rawBonusCards: unknown[]): Map<string, BonusCardCatalogEntry> {
  const cardById = new Map<string, BonusCardCatalogEntry>();
  for (const raw of rawBonusCards) {
    if (!isRecord(raw) || typeof raw.id !== "string") continue;
    cardById.set(raw.id, {
      price: asFiniteNumber(raw.price, 0),
      credit: asFiniteNumber(raw.credit, 0),
      treatments: parseBonusCardTreatments(raw.treatments),
    });
  }
  return cardById;
}

function formatBuyerBonusTitle(buyerDoc: unknown): string {
  if (!isRecord(buyerDoc)) return "REGALO ONLINE";
  const buyerName = `${asString(buyerDoc.name)} ${asString(buyerDoc.surname)}`.trim();
  return buyerName ? `REGALO DESDE ${buyerName}` : "REGALO ONLINE";
}

async function fetchGiftConversionCatalog(
  db: Db,
  buyerId: string,
  unusedCartIds: string[],
): Promise<GiftConversionCatalog> {
  const treatmentIds = unusedCartIds.filter((id) => id.startsWith(TREATMENT_ID_PREFIX));
  const bonusCardIds = unusedCartIds.filter((id) => id.startsWith(BONUS_CARD_ID_PREFIX));

  const [buyerDoc, rawTreatments, rawBonusCards] = await Promise.all([
    buyerId
      ? db
          .collection("users")
          .findOne(buildMongoIdFilter(buyerId), { projection: { name: 1, surname: 1 } })
      : Promise.resolve(null),
    treatmentIds.length > 0
      ? db
          .collection("treatments")
          .find({ id: { $in: treatmentIds } }, { projection: { id: 1, price: 1 } })
          .toArray()
      : Promise.resolve([]),
    bonusCardIds.length > 0
      ? db
          .collection("bonusCards")
          .find(
            { id: { $in: bonusCardIds } },
            { projection: { id: 1, price: 1, credit: 1, treatments: 1 } },
          )
          .toArray()
      : Promise.resolve([]),
  ]);

  return {
    bonusTitle: formatBuyerBonusTitle(buyerDoc),
    treatmentPriceById: buildTreatmentPriceLookup(rawTreatments),
    bonusCardById: buildBonusCardLookup(rawBonusCards),
  };
}

function appendBonusCardTreatments(card: BonusCardCatalogEntry, destination: string[]): void {
  for (const treatment of card.treatments) {
    if (!treatment.id.startsWith(TREATMENT_ID_PREFIX)) continue;
    for (let index = 0; index < treatment.quantity; index += 1) {
      destination.push(treatment.id);
    }
  }
}

function aggregateGiftCartBonusTotals(
  unusedCartIds: string[],
  catalog: GiftConversionCatalog,
): AggregatedGiftBonusTotals {
  const directTreatments: string[] = [];
  const expandedBonusTreatments: string[] = [];
  let bonusCredit = 0;
  let cartPrice = 0;

  for (const itemId of unusedCartIds) {
    if (itemId.startsWith(TREATMENT_ID_PREFIX)) {
      directTreatments.push(itemId);
      cartPrice += catalog.treatmentPriceById.get(itemId) ?? 0;
      continue;
    }

    if (!itemId.startsWith(BONUS_CARD_ID_PREFIX)) continue;
    const card = catalog.bonusCardById.get(itemId);
    if (!card) continue;

    cartPrice += card.price;
    bonusCredit += card.credit;
    appendBonusCardTreatments(card, expandedBonusTreatments);
  }

  return {
    allTreatments: [...directTreatments, ...expandedBonusTreatments],
    bonusCredit: roundCurrency(bonusCredit),
    cartPrice: roundCurrency(cartPrice),
  };
}

function snapshotOrderGifts(gifts: unknown[]): unknown[] {
  return gifts.map((entry) => {
    if (!isRecord(entry)) return entry;
    const cart = Array.isArray(entry.cart)
      ? entry.cart.map((item) => (isRecord(item) ? { ...item } : item))
      : entry.cart;
    const credit = isRecord(entry.credit) ? { ...entry.credit } : entry.credit;
    return { ...entry, cart, credit };
  });
}

async function rollbackConvertedGiftBonuses(
  db: Db,
  orderId: string,
  previousGifts: unknown[],
  insertedBonusRawIds: unknown[],
): Promise<void> {
  // Compensating rollback (MongoDB 3.6 has no multi-document transactions)
  if (insertedBonusRawIds.length > 0) {
    await db
      .collection("bonus")
      .deleteMany({ _id: { $in: insertedBonusRawIds as ObjectId[] } })
      .catch(() => {});
  }
  await db
    .collection("orders")
    .updateOne(buildMongoIdFilter(orderId), { $set: { gifts: previousGifts } })
    .catch(() => {});
}

async function mintConvertedBonuses(params: {
  db: Db;
  context: GiftConversionContext;
  bonusTitle: string;
  totals: AggregatedGiftBonusTotals;
  previousGifts: unknown[];
}): Promise<string[]> {
  const { db, context, bonusTitle, totals, previousGifts } = params;
  const createdBonusIds: string[] = [];
  const insertedBonusRawIds: unknown[] = [];

  try {
    if (context.creditAmount > 0) {
      const inserted = await db.collection("bonus").insertOne({
        clientId: context.targetClientId,
        created: context.orderTimestamp,
        credit: context.creditAmount,
        payed: context.creditAmount,
        price: context.creditAmount,
        finished: false,
        title: `TARJETA ${bonusTitle}`,
        transactionId: context.orderId,
        transactions: [],
        treatments: [],
      });
      insertedBonusRawIds.push(inserted.insertedId);
      createdBonusIds.push(asIdString(inserted.insertedId));
    }

    if (totals.allTreatments.length > 0 || totals.bonusCredit > 0 || totals.cartPrice > 0) {
      const inserted = await db.collection("bonus").insertOne({
        clientId: context.targetClientId,
        created: context.orderTimestamp,
        credit: totals.bonusCredit,
        payed: totals.cartPrice,
        price: totals.cartPrice,
        finished: false,
        title: bonusTitle,
        transactionId: context.orderId,
        transactions: [],
        treatments: totals.allTreatments,
      });
      insertedBonusRawIds.push(inserted.insertedId);
      createdBonusIds.push(asIdString(inserted.insertedId));
    }
  } catch (insertError) {
    await rollbackConvertedGiftBonuses(
      db,
      context.inputOrderId,
      previousGifts,
      insertedBonusRawIds,
    );
    throw insertError;
  }

  return createdBonusIds;
}

async function executeGiftBonusConversion(
  db: Db,
  context: GiftConversionContext,
): Promise<DesktopConvertOnlineGiftResult> {
  const catalog = await fetchGiftConversionCatalog(db, context.buyerId, context.unusedCartIds);
  const totals = aggregateGiftCartBonusTotals(context.unusedCartIds, catalog);
  const previousGifts = snapshotOrderGifts(context.gifts);

  markGiftEntriesUsed(context.targetGift, context.nowMs);

  // Atomic guard: claim the unused gift on `orders` BEFORE minting bonus records to prevent double conversion.
  const claimRes = await db
    .collection("orders")
    .updateOne(
      { ...buildMongoIdFilter(context.inputOrderId), gifts: previousGifts },
      { $set: { gifts: context.gifts } },
    );
  if (claimRes.modifiedCount === 0) {
    throw new Error("El regalo ya fue convertido o modificado concurrentemente");
  }

  const createdBonusIds = await mintConvertedBonuses({
    db,
    context,
    bonusTitle: catalog.bonusTitle,
    totals,
    previousGifts,
  });

  return {
    ok: true,
    targetClientId: context.targetClientId,
    createdBonusIds,
  };
}

/**
 * Converts an unused online gift into active bonus(es) for a target client and marks the gift used.
 * Mirrors legacy `ConvertForClientButton`: creates a credit bonus card if `gift.credit.amount > 0`
 * and a treatment/bundle bonus if `gift.cart` contains treatments or bonus cards.
 */
export function convertDesktopOnlineGiftToClientBonus(
  db: Db,
  input: DesktopConvertOnlineGiftInput,
  nowMs = Date.now(),
): ResultAsync<DesktopConvertOnlineGiftResult, ApiError> {
  return fromMongoPromise(
    Promise.all([
      db.collection("orders").findOne(buildMongoIdFilter(input.orderId)),
      db.collection("users").findOne(buildMongoIdFilter(input.targetClientId)),
    ]),
    "Failed to load online gift or target client",
  )
    .andThen(([orderDoc, targetClientDoc]) =>
      resolveGiftConversionContext({ orderDoc, targetClientDoc, input, nowMs }),
    )
    .andThen((context) =>
      fromMongoPromise(
        executeGiftBonusConversion(db, context),
        "Failed to convert online gift into client bonus",
      ),
    );
}
