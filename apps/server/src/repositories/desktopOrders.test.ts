import type { Db } from "mongodb";
import { describe, expect, it, vi } from "vitest";
import {
  convertDesktopOnlineGiftToClientBonus,
  fetchDesktopPendingOnlineGifts,
  fetchDesktopPendingProductOrders,
  markDesktopOnlineGiftUsed,
  markDesktopOrderProductsSent,
} from "./desktopOrders.js";

function createMockDb(fixtures: {
  orders: Record<string, unknown>[];
  users?: Record<string, unknown>[];
  products?: Record<string, unknown>[];
  treatments?: Record<string, unknown>[];
  bonusCards?: Record<string, unknown>[];
}) {
  const updateOne = vi.fn(async () => ({ modifiedCount: 1 }));
  const insertedBonuses: Record<string, unknown>[] = [];
  const insertBonus = vi.fn(async (doc: Record<string, unknown>) => {
    insertedBonuses.push(doc);
    return { insertedId: `bonus-${insertedBonuses.length}` };
  });

  const db = {
    collection(name: string) {
      if (name === "orders") {
        return {
          find: () => ({
            sort: () => ({
              toArray: async () => fixtures.orders,
            }),
          }),
          findOne: async () => fixtures.orders[0] ?? null,
          updateOne,
        };
      }
      if (name === "users") {
        return {
          find: () => ({
            toArray: async () => fixtures.users ?? [],
          }),
          findOne: async (filter: Record<string, unknown>) => {
            const targetId = typeof filter._id === "string" ? filter._id : null;
            return (
              (fixtures.users ?? []).find((u) => !targetId || String(u._id) === targetId) ?? null
            );
          },
        };
      }
      if (name === "products") {
        return {
          find: () => ({
            toArray: async () => fixtures.products ?? [],
          }),
        };
      }
      if (name === "treatments") {
        return {
          find: () => ({
            toArray: async () => fixtures.treatments ?? [],
          }),
        };
      }
      if (name === "bonusCards") {
        return {
          find: () => ({
            toArray: async () => fixtures.bonusCards ?? [],
          }),
        };
      }
      if (name === "bonus") {
        return {
          insertOne: insertBonus,
        };
      }
      throw new Error(`Unexpected collection: ${name}`);
    },
  } as unknown as Db;

  return { db, updateOne, insertedBonuses };
}

describe("desktopOrders repository", () => {
  it("groups unsent products, links client & shipping details, and skips already-used items", async () => {
    const { db } = createMockDb({
      orders: [
        {
          _id: "ord-1",
          payed: true,
          timestamp: 1_765_000_000_000,
          amount: 12550,
          userId: "cli-1",
          cart: [
            { id: "PRD-10", used: false },
            { id: "PRD-10", used: false },
            { id: "PRD-20", used: true, timestamp: 1_765_000_100_000 },
            { id: "TRT-5", used: false },
          ],
          sendTo: {
            name: "Laura Gómez",
            address: "Calle Mayor 12",
            cap: "29001",
            city: "Málaga",
            tel: "600111222",
            isGift: true,
          },
        },
      ],
      users: [
        {
          _id: "cli-1",
          name: "Ana",
          surname: "Pérez",
          email: "ana@example.com",
        },
      ],
      products: [
        {
          id: "PRD-10",
          title: "Crema Hidratante",
          quantity: "50ml",
        },
      ],
    });

    const result = await fetchDesktopPendingProductOrders(db);
    expect(result.isOk()).toBe(true);
    const list = result._unsafeUnwrap();
    expect(list).toHaveLength(1);
    expect(list[0]).toEqual({
      orderId: "ord-1",
      timestamp: 1_765_000_000_000,
      amountEur: 125.5,
      pendingProductCount: 2,
      client: {
        id: "cli-1",
        name: "Ana",
        surname: "Pérez",
        email: "ana@example.com",
      },
      products: [
        {
          productId: "PRD-10",
          title: "Crema Hidratante",
          productQuantity: "50ml",
          count: 2,
        },
      ],
      sendTo: {
        name: "Laura Gómez",
        address: "Calle Mayor 12",
        cap: "29001",
        city: "Málaga",
        tel: "600111222",
        isGift: true,
      },
    });
  });

  it("marks only unsent PRD-* cart items as sent while preserving non-product items", async () => {
    const nowMs = 1_765_100_000_000;
    const { db, updateOne } = createMockDb({
      orders: [
        {
          _id: "ord-1",
          payed: true,
          cart: [
            { id: "PRD-10", used: false },
            { id: "PRD-20", used: true, timestamp: 1_700_000_000_000 },
            { id: "TRT-5", used: false },
          ],
        },
      ],
    });

    const result = await markDesktopOrderProductsSent(db, { orderId: "ord-1" }, nowMs);
    expect(result.isOk()).toBe(true);
    expect(result._unsafeUnwrap()).toEqual({ ok: true, markedCount: 1 });
    expect(updateOne).toHaveBeenCalledWith(
      { _id: "ord-1" },
      {
        $set: {
          cart: [
            { id: "PRD-10", used: true, timestamp: nowMs },
            { id: "PRD-20", used: true, timestamp: 1_700_000_000_000 },
            { id: "TRT-5", used: false },
          ],
        },
      },
    );
  });

  it("returns NOT_FOUND when the order does not exist and BAD_REQUEST when no unsent products remain", async () => {
    const missing = await markDesktopOrderProductsSent(createMockDb({ orders: [] }).db, {
      orderId: "ord-missing",
    });
    expect(missing.isErr()).toBe(true);
    expect(missing._unsafeUnwrapErr().code).toBe("NOT_FOUND");

    const alreadySent = await markDesktopOrderProductsSent(
      createMockDb({
        orders: [{ _id: "ord-2", payed: true, cart: [{ id: "PRD-10", used: true }] }],
      }).db,
      { orderId: "ord-2" },
    );
    expect(alreadySent.isErr()).toBe(true);
    expect(alreadySent._unsafeUnwrapErr().code).toBe("BAD_REQUEST");
  });

  it("fetches only unused online gifts, resolves buyer & items, and flags expired gifts", async () => {
    const nowMs = Date.UTC(2026, 11, 11);
    const { db } = createMockDb({
      orders: [
        {
          _id: "ord-gift-1",
          payed: true,
          timestamp: Date.UTC(2026, 10, 1),
          userId: "cli-1",
          gifts: [
            {
              id: "ord-gift-1-0",
              name: "María López",
              amount: 120,
              cart: [
                { id: "TRT-101", used: false },
                { id: "TRT-101", used: false },
              ],
              credit: { amount: 50, used: false },
            },
            {
              id: "ord-gift-1-1",
              name: "Already Used",
              amount: 40,
              cart: [{ id: "TRT-101", used: true }],
              credit: { amount: 0, used: true },
            },
          ],
        },
        {
          _id: "ord-gift-old",
          payed: true,
          timestamp: Date.UTC(2025, 0, 1),
          userId: "cli-1",
          gifts: [
            {
              id: "ord-gift-old-0",
              name: "Caducado",
              amount: 60,
              cart: [],
              credit: { amount: 60, used: false },
            },
          ],
        },
      ],
      users: [{ _id: "cli-1", name: "Ana", surname: "Pérez", email: "ana@example.com" }],
      treatments: [{ id: "TRT-101", title: "Masaje Relajante", type: "Masajes" }],
    });

    const res = await fetchDesktopPendingOnlineGifts(db, nowMs);
    expect(res.isOk()).toBe(true);
    const gifts = res._unsafeUnwrap();
    expect(gifts).toHaveLength(2);
    expect(gifts[0]).toEqual({
      giftId: "ord-gift-1-0",
      orderId: "ord-gift-1",
      timestamp: Date.UTC(2026, 10, 1),
      expired: false,
      recipientName: "María López",
      amountEur: 120,
      creditAmountEur: 50,
      buyer: { id: "cli-1", name: "Ana", surname: "Pérez", email: "ana@example.com" },
      cartIds: ["TRT-101", "TRT-101"],
      items: [
        {
          id: "TRT-101",
          title: "Masaje Relajante",
          type: "Masajes",
          kind: "treatment",
          count: 2,
        },
      ],
    });
    expect(gifts[1]?.giftId).toBe("ord-gift-old-0");
    expect(gifts[1]?.expired).toBe(true);
  });

  it("marks an online gift (cart and credit) as used", async () => {
    const nowMs = 1_765_200_000_000;
    const { db, updateOne } = createMockDb({
      orders: [
        {
          _id: "ord-gift-1",
          payed: true,
          gifts: [
            {
              id: "ord-gift-1-0",
              name: "María",
              amount: 80,
              cart: [{ id: "TRT-101", used: false }],
              credit: { amount: 30, used: false },
            },
          ],
        },
      ],
    });

    const res = await markDesktopOnlineGiftUsed(
      db,
      { orderId: "ord-gift-1", giftId: "ord-gift-1-0" },
      nowMs,
    );
    expect(res.isOk()).toBe(true);
    expect(updateOne).toHaveBeenCalledWith(
      { _id: "ord-gift-1" },
      {
        $set: {
          gifts: [
            {
              id: "ord-gift-1-0",
              name: "María",
              amount: 80,
              cart: [{ id: "TRT-101", used: true, timestamp: nowMs }],
              credit: { amount: 30, used: true, timestamp: nowMs },
            },
          ],
        },
      },
    );
  });

  it("converts an online gift into credit and treatment bonuses for a target client and marks gift used", async () => {
    const nowMs = 1_765_300_000_000;
    const orderTimestamp = Date.UTC(2026, 10, 15);
    const { db, updateOne, insertedBonuses } = createMockDb({
      orders: [
        {
          _id: "ord-gift-1",
          payed: true,
          timestamp: orderTimestamp,
          userId: "cli-buyer",
          gifts: [
            {
              id: "ord-gift-1-0",
              name: "Lucia",
              amount: 150,
              cart: [{ id: "TRT-101", used: false }],
              credit: { amount: 50, used: false },
            },
          ],
        },
      ],
      users: [
        { _id: "cli-buyer", name: "Ana", surname: "Pérez", email: "ana@example.com" },
        { _id: "cli-target", name: "Lucia", surname: "García", email: "lucia@example.com" },
      ],
      treatments: [{ id: "TRT-101", price: 100 }],
    });

    const res = await convertDesktopOnlineGiftToClientBonus(
      db,
      { orderId: "ord-gift-1", giftId: "ord-gift-1-0", targetClientId: "cli-target" },
      nowMs,
    );
    expect(res.isOk()).toBe(true);
    expect(res._unsafeUnwrap()).toEqual({
      ok: true,
      targetClientId: "cli-target",
      createdBonusIds: ["bonus-1", "bonus-2"],
    });
    expect(insertedBonuses).toEqual([
      {
        clientId: "cli-target",
        created: orderTimestamp,
        credit: 50,
        payed: 50,
        price: 50,
        finished: false,
        title: "TARJETA REGALO DESDE Ana Pérez",
        transactionId: "ord-gift-1",
        transactions: [],
        treatments: [],
      },
      {
        clientId: "cli-target",
        created: orderTimestamp,
        credit: 0,
        payed: 100,
        price: 100,
        finished: false,
        title: "REGALO DESDE Ana Pérez",
        transactionId: "ord-gift-1",
        transactions: [],
        treatments: ["TRT-101"],
      },
    ]);
    expect(updateOne).toHaveBeenCalledOnce();
  });
});
