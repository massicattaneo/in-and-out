import {
  apiError,
  roundCurrency,
  type ApiError,
  type DesktopClientPurchaseCartInput,
  type DesktopClientSellBonusInput,
  type DesktopUser,
  type LegacyCenterId,
} from "@in-and-out/domain";
import { ObjectId, type Db } from "mongodb";
import { errAsync, ResultAsync } from "neverthrow";
import { fromMongoPromise } from "../../trpc/helpers.js";
import {
  asIdString,
  buildMongoIdFilter,
  resolveActorCenterId,
  resolveEditableCenterList,
} from "./clientRecordQueries.js";

function clientNotFoundError(): ApiError {
  return apiError({
    code: "NOT_FOUND",
    message: "Cliente no encontrado",
    service: "desktop-clients",
  });
}

/** Completes a treatment/product cart purchase for a client (`CONFIRMA COMPRA`). */
export function purchaseDesktopClientCart(
  db: Db,
  desktopUser: DesktopUser,
  input: DesktopClientPurchaseCartInput,
  nowMs = Date.now(),
): ResultAsync<{ ok: true }, ApiError> {
  return fromMongoPromise(
    Promise.all([
      db.collection("users").findOne(buildMongoIdFilter(input.clientId)),
      resolveEditableCenterList(db, desktopUser),
    ]),
    "Failed to verify client",
  ).andThen(([clientDoc, editableCenters]) => {
    if (!clientDoc) return errAsync(clientNotFoundError());

    const resolvedClientId = (clientDoc as Record<string, unknown>)._id ?? input.clientId;
    const centerId = resolveActorCenterId(desktopUser, editableCenters, input.centerId);
    const amount = roundCurrency(input.amount);

    return fromMongoPromise(
      db
        .collection("cash")
        .insertOne({
          _id: new ObjectId(),
          amount,
          clientId: resolvedClientId,
          date: nowMs,
          type: input.type,
          user: centerId,
          description: `${input.description.trim()} (${amount.toFixed(2)} Euro)`,
          cart: input.cart,
        })
        .then(() => ({ ok: true as const })),
      "Failed to record cart purchase",
    );
  });
}

async function insertBonusSaleRecords(params: {
  db: Db;
  resolvedClientId: unknown;
  centerId: LegacyCenterId;
  input: DesktopClientSellBonusInput;
  nowMs: number;
}): Promise<{ ok: true }> {
  const { db, resolvedClientId, centerId, input, nowMs } = params;
  const amount = roundCurrency(input.amount);
  const price = roundCurrency(input.price);
  const credit = roundCurrency(input.credit);
  const cashId = new ObjectId();

  await db.collection("cash").insertOne({
    _id: cashId,
    amount,
    clientId: resolvedClientId,
    date: nowMs,
    type: input.type,
    user: centerId,
    description: input.cashDescription.trim(),
    cart: input.cart,
  });

  await db.collection("bonus").insertOne({
    _id: new ObjectId(),
    clientId: asIdString(resolvedClientId) || input.clientId,
    created: nowMs,
    credit,
    payed: amount,
    price,
    finished: false,
    title: input.title.trim(),
    transactionId: cashId.toHexString(),
    transactions: [],
    treatments: credit > 0 ? [] : input.treatments,
  });

  return { ok: true as const };
}

/** Sells a bonus card, credit gift card, custom bonus, or promotion bonus to a client. */
export function sellDesktopClientBonus(
  db: Db,
  desktopUser: DesktopUser,
  input: DesktopClientSellBonusInput,
  nowMs = Date.now(),
): ResultAsync<{ ok: true }, ApiError> {
  return fromMongoPromise(
    Promise.all([
      db.collection("users").findOne(buildMongoIdFilter(input.clientId)),
      resolveEditableCenterList(db, desktopUser),
    ]),
    "Failed to verify client",
  ).andThen(([clientDoc, editableCenters]) => {
    if (!clientDoc) return errAsync(clientNotFoundError());

    const resolvedClientId = (clientDoc as Record<string, unknown>)._id ?? input.clientId;
    const centerId = resolveActorCenterId(desktopUser, editableCenters, input.centerId);

    return fromMongoPromise(
      insertBonusSaleRecords({ db, resolvedClientId, centerId, input, nowMs }),
      "Failed to sell client bonus",
    );
  });
}
