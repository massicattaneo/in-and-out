import type { AuthSessionUser } from "@in-and-out/domain";
import type { Db } from "mongodb";
import { describe, expect, it, vi } from "vitest";
import {
  dismissAppointmentFeedback,
  findPendingAppointmentFeedback,
  listPublicReviews,
  submitCustomerReview,
} from "./reviews.js";

const CUSTOMER: AuthSessionUser = {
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
};

function createReviewsFakeDb(
  options: {
    reviews?: Array<Record<string, unknown>>;
    bookings?: Array<Record<string, unknown>>;
    userDoc?: Record<string, unknown> | null;
  } = {},
) {
  const reviews = [...(options.reviews ?? [])];
  const bookings = [...(options.bookings ?? [])];
  const userDoc = options.userDoc ?? { id: CUSTOMER.id };
  const userUpdates: Array<{ filter: unknown; update: unknown }> = [];

  const db = {
    collection(name: string) {
      if (name === "reviews") {
        return {
          find: (filter: Record<string, unknown> = {}) => {
            const matched = reviews.filter((doc) => {
              if (filter.bookingId && doc.bookingId !== filter.bookingId) return false;
              if (Array.isArray(filter.$or)) {
                return filter.$or.some((clause: Record<string, unknown>) => {
                  if (clause.bookingId && doc.bookingId === clause.bookingId) return true;
                  if (clause.userId && typeof clause.userId === "object") {
                    const inList = (clause.userId as { $in?: string[] }).$in ?? [];
                    const gte = (clause.created as { $gte?: number } | undefined)?.$gte ?? 0;
                    return (
                      inList.includes(String(doc.userId)) &&
                      typeof doc.created === "number" &&
                      doc.created >= gte
                    );
                  }
                  return false;
                });
              }
              return true;
            });
            return {
              sort: () => ({
                toArray: async () =>
                  [...matched].sort((a, b) => Number(b.created ?? 0) - Number(a.created ?? 0)),
              }),
              limit: (n: number) => ({
                toArray: async () => matched.slice(0, n),
              }),
            };
          },
          insertOne: vi.fn(async (doc: Record<string, unknown>) => {
            const insertedId = `rev-${reviews.length + 1}`;
            reviews.push({ _id: insertedId, ...doc });
            return { insertedId };
          }),
        };
      }

      if (name === "bookings") {
        return {
          find: (filter: Record<string, unknown> = {}) => {
            const endLte = (filter.end as { $lte?: number } | undefined)?.$lte;
            const matched = bookings.filter((doc) => {
              if (endLte !== undefined && Number(doc.end ?? 0) > endLte) return false;
              if (Array.isArray(filter.$and)) {
                const idClause = filter.$and[0] as {
                  _id?: unknown;
                  $or?: Array<{ _id?: unknown }>;
                };
                const targetId = idClause._id ?? idClause.$or?.[1]?._id ?? idClause.$or?.[0]?._id;
                if (targetId && String(doc._id) !== String(targetId)) return false;
              }
              return true;
            });
            return {
              sort: () => ({
                limit: (n: number) => ({
                  toArray: async () =>
                    [...matched]
                      .sort((a, b) => Number(b.end ?? 0) - Number(a.end ?? 0))
                      .slice(0, n),
                }),
              }),
              limit: (n: number) => ({
                toArray: async () => matched.slice(0, n),
              }),
            };
          },
        };
      }

      if (name === "user") {
        return {
          findOne: vi.fn(async () => userDoc),
          updateOne: vi.fn(async (filter: unknown, update: Record<string, unknown>) => {
            userUpdates.push({ filter, update });
            if (userDoc && update.$set && typeof update.$set === "object") {
              Object.assign(userDoc, update.$set);
            }
            if (userDoc && update.$unset && typeof update.$unset === "object") {
              for (const key of Object.keys(update.$unset)) {
                delete userDoc[key];
              }
            }
            return { modifiedCount: 1 };
          }),
        };
      }

      throw new Error(`Unexpected collection: ${name}`);
    },
  };

  return { db: db as unknown as Db, reviews, userUpdates };
}

describe("reviews repository", () => {
  it("lists public reviews newest-first in their original language without exposing userId", async () => {
    const { db } = createReviewsFakeDb({
      reviews: [
        {
          _id: "r1",
          name: "Laura",
          rate: 5,
          description: "Trato increíble en Salitre.",
          created: 1770000000000,
          userId: "u1",
          lang: "es",
        },
        {
          _id: "r2",
          name: "Emma",
          rate: 4,
          description: "Loved my facial treatment!",
          created: 1780000000000,
          userId: "u2",
          lang: "en",
        },
        {
          _id: "r3",
          name: "Montse",
          rate: 0,
          description: "Excelente atención",
          created: 1760000000000,
          userId: "u3",
          lang: "es",
        },
      ],
    });

    const page1 = await listPublicReviews(db, { offset: 0, limit: 2 });
    expect(page1.total).toBe(3);
    expect(page1.ratedCount).toBe(2);
    expect(page1.averageRating).toBe(4.5);
    expect(page1.nextOffset).toBe(2);
    expect(page1.items.map((item) => item.id)).toEqual(["r2", "r1"]);
    expect(page1.items[0]?.description).toBe("Loved my facial treatment!");
    expect(page1.items[0]?.lang).toBe("en");
    expect("userId" in (page1.items[0] as Record<string, unknown>)).toBe(false);

    const page2 = await listPublicReviews(db, { offset: 2, limit: 2 });
    expect(page2.nextOffset).toBeNull();
    expect(page2.items.map((item) => item.id)).toEqual(["r3"]);
  });

  it("prompts for feedback after a completed appointment and stops after submit or dismiss", async () => {
    const nowMs = 1785000000000;
    const { db, reviews } = createReviewsFakeDb({
      bookings: [
        {
          _id: "bkg-future",
          summary: "Indiba Facial",
          start: nowMs + 86_400_000,
          end: nowMs + 90_000_000,
          label: "Salitre",
          email: CUSTOMER.email,
          clientId: CUSTOMER.legacyUserId,
        },
        {
          _id: "bkg-past-1",
          summary: "Cejas con hilo",
          start: nowMs - 7_200_000,
          end: nowMs - 3_600_000,
          label: "Salitre",
          worker: { label: "Marta" },
          email: CUSTOMER.email,
          clientId: CUSTOMER.legacyUserId,
        },
      ],
    });

    const pending = await findPendingAppointmentFeedback(db, CUSTOMER, nowMs);
    expect(pending).toEqual({
      bookingId: "bkg-past-1",
      summary: "Cejas con hilo",
      start: nowMs - 7_200_000,
      end: nowMs - 3_600_000,
      centerLabel: "Salitre",
      workerName: "Marta",
    });

    const submitResult = await submitCustomerReview(
      db,
      CUSTOMER,
      {
        bookingId: "bkg-past-1",
        rate: 5,
        description: "Perfect result as always!",
        lang: "en",
      },
      nowMs,
    );
    expect(submitResult.isOk()).toBe(true);
    expect(reviews).toHaveLength(1);
    expect(reviews[0]).toMatchObject({
      name: "Lucia",
      rate: 5,
      description: "Perfect result as always!",
      lang: "en",
      bookingId: "bkg-past-1",
    });

    // Already reviewed -> should no longer prompt
    const afterSubmit = await findPendingAppointmentFeedback(db, CUSTOMER, nowMs + 10_000);
    expect(afterSubmit).toBeNull();
  });

  it("does not prompt again after dismissing a completed appointment", async () => {
    const nowMs = 1785000000000;
    const { db } = createReviewsFakeDb({
      bookings: [
        {
          _id: "bkg-past-2",
          summary: "Higiene Facial",
          start: nowMs - 7_200_000,
          end: nowMs - 3_600_000,
          label: "Buenaventura",
          email: CUSTOMER.email,
          clientId: CUSTOMER.legacyUserId,
        },
      ],
    });

    expect((await findPendingAppointmentFeedback(db, CUSTOMER, nowMs))?.bookingId).toBe(
      "bkg-past-2",
    );

    await dismissAppointmentFeedback(db, CUSTOMER, "bkg-past-2", nowMs);
    expect(await findPendingAppointmentFeedback(db, CUSTOMER, nowMs + 5_000)).toBeNull();
  });

  it("allows authenticated customers to submit voluntary reviews without a bookingId", async () => {
    const nowMs = 1785000000000;
    const { db, reviews } = createReviewsFakeDb();

    const result = await submitCustomerReview(
      db,
      CUSTOMER,
      {
        rate: 5,
        description: "Increíble trato en Buenaventura.",
        lang: "es",
      },
      nowMs,
    );

    expect(result.isOk()).toBe(true);
    expect(reviews).toHaveLength(1);
    expect(reviews[0]).toMatchObject({
      name: "Lucia",
      rate: 5,
      description: "Increíble trato en Buenaventura.",
      lang: "es",
      userId: CUSTOMER.legacyUserId,
    });
    expect("bookingId" in reviews[0]!).toBe(false);
  });

  it("stores and exposes only the first name when user or stored review has a full name (e.g. Google OAuth)", async () => {
    const nowMs = 1785000000000;
    const googleCustomer: AuthSessionUser = {
      ...CUSTOMER,
      name: "Massimiliano Cattaneo",
      surname: null,
    };
    const { db, reviews } = createReviewsFakeDb({
      reviews: [
        {
          _id: "r-legacy-full",
          name: "Massimiliano Cattaneo",
          rate: 5,
          description: "muy buena",
          created: nowMs - 1000,
          userId: "google-u1",
          lang: "es",
        },
      ],
    });

    const submitted = await submitCustomerReview(
      db,
      googleCustomer,
      {
        rate: 5,
        description: "Excelente trato!",
        lang: "es",
      },
      nowMs,
    );
    expect(submitted.isOk()).toBe(true);
    if (submitted.isOk()) {
      expect(submitted.value.name).toBe("Massimiliano");
    }
    expect(reviews[1]?.name).toBe("Massimiliano");

    const listed = await listPublicReviews(db, { offset: 0, limit: 10 });
    expect(listed.items.map((item) => item.name)).toEqual(["Massimiliano", "Massimiliano"]);
  });

  it("resolves treatment descriptions and center for admin-created bookings in pending feedback", async () => {
    const startMs = Date.UTC(2026, 11, 10, 9, 0, 0);
    const endMs = startMs + 60 * 60_000;
    const nowMs = endMs + 3_600_000;
    const shiftSlot = {
      centerIndex: 0,
      workerIndex: 2,
      from: 9 * 60,
      to: 18 * 60,
      created: 1700000000000,
    };

    const { db: baseDb } = createReviewsFakeDb({
      bookings: [
        {
          _id: "bkg-admin-past",
          summary: "Nota interna admin",
          label: "Nota cliente admin",
          start: startMs,
          end: endMs,
          treatments: ["TRT-130"],
          workerId: "WRK-2",
          source: "admin",
          email: CUSTOMER.email,
          clientId: CUSTOMER.legacyUserId,
        },
      ],
    });

    const db = {
      collection: (name: string) => {
        if (name === "treatments") {
          return {
            find: () => ({
              toArray: async () => [
                {
                  id: "TRT-130",
                  title: "Laminado de cejas",
                  translations: { en: { title: "Brow lamination" } },
                },
              ],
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
        return (baseDb as unknown as { collection: (n: string) => unknown }).collection(name);
      },
    } as unknown as Db;

    const pending = await findPendingAppointmentFeedback(db, CUSTOMER, nowMs);
    expect(pending).toEqual({
      bookingId: "bkg-admin-past",
      summary: "Laminado de cejas",
      start: startMs,
      end: endMs,
      centerLabel: "Salitre",
      workerName: "Laura",
    });
  });
});
