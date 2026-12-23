import {
  apiError,
  DESKTOP_REACTIVATE_SESSION_CODE,
  roundCurrency,
  sumCurrency,
  type ApiError,
  type DesktopBonusCompletePayInput,
  type DesktopBonusReactivateSessionInput,
  type DesktopBonusSessionMutationInput,
  type DesktopBonusUseCreditInput,
  type DesktopUser,
  type LegacyCenterId,
} from "@in-and-out/domain";
import { ObjectId, type Db } from "mongodb";
import { errAsync, ResultAsync } from "neverthrow";
import { constantTimeEqualUtf8 } from "../../security/constantTime.js";
import { fromMongoPromise } from "../../trpc/helpers.js";
import { getMadridDateParts } from "../booking.js";
import {
  buildMongoIdFilter,
  resolveActorCenterId,
  resolveEditableCenterList,
} from "./clientRecordQueries.js";

function bonusNotFoundError(): ApiError {
  return apiError({
    code: "NOT_FOUND",
    message: "Bono no encontrado",
    service: "desktop-clients",
  });
}

function isTreatmentTransaction(tx: unknown, treatmentId: string): boolean {
  return (
    tx !== null &&
    typeof tx === "object" &&
    (tx as Record<string, unknown>).treatmentId === treatmentId
  );
}

function findLastTreatmentTxIndex(transactions: readonly unknown[], treatmentId: string): number {
  for (let i = transactions.length - 1; i >= 0; i -= 1) {
    if (isTreatmentTransaction(transactions[i], treatmentId)) {
      return i;
    }
  }
  return -1;
}

function applyBonusSessionUsage(params: {
  db: Db;
  desktopUser: DesktopUser;
  input: DesktopBonusSessionMutationInput;
  nowMs: number;
  doc: unknown;
  editableCenters: readonly { id: LegacyCenterId }[];
}): ResultAsync<{ ok: true }, ApiError> {
  const { db, desktopUser, input, nowMs, doc, editableCenters } = params;
  if (!doc) return errAsync(bonusNotFoundError());

  const row = doc as Record<string, unknown>;
  const treatments = Array.isArray(row.treatments)
    ? row.treatments.filter((t): t is string => typeof t === "string")
    : [];
  const transactions = Array.isArray(row.transactions) ? [...row.transactions] : [];

  const totalForTreatment = treatments.filter((t) => t === input.treatmentId).length;
  const usedForTreatment = transactions.filter((tx) =>
    isTreatmentTransaction(tx, input.treatmentId),
  ).length;

  if (totalForTreatment === 0 || usedForTreatment >= totalForTreatment) {
    return errAsync(
      apiError({
        code: "BAD_REQUEST",
        message: "No quedan sesiones disponibles para este tratamiento",
        service: "desktop-clients",
      }),
    );
  }

  const centerId = resolveActorCenterId(desktopUser, editableCenters);
  transactions.push({ treatmentId: input.treatmentId, created: nowMs, centerId });
  const finished = transactions.length >= treatments.length;

  return fromMongoPromise(
    db
      .collection("bonus")
      .updateOne(buildMongoIdFilter(input.bonusId), { $set: { transactions, finished } })
      .then(() => ({ ok: true as const })),
    "Failed to update bonus session",
  );
}

/** Consumes one session of `treatmentId` on an active treatment bonus. */
export function useDesktopBonusSession(
  db: Db,
  desktopUser: DesktopUser,
  input: DesktopBonusSessionMutationInput,
  nowMs = Date.now(),
): ResultAsync<{ ok: true }, ApiError> {
  return fromMongoPromise(
    Promise.all([
      db.collection("bonus").findOne(buildMongoIdFilter(input.bonusId)),
      resolveEditableCenterList(db, desktopUser),
    ]),
    "Failed to load bonus",
  ).andThen(([doc, editableCenters]) =>
    applyBonusSessionUsage({ db, desktopUser, input, nowMs, doc, editableCenters }),
  );
}

function reactivateLoadedBonusSession(
  db: Db,
  doc: unknown,
  input: DesktopBonusReactivateSessionInput,
): ResultAsync<{ ok: true }, ApiError> {
  if (!doc) return errAsync(bonusNotFoundError());

  const row = doc as Record<string, unknown>;
  if (row.finished) {
    return errAsync(
      apiError({
        code: "BAD_REQUEST",
        message: "No se pueden reactivar sesiones en un bono acabado",
        service: "desktop-clients",
      }),
    );
  }

  const transactions = Array.isArray(row.transactions) ? [...row.transactions] : [];
  const removeIdx = findLastTreatmentTxIndex(transactions, input.treatmentId);
  if (removeIdx === -1) {
    return errAsync(
      apiError({
        code: "BAD_REQUEST",
        message: "No hay sesiones usadas para reactivar",
        service: "desktop-clients",
      }),
    );
  }

  transactions.splice(removeIdx, 1);
  return fromMongoPromise(
    db
      .collection("bonus")
      .updateOne(buildMongoIdFilter(input.bonusId), { $set: { transactions, finished: false } })
      .then(() => ({ ok: true as const })),
    "Failed to reactivate bonus session",
  );
}

/** Reactivates the most recently used session of `treatmentId` on a non-finished bonus. */
export function reactivateDesktopBonusSession(
  db: Db,
  input: DesktopBonusReactivateSessionInput,
): ResultAsync<{ ok: true }, ApiError> {
  if (!constantTimeEqualUtf8(input.code.trim(), DESKTOP_REACTIVATE_SESSION_CODE)) {
    return errAsync(
      apiError({
        code: "FORBIDDEN",
        message: "Código de reactivación incorrecto",
        service: "desktop-clients",
      }),
    );
  }

  return fromMongoPromise(
    db.collection("bonus").findOne(buildMongoIdFilter(input.bonusId)),
    "Failed to load bonus",
  ).andThen((doc) => reactivateLoadedBonusSession(db, doc, input));
}

function computeBonusRemainingCredit(credit: number, transactions: readonly unknown[]): number {
  const deltas = transactions.map((tx) =>
    tx && typeof tx === "object" && typeof (tx as Record<string, unknown>).amount === "number"
      ? Number((tx as Record<string, unknown>).amount)
      : 0,
  );
  return sumCurrency([credit, ...deltas]);
}

function applyBonusCreditUsage(params: {
  db: Db;
  desktopUser: DesktopUser;
  input: DesktopBonusUseCreditInput;
  nowMs: number;
  doc: unknown;
  editableCenters: readonly { id: LegacyCenterId }[];
}): ResultAsync<{ ok: true }, ApiError> {
  const { db, desktopUser, input, nowMs, doc, editableCenters } = params;
  if (!doc) return errAsync(bonusNotFoundError());

  const row = doc as Record<string, unknown>;
  const treatments = Array.isArray(row.treatments) ? row.treatments : [];
  if (treatments.length > 0 || row.finished) {
    return errAsync(
      apiError({
        code: "BAD_REQUEST",
        message: "Este bono no permite descuentos de crédito",
        service: "desktop-clients",
      }),
    );
  }

  const credit = typeof row.credit === "number" ? row.credit : 0;
  const transactions = Array.isArray(row.transactions) ? [...row.transactions] : [];
  const currentRest = computeBonusRemainingCredit(credit, transactions);
  const delta = -roundCurrency(input.amount);
  const centerId = resolveActorCenterId(desktopUser, editableCenters);

  transactions.push({ amount: delta, note: input.note.trim(), created: nowMs, centerId });
  const finished = roundCurrency(currentRest + delta) <= 0;

  return fromMongoPromise(
    db
      .collection("bonus")
      .updateOne(buildMongoIdFilter(input.bonusId), { $set: { transactions, finished } })
      .then(() => ({ ok: true as const })),
    "Failed to use bonus credit",
  );
}

/** Deducts credit from a credit bonus (`UTILIZAR BONO`). */
export function useDesktopBonusCredit(
  db: Db,
  desktopUser: DesktopUser,
  input: DesktopBonusUseCreditInput,
  nowMs = Date.now(),
): ResultAsync<{ ok: true }, ApiError> {
  return fromMongoPromise(
    Promise.all([
      db.collection("bonus").findOne(buildMongoIdFilter(input.bonusId)),
      resolveEditableCenterList(db, desktopUser),
    ]),
    "Failed to load credit bonus",
  ).andThen(([doc, editableCenters]) =>
    applyBonusCreditUsage({ db, desktopUser, input, nowMs, doc, editableCenters }),
  );
}

async function persistBonusPaymentWithRollback(params: {
  db: Db;
  bonusId: string;
  title: string;
  payed: number;
  existingTxId: string;
  clientIdRaw: unknown;
  centerId: LegacyCenterId;
  amount: number;
  type: DesktopBonusCompletePayInput["type"];
  nowMs: number;
}): Promise<{ ok: true }> {
  const { db, bonusId, title, payed, existingTxId, clientIdRaw, centerId, amount, type, nowMs } =
    params;
  const cashId = new ObjectId();

  await db.collection("cash").insertOne({
    _id: cashId,
    amount,
    clientId: clientIdRaw ?? "",
    date: nowMs,
    type,
    user: centerId,
    description: `PAGO PARTE BONO ${title}`,
    cart: [],
  });

  const nextTransactionId = existingTxId
    ? `${existingTxId},${cashId.toHexString()}`
    : cashId.toHexString();

  try {
    await db.collection("bonus").updateOne(buildMongoIdFilter(bonusId), {
      $set: { payed: roundCurrency(payed + amount), transactionId: nextTransactionId },
    });
  } catch (updateError) {
    // Compensating rollback (MongoDB 3.6 has no multi-document transactions)
    await db
      .collection("cash")
      .deleteOne({ _id: cashId })
      .catch(() => {});
    throw updateError;
  }

  return { ok: true as const };
}

/** Records a partial/final cash payment for an unpaid bonus (`TERMINAR DE PAGAR`). */
export function completeDesktopBonusPayment(
  db: Db,
  desktopUser: DesktopUser,
  input: DesktopBonusCompletePayInput,
  nowMs = Date.now(),
): ResultAsync<{ ok: true }, ApiError> {
  return fromMongoPromise(
    Promise.all([
      db.collection("bonus").findOne(buildMongoIdFilter(input.bonusId)),
      resolveEditableCenterList(db, desktopUser),
    ]),
    "Failed to load bonus",
  ).andThen(([doc, editableCenters]) => {
    if (!doc) return errAsync(bonusNotFoundError());
    const row = doc as Record<string, unknown>;
    return fromMongoPromise(
      persistBonusPaymentWithRollback({
        db,
        bonusId: input.bonusId,
        title: typeof row.title === "string" ? row.title : "Bono",
        payed: typeof row.payed === "number" ? row.payed : 0,
        existingTxId: typeof row.transactionId === "string" ? row.transactionId.trim() : "",
        clientIdRaw: row.clientId,
        centerId: resolveActorCenterId(desktopUser, editableCenters, input.centerId),
        amount: roundCurrency(input.amount),
        type: input.type,
        nowMs,
      }),
      "Failed to complete bonus payment",
    );
  });
}

async function removeBonusAndLinkedCash(
  db: Db,
  cashIds: readonly string[],
  bonusId: string,
): Promise<{ ok: true }> {
  for (const cashId of cashIds) {
    await db.collection("cash").deleteOne(buildMongoIdFilter(cashId));
  }
  await db.collection("bonus").deleteOne(buildMongoIdFilter(bonusId));
  return { ok: true as const };
}

/** Deletes a same-day unused bonus along with its linked `cash` records (`ELIMINAR BONO Y CAJA`). */
export function deleteDesktopBonusWithCash(
  db: Db,
  bonusId: string,
  nowMs = Date.now(),
): ResultAsync<{ ok: true }, ApiError> {
  return fromMongoPromise(
    db.collection("bonus").findOne(buildMongoIdFilter(bonusId)),
    "Failed to load bonus",
  ).andThen((doc) => {
    if (!doc) return errAsync(bonusNotFoundError());

    const row = doc as Record<string, unknown>;
    const transactions = Array.isArray(row.transactions) ? row.transactions : [];
    const created = typeof row.created === "number" ? row.created : 0;
    const transactionId = typeof row.transactionId === "string" ? row.transactionId.trim() : "";
    const todayStr = getMadridDateParts(nowMs).dateStr;
    const createdStr = created > 0 ? getMadridDateParts(created).dateStr : "";

    if (transactions.length > 0 || createdStr !== todayStr || !transactionId) {
      return errAsync(
        apiError({
          code: "FORBIDDEN",
          message: "Solo se puede eliminar un bono creado hoy sin usos y con caja asociada",
          service: "desktop-clients",
        }),
      );
    }

    const cashIds = transactionId
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    return fromMongoPromise(
      removeBonusAndLinkedCash(db, cashIds, bonusId),
      "Failed to delete bonus and linked cash entries",
    );
  });
}
