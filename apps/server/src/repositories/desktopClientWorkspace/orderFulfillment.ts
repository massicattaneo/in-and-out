import {
  apiError,
  type ApiError,
  type DesktopOrderCartItemActionInput,
  type DesktopOrderTreatmentActionInput,
} from "@in-and-out/domain";
import type { Db } from "mongodb";
import { errAsync, ResultAsync } from "neverthrow";
import { fromMongoPromise } from "../../trpc/helpers.js";
import { buildMongoIdFilter, cloneOrderCart } from "./clientRecordQueries.js";

export function orderNotFoundError(): ApiError {
  return apiError({
    code: "NOT_FOUND",
    message: "Pedido no encontrado",
    service: "desktop-clients",
  });
}

export function isUnusedOrderTreatment(entry: unknown, treatmentId: string): boolean {
  return (
    entry !== null &&
    typeof entry === "object" &&
    (entry as Record<string, unknown>).id === treatmentId &&
    !(entry as Record<string, unknown>).used
  );
}

function consumeLoadedOrderTreatment(
  db: Db,
  doc: unknown,
  input: DesktopOrderTreatmentActionInput,
  nowMs: number,
): ResultAsync<{ ok: true }, ApiError> {
  if (!doc) return errAsync(orderNotFoundError());

  const cart = cloneOrderCart((doc as Record<string, unknown>).cart);
  const target = cart.find((c) => isUnusedOrderTreatment(c, input.treatmentId)) as
    Record<string, unknown> | undefined;

  if (!target) {
    return errAsync(
      apiError({
        code: "BAD_REQUEST",
        message: "No hay sesiones disponibles para usar en este pedido",
        service: "desktop-clients",
      }),
    );
  }

  target.used = true;
  target.timestamp = nowMs;

  return fromMongoPromise(
    db
      .collection("orders")
      .updateOne(buildMongoIdFilter(input.orderId), { $set: { cart } })
      .then(() => ({ ok: true as const })),
    "Failed to mark online treatment as used",
  );
}

/** Marks a single unused treatment in an online order as used (`USAR`). */
export function useDesktopOrderTreatment(
  db: Db,
  input: DesktopOrderTreatmentActionInput,
  nowMs = Date.now(),
): ResultAsync<{ ok: true }, ApiError> {
  return fromMongoPromise(
    db.collection("orders").findOne(buildMongoIdFilter(input.orderId)),
    "Failed to load online order",
  ).andThen((doc) => consumeLoadedOrderTreatment(db, doc, input, nowMs));
}

function markLoadedOrderProductSent(
  db: Db,
  doc: unknown,
  input: DesktopOrderCartItemActionInput,
  nowMs: number,
): ResultAsync<{ ok: true }, ApiError> {
  if (!doc) return errAsync(orderNotFoundError());

  const cart = cloneOrderCart((doc as Record<string, unknown>).cart);
  const entry = cart[input.cartIndex] as Record<string, unknown> | undefined;
  if (!entry || entry.used) {
    return errAsync(
      apiError({
        code: "BAD_REQUEST",
        message: "El producto ya fue enviado o no existe",
        service: "desktop-clients",
      }),
    );
  }

  entry.used = true;
  entry.timestamp = nowMs;

  return fromMongoPromise(
    db
      .collection("orders")
      .updateOne(buildMongoIdFilter(input.orderId), { $set: { cart } })
      .then(() => ({ ok: true as const })),
    "Failed to mark product as sent",
  );
}

/** Marks a product item in an online order as sent/delivered (`ENVIAR EL PRODUCTO`). */
export function markDesktopOrderProductSent(
  db: Db,
  input: DesktopOrderCartItemActionInput,
  nowMs = Date.now(),
): ResultAsync<{ ok: true }, ApiError> {
  return fromMongoPromise(
    db.collection("orders").findOne(buildMongoIdFilter(input.orderId)),
    "Failed to load online order",
  ).andThen((doc) => markLoadedOrderProductSent(db, doc, input, nowMs));
}
