import {
  apiError,
  publicBonusSchema,
  type ApiError,
  type DesktopOrderCartItemActionInput,
  type DesktopOrderGiftToClientInput,
  type DesktopOrderTreatmentActionInput,
} from "@in-and-out/domain";
import { calculateBonusBundlePricing } from "@in-and-out/domain/pricing";
import { ObjectId, type Db } from "mongodb";
import { errAsync, ResultAsync } from "neverthrow";
import { fromMongoPromise } from "../../trpc/helpers.js";
import {
  asIdString,
  buildMongoIdFilter,
  cloneOrderCart,
  expandBonusCardTreatments,
  readFiniteNumber,
  readString,
} from "./clientRecordQueries.js";
import { isUnusedOrderTreatment, orderNotFoundError } from "./orderFulfillment.js";

function markUnusedCartTreatments(cart: unknown[], treatmentId: string, nowMs: number): number {
  let count = 0;
  for (const entry of cart) {
    if (!isUnusedOrderTreatment(entry, treatmentId)) continue;
    (entry as Record<string, unknown>).used = true;
    (entry as Record<string, unknown>).timestamp = nowMs;
    count += 1;
  }
  return count;
}

async function persistOrderCartAndBonus(
  db: Db,
  orderId: string,
  cart: unknown[],
  bonusDoc: Record<string, unknown>,
): Promise<void> {
  await db.collection("orders").updateOne(buildMongoIdFilter(orderId), { $set: { cart } });
  await db.collection("bonus").insertOne(bonusDoc);
}

function convertLoadedOrderTreatments(params: {
  db: Db;
  doc: unknown;
  rawTreatment: unknown;
  rawBonusCards: readonly unknown[];
  input: DesktopOrderTreatmentActionInput;
  nowMs: number;
}): ResultAsync<{ ok: true }, ApiError> {
  const { db, doc, rawTreatment, rawBonusCards, input, nowMs } = params;
  if (!doc) return errAsync(orderNotFoundError());

  const row = doc as Record<string, unknown>;
  const cart = cloneOrderCart(row.cart);
  const count = markUnusedCartTreatments(cart, input.treatmentId, nowMs);
  if (count === 0) {
    return errAsync(
      apiError({
        code: "BAD_REQUEST",
        message: "No hay tratamientos pendientes para convertir",
        service: "desktop-clients",
      }),
    );
  }

  const treatment = rawTreatment as Record<string, unknown> | null;
  const title = typeof treatment?.title === "string" ? treatment.title : input.treatmentId;
  const unitPrice = readFiniteNumber(treatment?.price);
  const activeBundles = rawBonusCards
    .map((b) => publicBonusSchema.safeParse(b))
    .filter((p) => p.success)
    .map((p) => p.data);
  const pricing = calculateBonusBundlePricing(
    [{ id: input.treatmentId, unitPrice, quantity: count }],
    activeBundles,
  );

  const bonusDoc = {
    _id: new ObjectId(),
    clientId: asIdString(row.userId),
    created: readFiniteNumber(row.timestamp, nowMs),
    price: pricing.finalTotal,
    credit: 0,
    payed: pricing.finalTotal,
    finished: false,
    title: `${count} ${title}`,
    transactionId: "",
    orderId: asIdString(row._id) || input.orderId,
    transactions: [],
    treatments: new Array<string>(count).fill(input.treatmentId),
  };

  return fromMongoPromise(
    persistOrderCartAndBonus(db, input.orderId, cart, bonusDoc).then(() => ({ ok: true as const })),
    "Failed to convert online treatments to bonus",
  );
}

/** Converts multiple unused treatment items in an online order into a client bonus (`CONVERTIR EN BONO`). */
export function convertDesktopOrderTreatmentsToBonus(
  db: Db,
  input: DesktopOrderTreatmentActionInput,
  nowMs = Date.now(),
): ResultAsync<{ ok: true }, ApiError> {
  return fromMongoPromise(
    Promise.all([
      db.collection("orders").findOne(buildMongoIdFilter(input.orderId)),
      db.collection("treatments").findOne({ id: input.treatmentId }),
      db
        .collection("bonusCards")
        .find({ deleted: { $ne: true } })
        .toArray(),
    ]),
    "Failed to load online order",
  ).andThen(([doc, rawTreatment, rawBonusCards]) =>
    convertLoadedOrderTreatments({ db, doc, rawTreatment, rawBonusCards, input, nowMs }),
  );
}

function resolveUnusedBonusCardEntry(params: {
  row: Record<string, unknown>;
  cartIndex: number;
  rawBonusCards: readonly unknown[];
  invalidEntryMessage: string;
  missingCardMessage: string;
}):
  | { error: ApiError }
  | { cart: unknown[]; entry: Record<string, unknown>; bonusCard: Record<string, unknown> } {
  const { row, cartIndex, rawBonusCards, invalidEntryMessage, missingCardMessage } = params;
  const cart = cloneOrderCart(row.cart);
  const entry = cart[cartIndex] as Record<string, unknown> | undefined;
  if (!entry || entry.used || typeof entry.id !== "string") {
    return {
      error: apiError({
        code: "BAD_REQUEST",
        message: invalidEntryMessage,
        service: "desktop-clients",
      }),
    };
  }

  const bonusCard = (rawBonusCards as Record<string, unknown>[]).find((b) => b.id === entry.id);
  if (!bonusCard) {
    return {
      error: apiError({
        code: "NOT_FOUND",
        message: missingCardMessage,
        service: "desktop-clients",
      }),
    };
  }

  return { cart, entry, bonusCard };
}

function convertLoadedOrderBonusCard(params: {
  db: Db;
  doc: unknown;
  rawBonusCards: readonly unknown[];
  input: DesktopOrderCartItemActionInput;
  nowMs: number;
}): ResultAsync<{ ok: true }, ApiError> {
  const { db, doc, rawBonusCards, input, nowMs } = params;
  if (!doc) return errAsync(orderNotFoundError());

  const row = doc as Record<string, unknown>;
  const resolved = resolveUnusedBonusCardEntry({
    row,
    cartIndex: input.cartIndex,
    rawBonusCards,
    invalidEntryMessage: "Este bono online ya fue utilizado o no existe",
    missingCardMessage: "Tarjeta bono no encontrada",
  });
  if ("error" in resolved) return errAsync(resolved.error);

  const { cart, entry, bonusCard } = resolved;
  entry.used = true;
  entry.timestamp = nowMs;

  const credit = typeof bonusCard.credit === "number" ? bonusCard.credit : 0;
  const price = typeof bonusCard.price === "number" ? bonusCard.price : 0;
  const title = typeof bonusCard.title === "string" ? bonusCard.title : readString(entry.id);

  const bonusDoc = {
    _id: new ObjectId(),
    clientId: asIdString(row.userId),
    created: readFiniteNumber(row.timestamp, nowMs),
    price,
    credit,
    payed: price,
    finished: false,
    title,
    transactionId: "",
    orderId: asIdString(row._id) || input.orderId,
    transactions: [],
    treatments: credit > 0 ? [] : expandBonusCardTreatments(bonusCard.treatments),
  };

  return fromMongoPromise(
    persistOrderCartAndBonus(db, input.orderId, cart, bonusDoc).then(() => ({ ok: true as const })),
    "Failed to convert online bonus card",
  );
}

/** Converts a bonus card item in an online order into an active client bonus (`CONVERTIR EN BONO`). */
export function convertDesktopOrderBonusCard(
  db: Db,
  input: DesktopOrderCartItemActionInput,
  nowMs = Date.now(),
): ResultAsync<{ ok: true }, ApiError> {
  return fromMongoPromise(
    Promise.all([
      db.collection("orders").findOne(buildMongoIdFilter(input.orderId)),
      db.collection("bonusCards").find({}).toArray(),
    ]),
    "Failed to load online order",
  ).andThen(([doc, rawBonusCards]) =>
    convertLoadedOrderBonusCard({ db, doc, rawBonusCards, input, nowMs }),
  );
}

async function resolveBuyerGiftBonusTitle(
  db: Db,
  buyerId: string,
  credit: number,
): Promise<string> {
  const buyerDoc = buyerId
    ? ((await db.collection("users").findOne(buildMongoIdFilter(buyerId))) as Record<
        string,
        unknown
      > | null)
    : null;
  const buyerName = [readString(buyerDoc?.name).trim(), readString(buyerDoc?.surname).trim()]
    .filter(Boolean)
    .join(" ");
  const bonusTitle = `REGALO DESDE ${buyerName || "CLIENTE"}`;
  return credit > 0 ? `TARJETA ${bonusTitle}` : bonusTitle;
}

function giftLoadedOrderItem(params: {
  db: Db;
  orderDoc: unknown;
  targetDoc: unknown;
  rawBonusCards: readonly unknown[];
  input: DesktopOrderGiftToClientInput;
  nowMs: number;
}): ResultAsync<{ recipientClientId: string }, ApiError> {
  const { db, orderDoc, targetDoc, rawBonusCards, input, nowMs } = params;
  if (!orderDoc) return errAsync(orderNotFoundError());
  if (!targetDoc) {
    return errAsync(
      apiError({
        code: "NOT_FOUND",
        message: "Cliente destinatario no encontrado",
        service: "desktop-clients",
      }),
    );
  }

  const row = orderDoc as Record<string, unknown>;
  const resolved = resolveUnusedBonusCardEntry({
    row,
    cartIndex: input.cartIndex,
    rawBonusCards,
    invalidEntryMessage: "El artículo ya fue utilizado o no existe",
    missingCardMessage: "Bono no encontrado",
  });
  if ("error" in resolved) return errAsync(resolved.error);

  const { cart, entry, bonusCard } = resolved;
  entry.used = true;
  entry.timestamp = nowMs;

  const buyerId = asIdString(row.userId);
  const recipientId =
    asIdString((targetDoc as Record<string, unknown>)._id) || input.targetClientId;
  const credit = typeof bonusCard.credit === "number" ? bonusCard.credit : 0;
  const price = typeof bonusCard.price === "number" ? bonusCard.price : 0;
  const orderIdStr = asIdString(row._id) || input.orderId;

  return fromMongoPromise(
    (async () => {
      const title = await resolveBuyerGiftBonusTitle(db, buyerId, credit);
      await persistOrderCartAndBonus(db, input.orderId, cart, {
        _id: new ObjectId(),
        clientId: recipientId,
        created: readFiniteNumber(row.timestamp, nowMs),
        price,
        credit,
        payed: price,
        finished: false,
        title,
        transactionId: orderIdStr,
        orderId: orderIdStr,
        transactions: [],
        treatments: credit > 0 ? [] : expandBonusCardTreatments(bonusCard.treatments),
      });
      return { recipientClientId: recipientId };
    })(),
    "Failed to gift online bonus to client",
  );
}

/** Converts an online bonus item as a gift for another client (`REGALAR A CLIENTE`). */
export function giftDesktopOrderItemToClient(
  db: Db,
  input: DesktopOrderGiftToClientInput,
  nowMs = Date.now(),
): ResultAsync<{ recipientClientId: string }, ApiError> {
  return fromMongoPromise(
    Promise.all([
      db.collection("orders").findOne(buildMongoIdFilter(input.orderId)),
      db.collection("users").findOne(buildMongoIdFilter(input.targetClientId)),
      db.collection("bonusCards").find({}).toArray(),
    ]),
    "Failed to load order gift transfer data",
  ).andThen(([orderDoc, targetDoc, rawBonusCards]) =>
    giftLoadedOrderItem({ db, orderDoc, targetDoc, rawBonusCards, input, nowMs }),
  );
}
