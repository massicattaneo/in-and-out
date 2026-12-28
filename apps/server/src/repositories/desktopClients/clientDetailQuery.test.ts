import type { Db } from "mongodb";
import { describe, expect, it } from "vitest";
import { fetchDesktopClientById } from "./clientDetailQuery.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 28, 12, 0, 0);

function createFakeDb(seed: {
  user: Record<string, unknown>;
  recentBooking?: Record<string, unknown> | null;
  upcomingBookings?: Record<string, unknown>[];
  existingReview?: Record<string, unknown> | null;
  existingReviewComm?: Record<string, unknown> | null;
}): Db {
  return {
    collection(name: string) {
      if (name === "users") {
        return { findOne: async () => seed.user };
      }
      if (name === "centers") {
        return {
          find: () => ({
            toArray: async () => [
              { id: "salitre", index: 0, label: "Salitre" },
              { id: "buenaventura", index: 2, label: "Buenaventura" },
            ],
          }),
        };
      }
      if (name === "bookings") {
        return {
          findOne: async () => seed.recentBooking ?? null,
          find: () => ({ toArray: async () => seed.upcomingBookings ?? [] }),
        };
      }
      if (name === "workers") {
        return { find: () => ({ toArray: async () => [] }) };
      }
      if (name === "reviews") {
        return { findOne: async () => seed.existingReview ?? null };
      }
      if (name === "communications") {
        return { findOne: async () => seed.existingReviewComm ?? null };
      }
      throw new Error(`Unexpected collection: ${name}`);
    },
  } as unknown as Db;
}

describe("fetchDesktopClientById canRequestReview", () => {
  const baseUser = {
    _id: "u1",
    name: "Lucía",
    surname: "García",
    tel: "600111222",
    email: "lucia@example.com",
    user: "salitre",
    lastVisitedCenterIndex: 0,
    notifications: { promotions: "email", bookReminder: "email" },
  };

  it("sets canRequestReview=true when client visited in the last 14 days and has not reviewed", async () => {
    const db = createFakeDb({
      user: { ...baseUser, lastVisited: NOW - 5 * DAY_MS },
    });
    const detail = await fetchDesktopClientById(db, "u1", NOW);
    expect(detail?.canRequestReview).toBe(true);
    expect(detail?.reviewCenterId).toBe("salitre");
  });

  it("sets canRequestReview=true via recent bookings collection when lastVisited is older", async () => {
    const db = createFakeDb({
      user: { ...baseUser, lastVisited: NOW - 40 * DAY_MS },
      recentBooking: { _id: "b1", start: NOW - 3 * DAY_MS },
    });
    const detail = await fetchDesktopClientById(db, "u1", NOW);
    expect(detail?.canRequestReview).toBe(true);
  });

  it("sets canRequestReview=false when client already left a review or was already asked", async () => {
    const reviewedDb = createFakeDb({
      user: { ...baseUser, lastVisited: NOW - 4 * DAY_MS },
      existingReview: { _id: "r1" },
    });
    expect((await fetchDesktopClientById(reviewedDb, "u1", NOW))?.canRequestReview).toBe(false);

    const askedDb = createFakeDb({
      user: { ...baseUser, lastVisited: NOW - 4 * DAY_MS },
      existingReviewComm: { _id: "c1", action: "googleReview" },
    });
    expect((await fetchDesktopClientById(askedDb, "u1", NOW))?.canRequestReview).toBe(false);
  });

  it("sets canRequestReview=false when client has no visit in the last 14 days", async () => {
    const db = createFakeDb({
      user: { ...baseUser, lastVisited: NOW - 20 * DAY_MS },
    });
    const detail = await fetchDesktopClientById(db, "u1", NOW);
    expect(detail?.canRequestReview).toBe(false);
    expect(detail?.reviewCenterId).toBeNull();
  });

  it("clears stats.atRisk when a client who has not visited in 90 days already has a future booking", async () => {
    const staleUser = {
      ...baseUser,
      lastVisited: NOW - 90 * DAY_MS,
      stats: { visitsCount: 5, visitsCountYear: 4, updatedAt: NOW - DAY_MS },
    };

    const withoutFuture = await fetchDesktopClientById(
      createFakeDb({ user: staleUser }),
      "u1",
      NOW,
    );
    expect(withoutFuture?.stats?.atRisk).toBe(true);

    const withFuture = await fetchDesktopClientById(
      createFakeDb({
        user: staleUser,
        upcomingBookings: [{ _id: "b-next", clientId: "u1", start: NOW + 7 * DAY_MS }],
      }),
      "u1",
      NOW,
    );
    expect(withFuture?.stats?.atRisk).toBe(false);
  });
});
