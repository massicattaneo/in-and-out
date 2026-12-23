import { apiError, type ApiError, type DesktopPendingProductOrderClient } from "@in-and-out/domain";
import { ObjectId, type Db } from "mongodb";

export const PRODUCT_ID_PREFIX = "PRD-";
export const TREATMENT_ID_PREFIX = "TRT-";
export const BONUS_CARD_ID_PREFIX = "BNS-";
export const DESKTOP_ORDERS_SERVICE = "desktop-orders";

export function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object";
}

export function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

export function asFiniteNumber(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

export function asIdString(value: unknown): string {
  if (typeof value === "string") return value;
  if (
    isRecord(value) &&
    "_bsontype" in value &&
    typeof (value as { toString: () => string }).toString === "function"
  ) {
    return (value as { toString: () => string }).toString();
  }
  return "";
}

export function buildMongoIdFilter(id: string) {
  const trimmed = id.trim();
  return ObjectId.isValid(trimmed)
    ? { $or: [{ _id: new ObjectId(trimmed) }, { _id: trimmed as unknown as ObjectId }] }
    : { _id: trimmed as unknown as ObjectId };
}

export function buildMongoIdInValues(ids: Iterable<string>): unknown[] {
  const values: unknown[] = [];
  for (const id of ids) {
    values.push(id);
    if (ObjectId.isValid(id)) {
      values.push(new ObjectId(id));
    }
  }
  return values;
}

export function isProductId(value: unknown): value is string {
  return typeof value === "string" && value.startsWith(PRODUCT_ID_PREFIX);
}

export function buildDesktopOrderError(
  code: "NOT_FOUND" | "BAD_REQUEST",
  message: string,
): ApiError {
  return apiError({
    code,
    message,
    service: DESKTOP_ORDERS_SERVICE,
  });
}

export async function fetchClientLookupByIds(
  db: Db,
  clientIds: Iterable<string>,
): Promise<Map<string, DesktopPendingProductOrderClient>> {
  const idFilters = buildMongoIdInValues(clientIds);
  if (idFilters.length === 0) return new Map();

  const rawClients = await db
    .collection("users")
    .find(
      { _id: { $in: idFilters as ObjectId[] } },
      { projection: { _id: 1, name: 1, surname: 1, email: 1 } },
    )
    .toArray();

  const clientById = new Map<string, DesktopPendingProductOrderClient>();
  for (const raw of rawClients) {
    if (!isRecord(raw)) continue;
    const id = asIdString(raw._id);
    if (!id) continue;
    clientById.set(id, {
      id,
      name: asString(raw.name),
      surname: asString(raw.surname),
      email: asString(raw.email),
    });
  }
  return clientById;
}

export function isGiftUnused(gift: Record<string, unknown>): boolean {
  const credit = isRecord(gift.credit) ? gift.credit : null;
  const creditAmount = credit ? asFiniteNumber(credit.amount, 0) : 0;
  const creditUnused = creditAmount > 0 && !credit?.used;

  const cart = Array.isArray(gift.cart) ? gift.cart : [];
  const hasUnusedCartItem = cart.some((entry) => isRecord(entry) && !entry.used);

  return creditUnused || hasUnusedCartItem;
}

export function cloneOrderGifts(rawGifts: unknown): unknown[] {
  if (!Array.isArray(rawGifts)) return [];
  return rawGifts.map((entry) => (isRecord(entry) ? { ...entry } : entry));
}

export function findOrderGiftById(
  gifts: unknown[],
  giftId: string,
): Record<string, unknown> | undefined {
  for (const entry of gifts) {
    if (isRecord(entry) && entry.id === giftId) {
      return entry;
    }
  }
  return undefined;
}

export function markGiftEntriesUsed(gift: Record<string, unknown>, nowMs: number): void {
  const rawCart = Array.isArray(gift.cart) ? gift.cart : [];
  gift.cart = rawCart.map((entry) =>
    isRecord(entry) ? { ...entry, used: true, timestamp: nowMs } : entry,
  );
  gift.credit = isRecord(gift.credit)
    ? { ...gift.credit, used: true, timestamp: nowMs }
    : { amount: 0, used: true, timestamp: nowMs };
}
