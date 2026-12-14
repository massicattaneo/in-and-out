import { ObjectId, type Db } from "mongodb";
import { describe, expect, it, vi } from "vitest";
import type { AuthMailer, SendEmailPayload } from "../auth/mailer.js";
import type { SabadellClient, SabadellOrderInfoResponse } from "../payments/sabadell.js";
import { reconcileSabadellPayments } from "./sabadellReconciliation.js";

interface StoredOrder {
  _id: ObjectId | string;
  amount: number;
  cart: Array<{ id: string; used: boolean }>;
  gifts?: unknown[];
  created: string;
  timestamp: number;
  email: string;
  payed: boolean;
  userId: string;
  locale?: "es" | "en";
  payedCheckTimestamp?: number;
  reconciledByCron?: boolean;
  sabadellReconcileError?: string;
}

function matchesOrderId(doc: StoredOrder, filter: Record<string, unknown>): boolean {
  if (Array.isArray(filter.$or)) {
    return (filter.$or as Array<Record<string, unknown>>).some((sub) => matchesOrderId(doc, sub));
  }
  if (filter._id !== undefined) {
    return String(doc._id) === String(filter._id);
  }
  return true;
}

function createMockDb(seed: { orders: StoredOrder[]; users?: Array<Record<string, unknown>> }) {
  const orders: StoredOrder[] = seed.orders.map((o) => ({ ...o }));
  const cash: Array<Record<string, unknown>> = [];
  const users: Array<Record<string, unknown>> = (seed.users ?? []).map((u) => ({ ...u }));

  const emptyFind = () => ({
    sort() {
      return this;
    },
    limit() {
      return this;
    },
    toArray: async () => [],
  });

  const collections: Record<string, unknown> = {
    orders: {
      find(filter: {
        payed?: boolean;
        payedCheckTimestamp?: { $exists?: boolean };
        timestamp?: { $gte?: number; $lte?: number };
      }) {
        let matched = orders.filter((o) => {
          if (filter.payed !== undefined && o.payed !== filter.payed) return false;
          if (
            filter.payedCheckTimestamp?.$exists === false &&
            o.payedCheckTimestamp !== undefined
          ) {
            return false;
          }
          if (filter.timestamp?.$gte !== undefined && o.timestamp < filter.timestamp.$gte) {
            return false;
          }
          if (filter.timestamp?.$lte !== undefined && o.timestamp > filter.timestamp.$lte) {
            return false;
          }
          return true;
        });
        return {
          sort() {
            matched = [...matched].sort((a, b) => a.timestamp - b.timestamp);
            return this;
          },
          limit(n: number) {
            matched = matched.slice(0, n);
            return this;
          },
          async toArray() {
            return matched.map((o) => ({ ...o }));
          },
        };
      },
      async findOne(filter: Record<string, unknown>) {
        const found = orders.find((o) => matchesOrderId(o, filter));
        return found ? { ...found } : null;
      },
      async findOneAndUpdate(
        filter: Record<string, unknown>,
        update: { $set?: Partial<StoredOrder> },
      ) {
        const found = orders.find((o) => {
          if (!matchesOrderId(o, filter)) return false;
          if (filter.payed !== undefined && o.payed !== filter.payed) return false;
          return true;
        });
        if (!found) return null;
        if (update.$set) Object.assign(found, update.$set);
        return { ...found };
      },
      async updateOne(filter: Record<string, unknown>, update: { $set?: Partial<StoredOrder> }) {
        const found = orders.find((o) => {
          if (!matchesOrderId(o, filter)) return false;
          if (filter.payed !== undefined && o.payed !== filter.payed) return false;
          return true;
        });
        if (!found) return { matchedCount: 0, modifiedCount: 0 };
        if (update.$set) Object.assign(found, update.$set);
        return { matchedCount: 1, modifiedCount: 1 };
      },
    },
    cash: {
      async findOne(filter: { orderId?: string }) {
        return cash.find((c) => c.orderId === filter.orderId) ?? null;
      },
      async insertOne(doc: Record<string, unknown>) {
        cash.push({ ...doc });
        return { insertedId: doc._id };
      },
    },
    users: {
      async updateOne(filter: { _id?: unknown }, update: { $set?: Record<string, unknown> }) {
        const found = users.find((u) => String(u._id) === String(filter._id));
        if (found && update.$set) Object.assign(found, update.$set);
        return { matchedCount: found ? 1 : 0, modifiedCount: found ? 1 : 0 };
      },
    },
    treatments: { find: emptyFind },
    products: { find: emptyFind },
    bonus: { find: emptyFind },
    "beauty-parties": { find: emptyFind },
    centers: { find: emptyFind },
  };

  return {
    db: {
      collection(name: string) {
        return collections[name] ?? { find: emptyFind };
      },
    } as unknown as Db,
    orders,
    cash,
    users,
  };
}

function createMockSabadell(
  responses: Record<string, SabadellOrderInfoResponse | Error>,
  isConfigured = true,
): SabadellClient {
  return {
    isConfigured,
    terminal: 12345,
    jetId: "jet-test",
    testMode: true,
    signReturnToken: () => "tok",
    verifyReturnToken: () => false,
    addUser: vi.fn(),
    executePurchase: vi.fn(),
    orderInfo: vi.fn(async (orderId: string) => {
      const res = responses[orderId];
      if (res instanceof Error) throw res;
      if (!res) {
        return { errorCode: 1001 };
      }
      return res;
    }),
  };
}

function createMockMailer() {
  const sent: SendEmailPayload[] = [];
  const mailer: AuthMailer = {
    isConfigured: true,
    sendEmail: vi.fn(async (payload: SendEmailPayload) => {
      sent.push(payload);
    }),
  };
  return { mailer, sent };
}

describe("reconcileSabadellPayments", () => {
  const NOW = 1_760_000_000_000;
  const MIN = 60_000;
  const HOUR = 60 * MIN;
  const DAY = 24 * HOUR;

  it("skips when Sabadell gateway is not configured", async () => {
    const { db } = createMockDb({ orders: [] });
    const sabadell = createMockSabadell({}, false);

    const result = await reconcileSabadellPayments({
      db,
      sabadell,
      webOrigin: "https://inandoutbelleza.es",
      nowMs: NOW,
    });

    expect(result.skipped).toBe(true);
    expect(result.scanned).toBe(0);
    expect(sabadell.orderInfo).not.toHaveBeenCalled();
  });

  it("confirms completed orphaned order, inserts cash, and notifies customer + webmaster", async () => {
    const orderObjectId = new ObjectId();
    const orderId = orderObjectId.toHexString();
    const userObjectId = new ObjectId();
    const userId = userObjectId.toHexString();

    const { db, orders, cash, users } = createMockDb({
      orders: [
        {
          _id: orderObjectId,
          amount: 4500,
          cart: [{ id: "TRT-1", used: false }],
          gifts: [],
          created: new Date(NOW - 20 * MIN).toISOString(),
          timestamp: NOW - 20 * MIN,
          email: "cliente@example.com",
          payed: false,
          userId,
          locale: "es",
        },
      ],
      users: [{ _id: userObjectId, email: "cliente@example.com", isSmartInactive: true }],
    });

    const sabadell = createMockSabadell({
      [orderId]: {
        errorCode: 0,
        payment: {
          order: orderId,
          terminal: 12345,
          amount: "4500",
          currency: "EUR",
          state: 1,
          stateName: "Completado",
          response: "OK",
          authCode: "AUTH123",
        },
      },
    });
    const { mailer, sent } = createMockMailer();

    const result = await reconcileSabadellPayments({
      db,
      sabadell,
      mailer,
      webOrigin: "https://inandoutbelleza.es",
      webmasterEmail: "admin@inandoutbelleza.es",
      nowMs: NOW,
    });

    expect(result.skipped).toBe(false);
    expect(result.scanned).toBe(1);
    expect(result.confirmed).toBe(1);
    expect(result.confirmedOrderIds).toEqual([orderId]);

    expect(orders[0]?.payed).toBe(true);
    expect(orders[0]?.payedCheckTimestamp).toBe(NOW);
    expect(orders[0]?.reconciledByCron).toBe(true);
    expect(cash).toHaveLength(1);
    expect(cash[0]?.amount).toBe(45);
    expect(cash[0]?.orderId).toBe(orderId);
    expect(users[0]?.isSmartInactive).toBe(false);

    // 1 customer receipt email + 1 webmaster alert email
    expect(sent).toHaveLength(2);
    expect(sent.map((m) => m.to)).toEqual(["cliente@example.com", "admin@inandoutbelleza.es"]);
  });

  it("respects 5m grace period, defers young unpaid orders, and closes orders older than 2h", async () => {
    const tooRecentId = new ObjectId().toHexString();
    const youngUnpaidId = new ObjectId().toHexString();
    const oldUnpaidId = new ObjectId().toHexString();
    const ancientId = new ObjectId().toHexString();

    const { db, orders } = createMockDb({
      orders: [
        {
          _id: tooRecentId,
          amount: 2000,
          cart: [],
          created: "",
          timestamp: NOW - 2 * MIN, // inside 5m grace period -> ignored
          email: "a@example.com",
          payed: false,
          userId: "u1",
        },
        {
          _id: youngUnpaidId,
          amount: 2000,
          cart: [],
          created: "",
          timestamp: NOW - 30 * MIN, // between 5m and 2h -> defer, do NOT mark checked
          email: "b@example.com",
          payed: false,
          userId: "u2",
        },
        {
          _id: oldUnpaidId,
          amount: 2000,
          cart: [],
          created: "",
          timestamp: NOW - 3 * HOUR, // older than 2h -> mark payedCheckTimestamp
          email: "c@example.com",
          payed: false,
          userId: "u3",
        },
        {
          _id: ancientId,
          amount: 2000,
          cart: [],
          created: "",
          timestamp: NOW - 10 * DAY, // older than 7d lookback -> ignored
          email: "d@example.com",
          payed: false,
          userId: "u4",
        },
      ],
    });

    const sabadell = createMockSabadell({
      [youngUnpaidId]: { errorCode: 0, payment: { state: 0, stateName: "Pendiente" } },
      [oldUnpaidId]: { errorCode: 0, payment: { state: 2, stateName: "Denegado" } },
    });

    const result = await reconcileSabadellPayments({
      db,
      sabadell,
      webOrigin: "https://inandoutbelleza.es",
      nowMs: NOW,
    });

    expect(result.scanned).toBe(2);
    expect(result.deferred).toBe(1);
    expect(result.markedUnpaid).toBe(1);
    expect(result.confirmed).toBe(0);

    expect(orders.find((o) => o._id === tooRecentId)?.payedCheckTimestamp).toBeUndefined();
    expect(orders.find((o) => o._id === youngUnpaidId)?.payedCheckTimestamp).toBeUndefined();
    expect(orders.find((o) => o._id === oldUnpaidId)?.payedCheckTimestamp).toBe(NOW);
    expect(orders.find((o) => o._id === ancientId)?.payedCheckTimestamp).toBeUndefined();
  });

  it("does not close order on transient network errors so it retries on next run", async () => {
    const orderId = new ObjectId().toHexString();
    const { db, orders } = createMockDb({
      orders: [
        {
          _id: orderId,
          amount: 3000,
          cart: [],
          created: "",
          timestamp: NOW - 4 * HOUR,
          email: "net@example.com",
          payed: false,
          userId: "u1",
        },
      ],
    });

    const sabadell = createMockSabadell({
      [orderId]: new Error("ETIMEDOUT"),
    });

    const result = await reconcileSabadellPayments({
      db,
      sabadell,
      webOrigin: "https://inandoutbelleza.es",
      nowMs: NOW,
    });

    expect(result.errors).toBe(1);
    expect(result.markedUnpaid).toBe(0);
    expect(orders[0]?.payedCheckTimestamp).toBeUndefined();
  });

  it("flags amount mismatch without confirming order and alerts webmaster", async () => {
    const orderId = new ObjectId().toHexString();
    const { db, orders, cash } = createMockDb({
      orders: [
        {
          _id: orderId,
          amount: 5000,
          cart: [],
          created: "",
          timestamp: NOW - 30 * MIN,
          email: "mismatch@example.com",
          payed: false,
          userId: "u1",
        },
      ],
    });

    const sabadell = createMockSabadell({
      [orderId]: {
        errorCode: 0,
        payment: {
          order: orderId,
          terminal: 12345,
          amount: "100", // mismatch vs 5000
          currency: "EUR",
          state: 1,
          stateName: "Completado",
          response: "OK",
        },
      },
    });
    const { mailer, sent } = createMockMailer();

    const result = await reconcileSabadellPayments({
      db,
      sabadell,
      mailer,
      webOrigin: "https://inandoutbelleza.es",
      webmasterEmail: "admin@inandoutbelleza.es",
      nowMs: NOW,
    });

    expect(result.mismatches).toBe(1);
    expect(result.confirmed).toBe(0);
    expect(orders[0]?.payed).toBe(false);
    expect(orders[0]?.payedCheckTimestamp).toBe(NOW);
    expect(orders[0]?.sabadellReconcileError).toContain("amount mismatch");
    expect(cash).toHaveLength(0);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.subject).toContain("Mismatch Alert");
  });
});
