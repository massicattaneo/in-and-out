import {
  apiError,
  DESKTOP_BUY_EXPIRATION_MS,
  desktopPendingOnlineGiftSchema,
  desktopPendingProductOrderSchema,
  desktopResolveQrResponseSchema,
  type ApiError,
  type DesktopClientOrderSendTo,
  type DesktopConvertOnlineGiftInput,
  type DesktopConvertOnlineGiftResult,
  type DesktopMarkOrderProductsSentInput,
  type DesktopMarkOrderProductsSentResult,
  type DesktopPendingGiftItem,
  type DesktopPendingOnlineGift,
  type DesktopPendingProductOrder,
  type DesktopPendingProductOrderClient,
  type DesktopPendingProductOrderItem,
  type DesktopResolveQrInput,
  type DesktopResolveQrResponse,
  type DesktopUseOnlineGiftInput,
} from "@in-and-out/domain";
import { ObjectId, type Db } from "mongodb";
import { errAsync, ResultAsync } from "neverthrow";
import { fromMongoPromise } from "../trpc/helpers.js";

const PRODUCT_ID_PREFIX = "PRD-";
const TREATMENT_ID_PREFIX = "TRT-";
const BONUS_CARD_ID_PREFIX = "BNS-";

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
              .collection("users")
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

function isGiftUnused(gift: Record<string, unknown>): boolean {
  const credit =
    gift.credit && typeof gift.credit === "object"
      ? (gift.credit as Record<string, unknown>)
      : null;
  const creditAmount =
    credit && typeof credit.amount === "number" && Number.isFinite(credit.amount)
      ? credit.amount
      : 0;
  const creditUnused = creditAmount > 0 && !credit?.used;

  const cart = Array.isArray(gift.cart) ? gift.cart : [];
  const hasUnusedCartItem = cart.some(
    (entry) => entry && typeof entry === "object" && !(entry as Record<string, unknown>).used,
  );

  return creditUnused || hasUnusedCartItem;
}

/**
 * Fetches unused online gifts from paid orders, sorted from newest to oldest.
 */
export function fetchDesktopPendingOnlineGifts(
  db: Db,
  nowMs = Date.now(),
): ResultAsync<DesktopPendingOnlineGift[], ApiError> {
  return fromMongoPromise(
    (async (): Promise<DesktopPendingOnlineGift[]> => {
      const rawOrders = await db
        .collection("orders")
        .find({
          payed: true,
          "gifts.0": { $exists: true },
        })
        .sort({ timestamp: -1 })
        .toArray();

      if (rawOrders.length === 0) return [];

      const buyerIdSet = new Set<string>();
      const treatmentIdSet = new Set<string>();
      const bonusCardIdSet = new Set<string>();

      const candidateGifts: Array<{
        orderId: string;
        buyerId: string;
        timestamp: number;
        gift: Record<string, unknown>;
      }> = [];

      for (const rawOrder of rawOrders) {
        const orderRow = rawOrder as Record<string, unknown>;
        const orderId = asIdString(orderRow._id);
        if (!orderId) continue;
        const buyerId = asIdString(orderRow.userId).trim();
        const timestamp =
          typeof orderRow.timestamp === "number" && Number.isFinite(orderRow.timestamp)
            ? orderRow.timestamp
            : 0;
        const gifts = Array.isArray(orderRow.gifts) ? orderRow.gifts : [];

        for (const rawGift of gifts) {
          if (!rawGift || typeof rawGift !== "object") continue;
          const gift = rawGift as Record<string, unknown>;
          if (typeof gift.id !== "string" || !gift.id.trim()) continue;
          if (!isGiftUnused(gift)) continue;

          if (buyerId) buyerIdSet.add(buyerId);
          const cart = Array.isArray(gift.cart) ? gift.cart : [];
          for (const entry of cart) {
            if (!entry || typeof entry !== "object") continue;
            const itemId = (entry as Record<string, unknown>).id;
            if (typeof itemId !== "string") continue;
            if (itemId.startsWith(TREATMENT_ID_PREFIX)) treatmentIdSet.add(itemId);
            if (itemId.startsWith(BONUS_CARD_ID_PREFIX)) bonusCardIdSet.add(itemId);
          }

          candidateGifts.push({ orderId, buyerId, timestamp, gift });
        }
      }

      if (candidateGifts.length === 0) return [];

      const buyerFilters: unknown[] = [];
      for (const id of buyerIdSet) {
        buyerFilters.push(id);
        if (ObjectId.isValid(id)) buyerFilters.push(new ObjectId(id));
      }

      const [rawUsers, rawTreatments, rawBonusCards] = await Promise.all([
        buyerFilters.length > 0
          ? db
              .collection("users")
              .find(
                { _id: { $in: buyerFilters as ObjectId[] } },
                { projection: { _id: 1, name: 1, surname: 1, email: 1 } },
              )
              .toArray()
          : Promise.resolve([]),
        treatmentIdSet.size > 0
          ? db
              .collection("treatments")
              .find(
                { id: { $in: Array.from(treatmentIdSet) } },
                { projection: { id: 1, title: 1, type: 1 } },
              )
              .toArray()
          : Promise.resolve([]),
        bonusCardIdSet.size > 0
          ? db
              .collection("bonusCards")
              .find(
                { id: { $in: Array.from(bonusCardIdSet) } },
                { projection: { id: 1, title: 1 } },
              )
              .toArray()
          : Promise.resolve([]),
      ]);

      const buyerById = new Map<string, DesktopPendingProductOrderClient>();
      for (const raw of rawUsers) {
        const row = raw as Record<string, unknown>;
        const id = asIdString(row._id);
        if (!id) continue;
        buyerById.set(id, {
          id,
          name: typeof row.name === "string" ? row.name : "",
          surname: typeof row.surname === "string" ? row.surname : "",
          email: typeof row.email === "string" ? row.email : "",
        });
      }

      const treatmentById = new Map<string, { title: string; type: string }>();
      for (const raw of rawTreatments) {
        const row = raw as Record<string, unknown>;
        if (typeof row.id !== "string") continue;
        treatmentById.set(row.id, {
          title: typeof row.title === "string" ? row.title : row.id,
          type: typeof row.type === "string" ? row.type : "",
        });
      }

      const bonusCardTitleById = new Map<string, string>();
      for (const raw of rawBonusCards) {
        const row = raw as Record<string, unknown>;
        if (typeof row.id !== "string") continue;
        bonusCardTitleById.set(row.id, typeof row.title === "string" ? row.title : row.id);
      }

      return candidateGifts.map(({ orderId, buyerId, timestamp, gift }) => {
        const giftId = String(gift.id);
        const recipientName = typeof gift.name === "string" ? gift.name : "";
        const amountEur =
          typeof gift.amount === "number" && Number.isFinite(gift.amount)
            ? roundCurrency(gift.amount)
            : 0;
        const creditObj =
          gift.credit && typeof gift.credit === "object"
            ? (gift.credit as Record<string, unknown>)
            : null;
        const creditAmountEur =
          creditObj &&
          !creditObj.used &&
          typeof creditObj.amount === "number" &&
          Number.isFinite(creditObj.amount)
            ? roundCurrency(creditObj.amount)
            : 0;

        const cart = Array.isArray(gift.cart) ? gift.cart : [];
        const cartIds: string[] = [];
        const groupedCounts = new Map<string, number>();

        for (const entry of cart) {
          if (!entry || typeof entry !== "object") continue;
          const item = entry as Record<string, unknown>;
          if (typeof item.id !== "string" || !item.id.trim()) continue;
          cartIds.push(item.id);
          if (!item.used) {
            groupedCounts.set(item.id, (groupedCounts.get(item.id) ?? 0) + 1);
          }
        }

        const items: DesktopPendingGiftItem[] = Array.from(groupedCounts.entries()).map(
          ([itemId, count]) => {
            const treatment = treatmentById.get(itemId);
            if (treatment) {
              return {
                id: itemId,
                title: treatment.title,
                type: treatment.type,
                kind: "treatment" as const,
                count,
              };
            }
            const bonusTitle = bonusCardTitleById.get(itemId);
            if (bonusTitle !== undefined) {
              return {
                id: itemId,
                title: bonusTitle,
                type: "",
                kind: "bonusCard" as const,
                count,
              };
            }
            return {
              id: itemId,
              title: itemId,
              type: "",
              kind: "unknown" as const,
              count,
            };
          },
        );

        const expired = timestamp > 0 && nowMs - timestamp > DESKTOP_BUY_EXPIRATION_MS;

        return desktopPendingOnlineGiftSchema.parse({
          giftId,
          orderId,
          timestamp,
          expired,
          recipientName,
          amountEur,
          creditAmountEur,
          buyer: buyerId ? (buyerById.get(buyerId) ?? null) : null,
          cartIds,
          items,
        });
      });
    })(),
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
    const gifts = Array.isArray(row.gifts)
      ? row.gifts.map((g) =>
          g && typeof g === "object" ? { ...(g as Record<string, unknown>) } : g,
        )
      : [];

    const target = gifts.find(
      (g) => g && typeof g === "object" && (g as Record<string, unknown>).id === input.giftId,
    ) as Record<string, unknown> | undefined;

    if (!target) {
      return errAsync(
        apiError({
          code: "NOT_FOUND",
          message: "Regalo no encontrado",
          service: "desktop-orders",
        }),
      );
    }

    if (!isGiftUnused(target)) {
      return errAsync(
        apiError({
          code: "BAD_REQUEST",
          message: "Este regalo online ya fue utilizado",
          service: "desktop-orders",
        }),
      );
    }

    const cart = Array.isArray(target.cart)
      ? target.cart.map((entry) =>
          entry && typeof entry === "object"
            ? { ...(entry as Record<string, unknown>), used: true, timestamp: nowMs }
            : entry,
        )
      : [];
    const credit =
      target.credit && typeof target.credit === "object"
        ? { ...(target.credit as Record<string, unknown>), used: true, timestamp: nowMs }
        : { amount: 0, used: true, timestamp: nowMs };

    target.cart = cart;
    target.credit = credit;

    return fromMongoPromise(
      db
        .collection("orders")
        .updateOne(buildMongoIdFilter(input.orderId), { $set: { gifts } })
        .then(() => ({ ok: true as const })),
      "Failed to mark online gift as used",
    );
  });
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
  ).andThen(([orderDoc, targetClientDoc]) => {
    if (!orderDoc) {
      return errAsync(
        apiError({
          code: "NOT_FOUND",
          message: "Pedido no encontrado",
          service: "desktop-orders",
        }),
      );
    }
    if (!targetClientDoc) {
      return errAsync(
        apiError({
          code: "NOT_FOUND",
          message: "Cliente destinatario no encontrado",
          service: "desktop-orders",
        }),
      );
    }

    const orderRow = orderDoc as Record<string, unknown>;
    const orderId = asIdString(orderRow._id);
    const targetClientId = asIdString((targetClientDoc as Record<string, unknown>)._id);
    const orderTimestamp =
      typeof orderRow.timestamp === "number" && Number.isFinite(orderRow.timestamp)
        ? orderRow.timestamp
        : nowMs;

    const gifts = Array.isArray(orderRow.gifts)
      ? orderRow.gifts.map((g) =>
          g && typeof g === "object" ? { ...(g as Record<string, unknown>) } : g,
        )
      : [];

    const targetGift = gifts.find(
      (g) => g && typeof g === "object" && (g as Record<string, unknown>).id === input.giftId,
    ) as Record<string, unknown> | undefined;

    if (!targetGift) {
      return errAsync(
        apiError({
          code: "NOT_FOUND",
          message: "Regalo no encontrado",
          service: "desktop-orders",
        }),
      );
    }

    if (!isGiftUnused(targetGift)) {
      return errAsync(
        apiError({
          code: "BAD_REQUEST",
          message: "Este regalo online ya fue utilizado",
          service: "desktop-orders",
        }),
      );
    }

    const buyerId = asIdString(orderRow.userId).trim();
    const rawCart = Array.isArray(targetGift.cart) ? targetGift.cart : [];
    const unusedCartIds = rawCart
      .filter(
        (entry) => entry && typeof entry === "object" && !(entry as Record<string, unknown>).used,
      )
      .map((entry) => (entry as Record<string, unknown>).id)
      .filter((id): id is string => typeof id === "string" && id.trim().length > 0);

    const creditObj =
      targetGift.credit && typeof targetGift.credit === "object"
        ? (targetGift.credit as Record<string, unknown>)
        : null;
    const creditAmount =
      creditObj &&
      !creditObj.used &&
      typeof creditObj.amount === "number" &&
      Number.isFinite(creditObj.amount) &&
      creditObj.amount > 0
        ? roundCurrency(creditObj.amount)
        : 0;

    return fromMongoPromise(
      (async (): Promise<DesktopConvertOnlineGiftResult> => {
        const [buyerDoc, rawTreatments, rawBonusCards] = await Promise.all([
          buyerId
            ? db
                .collection("users")
                .findOne(buildMongoIdFilter(buyerId), { projection: { name: 1, surname: 1 } })
            : Promise.resolve(null),
          unusedCartIds.some((id) => id.startsWith(TREATMENT_ID_PREFIX))
            ? db
                .collection("treatments")
                .find(
                  { id: { $in: unusedCartIds.filter((id) => id.startsWith(TREATMENT_ID_PREFIX)) } },
                  { projection: { id: 1, price: 1 } },
                )
                .toArray()
            : Promise.resolve([]),
          unusedCartIds.some((id) => id.startsWith(BONUS_CARD_ID_PREFIX))
            ? db
                .collection("bonusCards")
                .find(
                  {
                    id: { $in: unusedCartIds.filter((id) => id.startsWith(BONUS_CARD_ID_PREFIX)) },
                  },
                  { projection: { id: 1, price: 1, credit: 1, treatments: 1 } },
                )
                .toArray()
            : Promise.resolve([]),
        ]);

        const buyerRow = buyerDoc as Record<string, unknown> | null;
        const buyerName = buyerRow
          ? `${typeof buyerRow.name === "string" ? buyerRow.name : ""} ${typeof buyerRow.surname === "string" ? buyerRow.surname : ""}`.trim()
          : "";
        const bonusTitle = buyerName ? `REGALO DESDE ${buyerName}` : "REGALO ONLINE";

        const treatmentPriceById = new Map<string, number>();
        for (const raw of rawTreatments) {
          const r = raw as Record<string, unknown>;
          if (typeof r.id === "string" && typeof r.price === "number" && Number.isFinite(r.price)) {
            treatmentPriceById.set(r.id, r.price);
          }
        }

        const bonusCardById = new Map<
          string,
          { price: number; credit: number; treatments: Array<{ id: string; quantity: number }> }
        >();
        for (const raw of rawBonusCards) {
          const r = raw as Record<string, unknown>;
          if (typeof r.id !== "string") continue;
          const cardTreatments = Array.isArray(r.treatments)
            ? r.treatments
                .map((entry) => {
                  if (!entry || typeof entry !== "object") return null;
                  const e = entry as Record<string, unknown>;
                  if (typeof e.id !== "string") return null;
                  const qty = typeof e.quantity === "number" && e.quantity > 0 ? e.quantity : 1;
                  return { id: e.id, quantity: qty };
                })
                .filter((x): x is { id: string; quantity: number } => x !== null)
            : [];
          bonusCardById.set(r.id, {
            price: typeof r.price === "number" && Number.isFinite(r.price) ? r.price : 0,
            credit: typeof r.credit === "number" && Number.isFinite(r.credit) ? r.credit : 0,
            treatments: cardTreatments,
          });
        }

        const directTreatments: string[] = [];
        const expandedBonusTreatments: string[] = [];
        let bonusCredit = 0;
        let cartPrice = 0;

        for (const itemId of unusedCartIds) {
          if (itemId.startsWith(TREATMENT_ID_PREFIX)) {
            directTreatments.push(itemId);
            cartPrice += treatmentPriceById.get(itemId) ?? 0;
          } else if (itemId.startsWith(BONUS_CARD_ID_PREFIX)) {
            const card = bonusCardById.get(itemId);
            if (card) {
              cartPrice += card.price;
              bonusCredit += card.credit;
              for (const t of card.treatments) {
                if (!t.id.startsWith(TREATMENT_ID_PREFIX)) continue;
                for (let i = 0; i < t.quantity; i += 1) {
                  expandedBonusTreatments.push(t.id);
                }
              }
            }
          }
        }

        cartPrice = roundCurrency(cartPrice);
        bonusCredit = roundCurrency(bonusCredit);
        const allTreatments = [...directTreatments, ...expandedBonusTreatments];

        const createdBonusIds: string[] = [];

        if (creditAmount > 0) {
          const inserted = await db.collection("bonus").insertOne({
            clientId: targetClientId,
            created: orderTimestamp,
            credit: creditAmount,
            payed: creditAmount,
            price: creditAmount,
            finished: false,
            title: `TARJETA ${bonusTitle}`,
            transactionId: orderId,
            transactions: [],
            treatments: [],
          });
          createdBonusIds.push(asIdString(inserted.insertedId));
        }

        if (allTreatments.length > 0 || bonusCredit > 0 || cartPrice > 0) {
          const inserted = await db.collection("bonus").insertOne({
            clientId: targetClientId,
            created: orderTimestamp,
            credit: bonusCredit,
            payed: cartPrice,
            price: cartPrice,
            finished: false,
            title: bonusTitle,
            transactionId: orderId,
            transactions: [],
            treatments: allTreatments,
          });
          createdBonusIds.push(asIdString(inserted.insertedId));
        }

        targetGift.cart = rawCart.map((entry) =>
          entry && typeof entry === "object"
            ? { ...(entry as Record<string, unknown>), used: true, timestamp: nowMs }
            : entry,
        );
        targetGift.credit = creditObj
          ? { ...creditObj, used: true, timestamp: nowMs }
          : { amount: 0, used: true, timestamp: nowMs };

        await db
          .collection("orders")
          .updateOne(buildMongoIdFilter(input.orderId), { $set: { gifts } });

        return { ok: true as const, targetClientId, createdBonusIds };
      })(),
      "Failed to convert online gift into client bonus",
    );
  });
}

const GIFT_QR_PATH_REGEX =
  /(?:^|\/)(?:(?:es|en|center)\/)?(?:mi-tarjeta-regalo|my-gift-card|regalos)\/([^/?#]+)/i;

/**
 * Extracts a gift ID from a full HTTP(S) gift URL or relative gift path
 * (e.g. `/es/mi-tarjeta-regalo/:giftId`, `/en/my-gift-card/:giftId`, `/regalos/:giftId`).
 */
export function extractGiftIdFromQrCode(rawCode: string): string | null {
  const trimmed = rawCode.trim();
  if (!trimmed) return null;

  let pathname: string | null = null;
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        pathname = parsed.pathname;
      }
    } catch {
      return null;
    }
  } else if (trimmed.startsWith("/")) {
    pathname = trimmed.split(/[?#]/, 1)[0] ?? trimmed;
  }

  if (!pathname) return null;
  const match = pathname.match(GIFT_QR_PATH_REGEX);
  const rawGiftId = match?.[1];
  if (!rawGiftId) return null;

  try {
    const decoded = decodeURIComponent(rawGiftId).trim();
    return decoded || null;
  } catch {
    return rawGiftId.trim() || null;
  }
}

/**
 * Resolves a scanned or pasted QR code to a gift record or client record.
 * Order of resolution:
 * 1. HTTP(S) URL or path containing a gift route -> `{ kind: "gift", giftId }`
 * 2. Matching `orders._id` with a `userId` -> `{ kind: "client", clientId }`
 * 3. Matching `users._id` -> `{ kind: "client", clientId }`
 * 4. Matching `orders.gifts.id` -> `{ kind: "gift", giftId }`
 * 5. Otherwise -> `{ kind: "not_found" }`
 */
export function resolveDesktopQrCode(
  db: Db,
  input: DesktopResolveQrInput,
): ResultAsync<DesktopResolveQrResponse, ApiError> {
  return fromMongoPromise(
    (async (): Promise<DesktopResolveQrResponse> => {
      const code = input.code.trim();
      if (!code) {
        return desktopResolveQrResponseSchema.parse({ kind: "not_found" });
      }

      const giftIdFromUrl = extractGiftIdFromQrCode(code);
      if (giftIdFromUrl) {
        return desktopResolveQrResponseSchema.parse({
          kind: "gift",
          giftId: giftIdFromUrl,
        });
      }

      const orderDoc = await db
        .collection("orders")
        .findOne(buildMongoIdFilter(code), { projection: { _id: 1, userId: 1 } });
      if (orderDoc) {
        const userId = asIdString((orderDoc as Record<string, unknown>).userId).trim();
        if (userId) {
          return desktopResolveQrResponseSchema.parse({
            kind: "client",
            clientId: userId,
          });
        }
      }

      const userDoc = await db
        .collection("users")
        .findOne(buildMongoIdFilter(code), { projection: { _id: 1 } });
      if (userDoc) {
        const clientId = asIdString((userDoc as Record<string, unknown>)._id).trim();
        if (clientId) {
          return desktopResolveQrResponseSchema.parse({
            kind: "client",
            clientId,
          });
        }
      }

      const giftOrderDoc = await db
        .collection("orders")
        .findOne({ "gifts.id": code }, { projection: { _id: 1 } });
      if (giftOrderDoc) {
        return desktopResolveQrResponseSchema.parse({
          kind: "gift",
          giftId: code,
        });
      }

      return desktopResolveQrResponseSchema.parse({ kind: "not_found" });
    })(),
    "Failed to resolve QR code",
  );
}
