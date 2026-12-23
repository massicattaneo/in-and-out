import {
  desktopPendingProductOrderSchema,
  roundCurrency,
  type ApiError,
  type DesktopClientOrderSendTo,
  type DesktopMarkOrderProductsSentInput,
  type DesktopMarkOrderProductsSentResult,
  type DesktopPendingProductOrder,
  type DesktopPendingProductOrderClient,
  type DesktopPendingProductOrderItem,
} from "@in-and-out/domain";
import type { Db } from "mongodb";
import { errAsync, type ResultAsync } from "neverthrow";
import { fromMongoPromise } from "../../trpc/helpers.js";
import {
  asFiniteNumber,
  asIdString,
  asString,
  buildDesktopOrderError,
  buildMongoIdFilter,
  fetchClientLookupByIds,
  isProductId,
  isRecord,
} from "./orderDocument.js";

interface ProductCatalogSummary {
  title: string;
  quantity: string;
}

function mapSendTo(raw: unknown): DesktopClientOrderSendTo | null {
  if (!isRecord(raw)) return null;
  const sendTo: DesktopClientOrderSendTo = {
    name: asString(raw.name),
    address: asString(raw.address),
    cap: asString(raw.cap),
    city: asString(raw.city),
    tel: asString(raw.tel),
    isGift: Boolean(raw.isGift),
  };
  const hasRecipientField = [sendTo.name, sendTo.address, sendTo.cap, sendTo.city, sendTo.tel].some(
    (field) => field.length > 0,
  );
  if (!hasRecipientField && !sendTo.isGift) return null;
  return sendTo;
}

function collectPendingProductIdsFromCart(rawCart: unknown, productIds: Set<string>): void {
  if (!Array.isArray(rawCart)) return;
  for (const entry of rawCart) {
    if (isRecord(entry) && !entry.used && isProductId(entry.id)) {
      productIds.add(entry.id);
    }
  }
}

function collectPendingOrderReferences(rawOrders: unknown[]): {
  clientIds: Set<string>;
  productIds: Set<string>;
} {
  const clientIds = new Set<string>();
  const productIds = new Set<string>();

  for (const raw of rawOrders) {
    if (!isRecord(raw)) continue;
    const userId = asIdString(raw.userId).trim();
    if (userId) clientIds.add(userId);
    collectPendingProductIdsFromCart(raw.cart, productIds);
  }

  return { clientIds, productIds };
}

async function fetchProductLookupByIds(
  db: Db,
  productIds: Set<string>,
): Promise<Map<string, ProductCatalogSummary>> {
  if (productIds.size === 0) return new Map();

  const rawProducts = await db
    .collection("products")
    .find({ id: { $in: Array.from(productIds) } }, { projection: { id: 1, title: 1, quantity: 1 } })
    .toArray();

  const productById = new Map<string, ProductCatalogSummary>();
  for (const raw of rawProducts) {
    if (!isRecord(raw) || typeof raw.id !== "string") continue;
    productById.set(raw.id, {
      title: asString(raw.title, raw.id),
      quantity: asString(raw.quantity),
    });
  }
  return productById;
}

function countPendingOrderProducts(rawCart: unknown): {
  pendingProductCount: number;
  groupedCounts: Map<string, number>;
} {
  const groupedCounts = new Map<string, number>();
  let pendingProductCount = 0;

  if (!Array.isArray(rawCart)) return { pendingProductCount, groupedCounts };

  for (const entry of rawCart) {
    if (!isRecord(entry) || entry.used || !isProductId(entry.id)) continue;
    pendingProductCount += 1;
    groupedCounts.set(entry.id, (groupedCounts.get(entry.id) ?? 0) + 1);
  }

  return { pendingProductCount, groupedCounts };
}

function buildPendingProductOrder(
  rawOrder: unknown,
  clientById: Map<string, DesktopPendingProductOrderClient>,
  productById: Map<string, ProductCatalogSummary>,
): DesktopPendingProductOrder | null {
  if (!isRecord(rawOrder)) return null;
  const orderId = asIdString(rawOrder._id);
  if (!orderId) return null;

  const { pendingProductCount, groupedCounts } = countPendingOrderProducts(rawOrder.cart);
  if (pendingProductCount === 0) return null;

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

  const userId = asIdString(rawOrder.userId).trim();
  return desktopPendingProductOrderSchema.parse({
    orderId,
    timestamp: asFiniteNumber(rawOrder.timestamp, 0),
    amountEur: roundCurrency(asFiniteNumber(rawOrder.amount, 0) / 100),
    pendingProductCount,
    client: userId ? (clientById.get(userId) ?? null) : null,
    products,
    sendTo: mapSendTo(rawOrder.sendTo),
  });
}

async function loadDesktopPendingProductOrders(db: Db): Promise<DesktopPendingProductOrder[]> {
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

  const { clientIds, productIds } = collectPendingOrderReferences(rawOrders);
  const [clientById, productById] = await Promise.all([
    fetchClientLookupByIds(db, clientIds),
    fetchProductLookupByIds(db, productIds),
  ]);

  const orders: DesktopPendingProductOrder[] = [];
  for (const rawOrder of rawOrders) {
    const built = buildPendingProductOrder(rawOrder, clientById, productById);
    if (built) orders.push(built);
  }
  return orders;
}

/**
 * Fetches paid online orders that still contain at least one unsent product (`PRD-*`) item,
 * sorted from oldest to newest so staff fulfill the earliest pending shipments first.
 */
export function fetchDesktopPendingProductOrders(
  db: Db,
): ResultAsync<DesktopPendingProductOrder[], ApiError> {
  return fromMongoPromise(
    loadDesktopPendingProductOrders(db),
    "Failed to load pending online product orders",
  );
}

function markUnsentProductsInCart(
  rawCart: unknown,
  nowMs: number,
): { cart: unknown[]; markedCount: number } {
  const cart = Array.isArray(rawCart)
    ? rawCart.map((entry) => (isRecord(entry) ? { ...entry } : entry))
    : [];

  let markedCount = 0;
  for (const entry of cart) {
    if (!isRecord(entry) || entry.used || !isProductId(entry.id)) continue;
    entry.used = true;
    entry.timestamp = nowMs;
    markedCount += 1;
  }

  return { cart, markedCount };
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
    if (!isRecord(doc)) {
      return errAsync(buildDesktopOrderError("NOT_FOUND", "Pedido no encontrado"));
    }

    const { cart, markedCount } = markUnsentProductsInCart(doc.cart, nowMs);
    if (markedCount === 0) {
      return errAsync(
        buildDesktopOrderError(
          "BAD_REQUEST",
          "No hay productos pendientes de envío en este pedido",
        ),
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
