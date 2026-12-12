import type { Db } from "mongodb";
import { describe, expect, it, vi } from "vitest";
import {
  AccountDeletionBlockedError,
  assertCustomerEligibleForDeletion,
  deleteCustomerAccount,
  fetchCustomerAccountOverview,
  findLegacyUserByEmail,
  requestCustomerOrderInvoice,
  resolveAuthenticatedCustomer,
  updateCustomerProfile,
} from "./customerAccount.js";
import type { AuthMailer, SendEmailPayload } from "../auth/mailer.js";
import { createBillTokenService } from "../pdf/billToken.js";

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
                    amount: 8500,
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
    expect(overview.orders[0]?.amount).toBe(85);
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

  it("blocks GDPR deletion for future appointments or non-customer roles and erases/anonymizes all PII otherwise", async () => {
    const now = 1_750_000_000_000;
    const sentEmails: SendEmailPayload[] = [];
    const mailer: AuthMailer = {
      isConfigured: true,
      sendEmail: async (payload) => {
        sentEmails.push(payload);
      },
    };

    const createDeletionFakeDb = (bookingDocs: Array<Record<string, unknown>>) => {
      const state = {
        sessions: [{ userId: "ba-user-1" }],
        accounts: [{ userId: "ba-user-1" }],
        verifications: [{ value: "ba-user-1" }],
        baUsers: [{ id: "ba-user-1", email: "lucia@example.com" }],
        legacyUsers: [
          {
            _id: "641f447ae6e56816dae57001",
            email: "Lucia@Example.com",
            _email: "Lucia@Example.com",
            name: "Lucia",
            surname: "Gomez",
            tel: "611223344",
            hash: "secret-hash",
            notes: "VIP client",
            ip: "1.2.3.4",
            privacy: true,
            active: true,
            notifications: { bookReminder: "email", promotions: "email" },
          },
        ],
        bookings: bookingDocs.map((d) => ({ ...d })),
        newsletterSubscribers: [{ email: "lucia@example.com", status: "subscribed" }],
      };

      const db = {
        collection(name: string) {
          if (name === "bookings") {
            return {
              find: (filter: Record<string, unknown>) => ({
                limit: () => ({
                  toArray: async () => {
                    const gt = (filter.start as { $gt?: number } | undefined)?.$gt ?? 0;
                    return state.bookings.filter((b) => (b.start as number) > gt);
                  },
                }),
              }),
              updateMany: async (
                filter: Record<string, unknown>,
                update: { $set?: Record<string, unknown> },
              ) => {
                const lte = (filter.start as { $lte?: number } | undefined)?.$lte ?? Infinity;
                let modifiedCount = 0;
                for (const b of state.bookings) {
                  if ((b.start as number) <= lte) {
                    Object.assign(b, update.$set ?? {});
                    modifiedCount += 1;
                  }
                }
                return { modifiedCount };
              },
            };
          }
          if (name === "session") {
            return {
              deleteMany: async () => {
                const count = state.sessions.length;
                state.sessions = [];
                return { deletedCount: count };
              },
            };
          }
          if (name === "account") {
            return {
              deleteMany: async () => {
                const count = state.accounts.length;
                state.accounts = [];
                return { deletedCount: count };
              },
            };
          }
          if (name === "verification") {
            return {
              deleteMany: async () => {
                const count = state.verifications.length;
                state.verifications = [];
                return { deletedCount: count };
              },
            };
          }
          if (name === "user") {
            return {
              deleteMany: async () => {
                const count = state.baUsers.length;
                state.baUsers = [];
                return { deletedCount: count };
              },
            };
          }
          if (name === "users") {
            return {
              updateMany: async (
                _filter: Record<string, unknown>,
                update: { $set?: Record<string, unknown> },
              ) => {
                for (const doc of state.legacyUsers) {
                  Object.assign(doc, update.$set ?? {});
                }
                return { modifiedCount: state.legacyUsers.length };
              },
            };
          }
          if (name === "newsletter_subscribers") {
            return {
              deleteMany: async (filter: { email?: string }) => {
                const before = state.newsletterSubscribers.length;
                state.newsletterSubscribers = state.newsletterSubscribers.filter(
                  (sub) => sub.email !== filter.email,
                );
                return { deletedCount: before - state.newsletterSubscribers.length };
              },
            };
          }
          throw new Error(`Unexpected collection: ${name}`);
        },
      } as unknown as Db;

      return { db, state };
    };

    const customer = {
      id: "ba-user-1",
      email: "lucia@example.com",
      name: "Lucia",
      surname: "Gomez",
      phone: "611223344",
      emailVerified: true,
      role: "customer" as const,
      legacyUserId: "641f447ae6e56816dae57001",
      preferredLocale: "es" as const,
      notifications: { bookReminder: "email" as const, promotions: "email" as const },
    };

    // Blocks staff/admin accounts from self-deletion
    const { db: staffDb } = createDeletionFakeDb([]);
    await expect(
      assertCustomerEligibleForDeletion(staffDb, { ...customer, role: "worker" }, now),
    ).rejects.toThrow(AccountDeletionBlockedError);

    // Blocks deletion when future appointment exists
    const { db: futureDb, state: futureState } = createDeletionFakeDb([
      { _id: "b-future", email: "Lucia@Example.com", start: now + 60_000, end: now + 120_000 },
    ]);
    const blockedRes = await deleteCustomerAccount(futureDb, customer, { mailer, nowMs: now });
    expect(blockedRes.isErr()).toBe(true);
    expect(blockedRes._unsafeUnwrapErr().code).toBe("CONFLICT");
    expect(futureState.baUsers).toHaveLength(1);
    expect(futureState.legacyUsers[0]?.email).toBe("Lucia@Example.com");

    // Allows deletion when only past appointments exist, erasing auth/newsletter and anonymizing PII
    const { db: okDb, state: okState } = createDeletionFakeDb([
      { _id: "b-past", email: "Lucia@Example.com", start: now - 120_000, end: now - 60_000 },
    ]);
    const deletedRes = await deleteCustomerAccount(okDb, customer, { mailer, nowMs: now });
    expect(deletedRes.isOk()).toBe(true);
    expect(deletedRes._unsafeUnwrap()).toEqual({ deleted: true });
    expect(okState.sessions).toHaveLength(0);
    expect(okState.accounts).toHaveLength(0);
    expect(okState.verifications).toHaveLength(0);
    expect(okState.baUsers).toHaveLength(0);
    expect(okState.newsletterSubscribers).toHaveLength(0);
    expect(okState.bookings[0]?.email).toBe("");
    expect(okState.legacyUsers[0]).toMatchObject({
      deleted: true,
      active: false,
      privacy: false,
      email: "",
      _email: "",
      name: "Cuenta eliminada",
      surname: "",
      tel: "",
      hash: "",
      notes: "",
    });
    expect(sentEmails).toHaveLength(1);
    expect(sentEmails[0]?.to).toBe("lucia@example.com");

    // Unverified Better Auth account cannot touch legacy users, newsletter, or trigger email
    const { db: unverifiedDb, state: unverifiedState } = createDeletionFakeDb([]);
    const unverifiedRes = await deleteCustomerAccount(
      unverifiedDb,
      { ...customer, emailVerified: false, legacyUserId: null },
      { mailer, nowMs: now },
    );
    expect(unverifiedRes.isOk()).toBe(true);
    expect(unverifiedState.baUsers).toHaveLength(0);
    expect(unverifiedState.legacyUsers[0]?.email).toBe("Lucia@Example.com");
    expect(unverifiedState.newsletterSubscribers).toHaveLength(1);
    expect(sentEmails).toHaveLength(1);
  });

  it("resolves treatment descriptions, workerName, and centerLabel for studio-created bookings without leaking internal notes", async () => {
    const startMs = Date.UTC(2026, 11, 10, 9, 0, 0);
    const endMs = startMs + 60 * 60_000;
    const shiftSlot = {
      centerIndex: 0,
      workerIndex: 2,
      from: 9 * 60,
      to: 18 * 60,
      created: 1700000000000,
    };

    const studioBookings = [
      {
        _id: "bkg-admin-1",
        summary: "Nota interna confidencial",
        label: "Cliente VIP llega 5 min tarde",
        start: startMs,
        end: endMs,
        duration: 60,
        treatments: ["TRT-130"],
        workerId: "WRK-2",
        source: "admin",
        email: "lucia@example.com",
        clientId: "641f447ae6e56816dae57001",
      },
      {
        _id: "bkg-admin-process",
        summary: "",
        start: startMs + 86_400_000,
        end: endMs + 86_400_000,
        duration: 45,
        processId: 7,
        workerId: "WRK-2",
        source: "admin",
        email: "lucia@example.com",
        clientId: "641f447ae6e56816dae57001",
      },
    ];

    const createStudioOverviewDb = () =>
      ({
        collection: (name: string) => {
          if (name === "user") {
            return {
              findOne: async () => ({
                _id: "641f447ae6e56816dae57001",
                email: "lucia@example.com",
                name: "Lucia",
                surname: "Gomez",
                tel: "611223344",
                lang: "es",
              }),
            };
          }
          if (name === "bookings") {
            return {
              find: () => ({
                sort: () => ({
                  limit: () => ({
                    toArray: async () => studioBookings,
                  }),
                }),
              }),
            };
          }
          if (name === "bonus" || name === "orders") {
            return {
              find: () => ({
                sort: () => ({
                  limit: () => ({
                    toArray: async () => [],
                  }),
                }),
              }),
            };
          }
          if (name === "treatments") {
            return {
              find: () => ({
                toArray: async () => [
                  {
                    id: "TRT-130",
                    title: "Laminado de cejas",
                    translations: { en: { title: "Brow lamination" } },
                  },
                  {
                    id: "TRT-200",
                    title: "Tinte de pestañas",
                    translations: { en: { title: "Eyelash tint" } },
                  },
                ],
              }),
            };
          }
          if (name === "processes") {
            return {
              find: () => ({
                toArray: async () => [{ processId: 7, treatments: ["TRT-130", "TRT-200"] }],
              }),
            };
          }
          if (name === "workers") {
            return {
              find: () => ({
                toArray: async () => [{ id: "WRK-2", index: 2, label: "Laura" }],
              }),
            };
          }
          if (name === "centers") {
            return {
              find: () => ({
                toArray: async () => [{ index: 0, label: "Salitre" }],
              }),
            };
          }
          if (name === "calendars") {
            return {
              find: () => ({
                sort: () => ({
                  toArray: async () => [
                    {
                      _id: "cal-2026",
                      from: Date.UTC(2026, 0, 1),
                      to: Date.UTC(2026, 11, 31, 23, 59, 59),
                      weeks: [
                        {
                          created: 1700000000000,
                          days: [
                            [shiftSlot],
                            [shiftSlot],
                            [shiftSlot],
                            [shiftSlot],
                            [shiftSlot],
                            [shiftSlot],
                            [shiftSlot],
                          ],
                        },
                      ],
                      exceptions: [],
                    },
                  ],
                }),
              }),
            };
          }
          throw new Error(`Unexpected collection: ${name}`);
        },
      }) as unknown as Db;

    const esOverview = await fetchCustomerAccountOverview(createStudioOverviewDb(), {
      id: "ba-user-1",
      email: "lucia@example.com",
      name: "Lucia",
      surname: "Gomez",
      phone: "611223344",
      emailVerified: true,
      role: "customer",
      legacyUserId: "641f447ae6e56816dae57001",
      preferredLocale: "es",
      notifications: { bookReminder: "email", promotions: "email" },
    });

    expect(esOverview.bookings[0]).toMatchObject({
      id: "bkg-admin-1",
      summary: "Laminado de cejas",
      treatments: ["TRT-130"],
      workerName: "Laura",
      centerLabel: "Salitre",
      source: "admin",
    });
    expect(esOverview.bookings[0]?.summary).not.toContain("confidencial");
    expect(esOverview.bookings[0]?.centerLabel).not.toContain("VIP");

    expect(esOverview.bookings[1]).toMatchObject({
      id: "bkg-admin-process",
      summary: "Laminado de cejas, Tinte de pestañas",
      workerName: "Laura",
      centerLabel: "Salitre",
      source: "admin",
    });

    const enOverview = await fetchCustomerAccountOverview(createStudioOverviewDb(), {
      id: "ba-user-1",
      email: "lucia@example.com",
      name: "Lucia",
      surname: "Gomez",
      phone: "611223344",
      emailVerified: true,
      role: "customer",
      legacyUserId: "641f447ae6e56816dae57001",
      preferredLocale: "en",
      notifications: { bookReminder: "email", promotions: "email" },
    });

    expect(enOverview.bookings[0]?.summary).toBe("Brow lamination");
    expect(enOverview.bookings[1]?.summary).toBe("Brow lamination, Eyelash tint");
  });
});

describe("requestCustomerOrderInvoice", () => {
  it("generates a sequential day invoice, sends the signed PDF email, and rejects unpaid or foreign orders", async () => {
    const clientId = "641f447ae6e56816dae57001";
    const orderTs = Date.UTC(2026, 11, 11, 15, 44, 0); // 2026-12-11 16:44 Europe/Madrid
    const cashRow: Record<string, unknown> = {
      _id: "cash-1",
      clientId,
      date: orderTs,
      amount: 60.99,
      description: "Pedido online #DBBB02A0",
      user: "online",
      isDeposit: false,
    };
    const orders: Array<Record<string, unknown>> = [
      {
        _id: "693a1234567890abcdef02a0",
        clientId,
        amount: 6099,
        timestamp: orderTs,
        payed: true,
        cart: [{ id: "p1" }],
      },
      {
        _id: "693a1234567890abcdef02b1",
        clientId,
        amount: 2500,
        timestamp: orderTs,
        payed: false,
        cart: [{ id: "p2" }],
      },
    ];
    const communications: Array<Record<string, unknown>> = [];
    const sentEmails: SendEmailPayload[] = [];

    const db = {
      collection(name: string) {
        if (name === "orders") {
          return {
            findOne: async (filter: { $and?: Array<{ $or?: Array<{ _id?: unknown }> }> }) => {
              const idCandidate = filter.$and?.[0]?.$or?.[0]?._id;
              const targetId = idCandidate ? String(idCandidate) : "";
              return orders.find((o) => String(o._id) === targetId) ?? null;
            },
            find: () => ({
              toArray: async () => [],
            }),
          };
        }
        if (name === "users") {
          return {
            findOne: async () => ({
              _id: clientId,
              name: "Lucia",
              surname: "Gomez",
              email: "lucia@example.com",
            }),
          };
        }
        if (name === "centers") {
          return {
            findOne: async () => ({ id: "salitre", billRef: "14" }),
          };
        }
        if (name === "cash") {
          return {
            find: () => ({
              sort: () => ({ toArray: async () => [cashRow] }),
              toArray: async () => [cashRow],
            }),
            updateMany: async (_filter: unknown, update: { $set?: Record<string, unknown> }) => {
              Object.assign(cashRow, update.$set ?? {});
              return { matchedCount: 1, modifiedCount: 1 };
            },
          };
        }
        if (name === "communications") {
          return {
            insertOne: async (doc: Record<string, unknown>) => {
              communications.push(doc);
              return { insertedId: doc._id };
            },
          };
        }
        return {
          find: () => ({ sort: () => ({ limit: () => ({ toArray: async () => [] }) }) }),
        };
      },
    } as unknown as Db;

    const customer = {
      id: "auth-u1",
      email: "lucia@example.com",
      name: "Lucia",
      surname: "Gomez",
      phone: "611223344",
      emailVerified: true,
      role: "customer" as const,
      legacyUserId: clientId,
      preferredLocale: "es" as const,
      notifications: { bookReminder: "email" as const, promotions: "email" as const },
    };

    const billTokens = createBillTokenService("test-secret-key-for-bills");
    const mailer: AuthMailer = {
      isConfigured: true,
      sendEmail: async (payload) => {
        sentEmails.push(payload);
      },
    };

    const result = await requestCustomerOrderInvoice(
      db,
      customer,
      {
        orderId: "693a1234567890abcdef02a0",
        billInfo: {
          name: "Lucia Gomez SL",
          nif: "B12345678",
          address: "Calle Larios 10",
          city: "Malaga",
          cap: "29005",
        },
      },
      {
        billTokens,
        mailer,
        apiOrigin: "https://api.inoutbelleza.es",
      },
    );

    expect(result.isOk()).toBe(true);
    if (result.isOk()) {
      expect(result.value.sent).toBe(true);
      expect(result.value.dateStr).toBe("2026-12-11");
      expect(result.value.billNumber).toBe("14000001");
      expect(result.value.email).toBe("lucia@example.com");
      expect(result.value.downloadPath).toContain("/api/pdf/bill/");
      expect(result.value.pdfUrl).toContain("https://api.inoutbelleza.es/api/pdf/bill/");
    }

    expect(sentEmails).toHaveLength(1);
    expect(sentEmails[0]?.to).toBe("lucia@example.com");
    expect(communications).toHaveLength(1);
    expect(communications[0]?.action).toBe("dayBill");

    // Unpaid order should be rejected
    const unpaidResult = await requestCustomerOrderInvoice(
      db,
      customer,
      {
        orderId: "693a1234567890abcdef02b1",
        billInfo: {
          name: "Lucia Gomez SL",
          nif: "B12345678",
          address: "Calle Larios 10",
          city: "Malaga",
          cap: "29005",
        },
      },
      { billTokens, mailer },
    );
    expect(unpaidResult.isErr()).toBe(true);
    if (unpaidResult.isErr()) {
      expect(unpaidResult.error.code).toBe("BAD_REQUEST");
    }
  });
});
