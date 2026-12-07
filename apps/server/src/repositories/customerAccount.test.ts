import type { Db } from "mongodb";
import { describe, expect, it, vi } from "vitest";
import {
  fetchCustomerAccountOverview,
  findLegacyUserByEmail,
  resolveAuthenticatedCustomer,
  updateCustomerProfile,
} from "./customerAccount.js";

function createAccountFakeDb() {
  const userUpdates: Array<{ filter: unknown; update: unknown }> = [];
  const legacyUpdates: Array<{ filter: unknown; update: unknown }> = [];
  const newsletterSyncUpdates: Array<{ filter: unknown; update: unknown }> = [];

  const legacyDoc = {
    _id: "641f447ae6e56816dae57001",
    created: 1700000000000,
    email: "lucia@example.com",
    name: "Lucia",
    surname: "Gomez",
    tel: "611223344",
    lang: "es",
    notifications: {
      bookReminder: "email",
      promotions: "email",
    },
  };

  const db = {
    collection(name: string) {
      if (name === "users") {
        return {
          findOne: vi.fn(async (filter: Record<string, unknown>) => {
            const serialized = JSON.stringify(filter);
            if (serialized.includes("lucia@example.com") || serialized.includes(legacyDoc._id)) {
              return legacyDoc;
            }
            return null;
          }),
          updateOne: vi.fn(async (filter: unknown, update: unknown) => {
            legacyUpdates.push({ filter, update });
            return { modifiedCount: 1 };
          }),
        };
      }
      if (name === "user") {
        return {
          findOne: vi.fn(async (filter: Record<string, unknown>) => {
            const serialized = JSON.stringify(filter);
            if (serialized.includes("ba-user-2")) {
              return {
                id: "ba-user-2",
                email: "lucia@example.com",
                name: "Imp",
                emailVerified: false,
                role: "customer",
              };
            }
            return {
              id: "ba-user-1",
              email: "lucia@example.com",
              name: "lucia",
              emailVerified: true,
              role: "customer",
            };
          }),
          updateOne: vi.fn(async (filter: unknown, update: unknown) => {
            userUpdates.push({ filter, update });
            return { modifiedCount: 1 };
          }),
        };
      }
      if (name === "bookings") {
        return {
          find: () => ({
            sort: () => ({
              limit: () => ({
                toArray: async () => [
                  {
                    _id: "bkg-1",
                    summary: "Cejas con hilo",
                    start: 1735000000000,
                    end: 1735001200000,
                    duration: 20,
                    treatments: ["TRT-47"],
                    label: "Salitre",
                    source: "client",
                    worker: { label: "Marta" },
                  },
                  {
                    _id: "bkg-2",
                    summary: "Pedicura Permanente",
                    start: 1735002000000,
                    end: 1735005600000,
                    duration: 1,
                    treatments: ["TRT-50"],
                    label: "Salitre",
                    source: "client",
                    worker: { label: "Laura" },
                  },
                ],
              }),
            }),
          }),
        };
      }
      if (name === "bonus") {
        return {
          find: () => ({
            sort: () => ({
              limit: () => ({
                toArray: async () => [
                  {
                    _id: "bns-1",
                    title: "Bono Cejas x5",
                    created: 1730000000000,
                    credit: 0,
                    finished: false,
                    treatments: ["TRT-47", "TRT-47", "TRT-47", "TRT-47", "TRT-47"],
                    transactions: [{ treatmentId: "TRT-47", created: 1731000000000 }],
                  },
                ],
              }),
            }),
          }),
        };
      }
      if (name === "orders") {
        return {
          find: () => ({
            sort: () => ({
              limit: () => ({
                toArray: async () => [
                  {
                    _id: "ord-1",
                    amount: 85,
                    created: "2026-10-01",
                    timestamp: 1730000000000,
                    payed: true,
                    cart: [{ id: "TRT-47", used: false }],
                    gifts: [{ id: "ord-1-0", name: "Ana", amount: 85 }],
                  },
                ],
              }),
            }),
          }),
        };
      }
      if (name === "newsletter_subscribers") {
        return {
          findOne: async () => null,
          updateOne: vi.fn(async (filter: unknown, update: unknown) => {
            newsletterSyncUpdates.push({ filter, update });
            return { matchedCount: 0, modifiedCount: 0, upsertedCount: 1 };
          }),
        };
      }
      throw new Error(`Unexpected collection: ${name}`);
    },
  } as unknown as Db;

  return { db, userUpdates, legacyUpdates, newsletterSyncUpdates, legacyDoc };
}

describe("customerAccount repository", () => {
  it("finds legacy users case-insensitively", async () => {
    const { db } = createAccountFakeDb();
    const found = await findLegacyUserByEmail(db, "  LUCIA@EXAMPLE.COM ");
    expect(found?._id).toBe("641f447ae6e56816dae57001");
    expect(found?.tel).toBe("611223344");
  });

  it("links verified Better Auth user to legacy users._id automatically", async () => {
    const { db, userUpdates } = createAccountFakeDb();
    const resolved = await resolveAuthenticatedCustomer(db, {
      id: "ba-user-1",
      email: "lucia@example.com",
      name: "lucia",
      emailVerified: true,
    });

    expect(resolved.legacyUserId).toBe("641f447ae6e56816dae57001");
    expect(resolved.phone).toBe("611223344");
    expect(resolved.surname).toBe("Gomez");
    expect(resolved.preferredLocale).toBe("es");
    expect(resolved.notifications).toEqual({ bookReminder: "email", promotions: "email" });
    expect(userUpdates).toHaveLength(1);
  });

  it("does not link legacy data when email is not yet verified", async () => {
    const { db, userUpdates } = createAccountFakeDb();
    const resolved = await resolveAuthenticatedCustomer(db, {
      id: "ba-user-2",
      email: "lucia@example.com",
      name: "Imp",
      emailVerified: false,
    });

    expect(resolved.legacyUserId).toBeNull();
    expect(resolved.notifications).toBeNull();
    expect(userUpdates).toHaveLength(0);
  });

  it("loads bookings, bonuses, and orders for a linked verified customer", async () => {
    const { db } = createAccountFakeDb();
    const customer = await resolveAuthenticatedCustomer(db, {
      id: "ba-user-1",
      email: "lucia@example.com",
      name: "Lucia Gomez",
      emailVerified: true,
    });

    const overview = await fetchCustomerAccountOverview(db, customer);
    expect(overview.bookings).toHaveLength(2);
    expect(overview.bookings[0]?.workerName).toBe("Marta");
    expect(overview.bookings[0]?.duration).toBe(20);
    expect(overview.bookings[1]?.duration).toBe(60);
    expect(overview.bonuses[0]?.remainingTreatments).toBe(4);
    expect(overview.orders[0]?.gifts[0]?.id).toBe("ord-1-0");
  });

  it("updates both Better Auth user and linked legacy user profile", async () => {
    const { db, userUpdates, legacyUpdates, newsletterSyncUpdates } = createAccountFakeDb();
    const updated = await updateCustomerProfile(
      db,
      {
        id: "ba-user-1",
        email: "lucia@example.com",
        name: "Lucia",
        emailVerified: true,
      },
      {
        name: "Lucia Maria",
        surname: "Gomez Ruiz",
        phone: "699887766",
        preferredLocale: "en",
        notifications: { bookReminder: "push", promotions: "none" },
      },
    );

    expect(updated.name).toBe("Lucia Maria");
    expect(updated.phone).toBe("699887766");
    expect(updated.preferredLocale).toBe("en");
    expect(userUpdates.length).toBeGreaterThanOrEqual(1);
    expect(legacyUpdates).toHaveLength(1);
    expect(newsletterSyncUpdates).toHaveLength(1);
  });
});
