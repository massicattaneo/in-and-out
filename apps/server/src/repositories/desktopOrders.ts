import {
  apiError,
  desktopPendingProductOrderSchema,
  type ApiError,
  type DesktopClientOrderSendTo,
  type DesktopMarkOrderProductsSentInput,
  type DesktopMarkOrderProductsSentResult,
  type DesktopPendingProductOrder,
  type DesktopPendingProductOrderClient,
  type DesktopPendingProductOrderItem,
} from "@in-and-out/domain";
import { ObjectId, type Db } from "mongodb";
import { errAsync, ResultAsync } from "neverthrow";
import { fromMongoPromise } from "../trpc/helpers.js";

const PRODUCT_ID_PREFIX = "PRD-";

function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

function asIdString(value: unknown): string {
  if (typeof value === "string") return value;
  if (
    value !== null &&
    typeof value === "object" &&
    "_bsontype" in value &&
    typeof (value as { toString: () => string }).toString === "function"
  ) {
    return (value as { toString: () => string }).toString();
  }
  return "";
}

function buildMongoIdFilter(id: string) {
  const trimmed = id.trim();
  return ObjectId.isValid(trimmed)
    ? { $or: [{ _id: new ObjectId(trimmed) }, { _id: trimmed as unknown as ObjectId }] }
    : { _id: trimmed as unknown as ObjectId };
}

function isProductId(value: unknown): value is string {
  return typeof value === "string" && value.startsWith(PRODUCT_ID_PREFIX);
}

function mapSendTo(raw: unknown): DesktopClientOrderSendTo | null {
  if (!raw || typeof raw !== "object") return null;
  const s = raw as Record<string, unknown>;
  const name = typeof s.name === "string" ? s.name : "";
  const address = typeof s.address === "string" ? s.address : "";
  const cap = typeof s.cap === "string" ? s.cap : "";
  const city = typeof s.city === "string" ? s.city : "";
  const tel = typeof s.tel === "string" ? s.tel : "";
  const isGift = Boolean(s.isGift);
  if (!name && !address && !cap && !city && !tel && !isGift) return null;
  return { name, address, cap, city, tel, isGift };
}

/**
 * Fetches paid online orders that still contain at least one unsent product (`PRD-*`) item,
 * sorted from oldest to newest so staff fulfill the earliest pending shipments first.
 */
export function fetchDesktopPendingProductOrders(
  db: Db,
): ResultAsync<DesktopPendingProductOrder[], ApiError> {
  return fromMongoPromise(
    (async (): Promise<DesktopPendingProductOrder[]> => {
      const rawOrders = await db
        .collection("orders")
        .find({
          payed: true,
          cart: {
            $elemMatch: {
              used: false,
              id: { $regex: /^PRD-/ },
            },
          },
        })
        .sort({ timestamp: 1 })
        .toArray();

      if (rawOrders.length === 0) return [];

      const clientIdSet = new Set<string>();
      const productIdSet = new Set<string>();

      for (const raw of rawOrders) {
        const row = raw as Record<string, unknown>;
        const userId = asIdString(row.userId).trim();
        if (userId) clientIdSet.add(userId);

        const cart = Array.isArray(row.cart) ? row.cart : [];
        for (const entry of cart) {
          if (!entry || typeof entry !== "object") continue;
          const item = entry as Record<string, unknown>;
          if (!item.used && isProductId(item.id)) {
            productIdSet.add(item.id);
          }
        }
      }

      const clientIdFilters: unknown[] = [];
      for (const id of clientIdSet) {
        clientIdFilters.push(id);
        if (ObjectId.isValid(id)) {
          clientIdFilters.push(new ObjectId(id));
        }
      }

      const [rawClients, rawProducts] = await Promise.all([
        clientIdFilters.length > 0
          ? db
              .collection("clients")
              .find(
                { _id: { $in: clientIdFilters as ObjectId[] } },
                { projection: { _id: 1, name: 1, surname: 1, email: 1 } },
              )
              .toArray()
          : Promise.resolve([]),
        productIdSet.size > 0
          ? db
              .collection("products")
              .find(
                { id: { $in: Array.from(productIdSet) } },
                { projection: { id: 1, title: 1, quantity: 1 } },
              )
              .toArray()
          : Promise.resolve([]),
      ]);

      const clientById = new Map<string, DesktopPendingProductOrderClient>();
      for (const raw of rawClients) {
        const row = raw as Record<string, unknown>;
        const id = asIdString(row._id);
        if (!id) continue;
        clientById.set(id, {
          id,
          name: typeof row.name === "string" ? row.name : "",
          surname: typeof row.surname === "string" ? row.surname : "",
          email: typeof row.email === "string" ? row.email : "",
        });
      }

      const productById = new Map<string, { title: string; quantity: string }>();
      for (const raw of rawProducts) {
        const row = raw as Record<string, unknown>;
        if (typeof row.id !== "string") continue;
        productById.set(row.id, {
          title: typeof row.title === "string" ? row.title : row.id,
          quantity: typeof row.quantity === "string" ? row.quantity : "",
        });
      }

      const result: DesktopPendingProductOrder[] = [];
      for (const raw of rawOrders) {
        const row = raw as Record<string, unknown>;
        const orderId = asIdString(row._id);
        if (!orderId) continue;

        const cart = Array.isArray(row.cart) ? row.cart : [];
        const groupedCounts = new Map<string, number>();
        let pendingProductCount = 0;

        for (const entry of cart) {
          if (!entry || typeof entry !== "object") continue;
          const item = entry as Record<string, unknown>;
          if (item.used || !isProductId(item.id)) continue;
          pendingProductCount += 1;
          groupedCounts.set(item.id, (groupedCounts.get(item.id) ?? 0) + 1);
        }

        if (pendingProductCount === 0) continue;

        const products: DesktopPendingProductOrderItem[] = Array.from(groupedCounts.entries()).map(
          ([productId, count]) => {
            const product = productById.get(productId);
            return {
              productId,
              title: product?.title ?? productId,
              productQuantity: product?.quantity ?? "",
              count,
            };
          },
        );

        const timestamp =
          typeof row.timestamp === "number" && Number.isFinite(row.timestamp) ? row.timestamp : 0;
        const rawAmount =
          typeof row.amount === "number" && Number.isFinite(row.amount) ? row.amount : 0;
        const userId = asIdString(row.userId).trim();

        result.push(
          desktopPendingProductOrderSchema.parse({
            orderId,
            timestamp,
            amountEur: roundCurrency(rawAmount / 100),
            pendingProductCount,
            client: userId ? (clientById.get(userId) ?? null) : null,
            products,
            sendTo: mapSendTo(row.sendTo),
          }),
        );
      }

      return result;
    })(),
    "Failed to load pending online product orders",
  );
}

/** Marks every unsent product (`PRD-*`) item in an online order as sent. */
export function markDesktopOrderProductsSent(
  db: Db,
  input: DesktopMarkOrderProductsSentInput,
  nowMs = Date.now(),
): ResultAsync<DesktopMarkOrderProductsSentResult, ApiError> {
  return fromMongoPromise(
    db.collection("orders").findOne(buildMongoIdFilter(input.orderId)),
    "Failed to load online order",
  ).andThen((doc) => {
    if (!doc) {
      return errAsync(
        apiError({
          code: "NOT_FOUND",
          message: "Pedido no encontrado",
          service: "desktop-orders",
        }),
      );
    }

    const row = doc as Record<string, unknown>;
    const cart = Array.isArray(row.cart)
      ? row.cart.map((c) =>
          c && typeof c === "object" ? { ...(c as Record<string, unknown>) } : c,
        )
      : [];

    let markedCount = 0;
    for (const entry of cart) {
      if (!entry || typeof entry !== "object") continue;
      const item = entry as Record<string, unknown>;
      if (!item.used && isProductId(item.id)) {
        item.used = true;
        item.timestamp = nowMs;
        markedCount += 1;
      }
    }

    if (markedCount === 0) {
      return errAsync(
        apiError({
          code: "BAD_REQUEST",
          message: "No hay productos pendientes de envío en este pedido",
          service: "desktop-orders",
        }),
      );
    }

    return fromMongoPromise(
      db
        .collection("orders")
        .updateOne(buildMongoIdFilter(input.orderId), { $set: { cart } })
        .then(() => ({ ok: true as const, markedCount })),
      "Failed to mark order products as sent",
    );
  });
}
