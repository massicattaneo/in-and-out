import type { Db } from "mongodb";
import { describe, expect, it, vi } from "vitest";
import { fetchDesktopPendingProductOrders, markDesktopOrderProductsSent } from "./desktopOrders.js";

function createMockDb(fixtures: {
  orders: Record<string, unknown>[];
  clients?: Record<string, unknown>[];
  products?: Record<string, unknown>[];
}) {
  const updateOne = vi.fn(async () => ({ modifiedCount: 1 }));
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
      if (name === "clients") {
        return {
          find: () => ({
            toArray: async () => fixtures.clients ?? [],
          }),
        };
      }
      if (name === "products") {
        return {
          find: () => ({
            toArray: async () => fixtures.products ?? [],
          }),
        };
      }
      throw new Error(`Unexpected collection: ${name}`);
    },
  } as unknown as Db;

  return { db, updateOne };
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
      clients: [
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
});
