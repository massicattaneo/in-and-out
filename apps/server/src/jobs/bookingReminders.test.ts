import type { Db } from "mongodb";
import { describe, expect, it, vi } from "vitest";
import type { AuthMailer, SendEmailPayload } from "../auth/mailer.js";
import { madridLocalToUtcMs } from "../repositories/booking.js";
import { runBookingReminders } from "./bookingReminders.js";

interface MockBookingDoc extends Record<string, unknown> {
  _id: string;
  start: number;
  end: number;
  workerId: string;
  clientId?: string;
  email?: string;
  summary?: string;
  label?: string;
  processId?: number;
  treatments?: string[];
  reminderSent?: string;
  reminderClaimedAt?: number;
  reminderSentAt?: number;
}

function createMockDb(seed: {
  bookings: MockBookingDoc[];
  users?: Array<Record<string, unknown>>;
  workers?: Array<Record<string, unknown>>;
  centers?: Array<Record<string, unknown>>;
  calendars?: Array<Record<string, unknown>>;
  treatments?: Array<Record<string, unknown>>;
  /** Optional booking IDs that fail atomic claim (simulating a concurrent runner). */
  failClaimIds?: string[];
}) {
  const bookings = seed.bookings.map((b) => ({ ...b }));
  const failClaimSet = new Set(seed.failClaimIds ?? []);

  const collections: Record<string, unknown> = {
    bookings: {
      find(filter: { start?: { $gte?: number; $lte?: number } }) {
        const gte = filter.start?.$gte ?? -Infinity;
        const lte = filter.start?.$lte ?? Infinity;
        const matched = bookings.filter((b) => b.start >= gte && b.start <= lte);
        return {
          sort() {
            return {
              toArray: async () => [...matched].sort((a, b) => a.start - b.start),
            };
          },
          toArray: async () => matched,
        };
      },
      async findOneAndUpdate(
        filter: { _id: string; $or?: Array<Record<string, unknown>> },
        update: { $set?: Record<string, unknown> },
      ) {
        if (failClaimSet.has(filter._id)) return null;
        const doc = bookings.find((b) => b._id === filter._id);
        if (!doc) return null;
        const status = doc.reminderSent;
        const staleLimit =
          (
            filter.$or?.find((c) => c.reminderSent === "sending")?.reminderClaimedAt as
              { $lt?: number } | undefined
          )?.$lt ?? -Infinity;
        const eligible =
          status === "none" ||
          status === "" ||
          status === undefined ||
          (status === "sending" && (doc.reminderClaimedAt ?? 0) < staleLimit);
        if (!eligible) return null;
        Object.assign(doc, update.$set ?? {});
        return { ...doc };
      },
      async updateOne(
        filter: { _id: string; reminderSent?: string },
        update: { $set?: Record<string, unknown>; $unset?: Record<string, unknown> },
      ) {
        const doc = bookings.find((b) => b._id === filter._id);
        if (!doc) return { modifiedCount: 0 };
        if (filter.reminderSent && doc.reminderSent !== filter.reminderSent) {
          return { modifiedCount: 0 };
        }
        Object.assign(doc, update.$set ?? {});
        for (const key of Object.keys(update.$unset ?? {})) {
          delete doc[key];
        }
        return { modifiedCount: 1 };
      },
    },
    users: {
      find() {
        return { toArray: async () => seed.users ?? [] };
      },
    },
    workers: {
      find() {
        return { toArray: async () => seed.workers ?? [] };
      },
    },
    centers: {
      find() {
        return {
          sort() {
            return { toArray: async () => seed.centers ?? [] };
          },
          toArray: async () => seed.centers ?? [],
        };
      },
    },
    calendars: {
      find() {
        return { toArray: async () => seed.calendars ?? [] };
      },
    },
    treatments: {
      find() {
        return { toArray: async () => seed.treatments ?? [] };
      },
    },
  };

  return {
    db: {
      collection(name: string) {
        return collections[name];
      },
    } as unknown as Db,
    bookings,
  };
}

const DEFAULT_CENTERS = [
  {
    _id: "c1",
    id: "salitre",
    index: 0,
    label: "In&Out Salitre",
    color: "#56ab29",
    address: "Calle Salitre 11, Málaga",
    phone: "952 111 222",
    mobile: "600 111 222",
    closed: false,
    physical: true,
    billRef: "SAL",
    bbvaRef: "SAL",
    rooms: [],
    google: {
      latitude: "36.715",
      longitude: "-4.428",
      placeId: "place-salitre",
      embedSrc: "https://maps.google.com/embed",
    },
  },
];

const DEFAULT_WORKERS = [
  {
    _id: "w1",
    id: "laura",
    index: 0,
    label: "Laura",
    fullName: "Laura Gómez",
    isWaitingList: false,
    treatments: [],
  },
  {
    _id: "w2",
    id: "lista-espera",
    index: 99,
    label: "Lista de espera",
    fullName: "Lista de espera",
    isWaitingList: true,
    treatments: [],
  },
];

describe("runBookingReminders", () => {
  const nowMs = madridLocalToUtcMs("2026-06-10", 18); // 18:00 Madrid
  const tomorrow10 = madridLocalToUtcMs("2026-06-11", 10);
  const tomorrow11 = madridLocalToUtcMs("2026-06-11", 11);

  it("sends reminders for eligible next-day bookings and skips ineligible ones", async () => {
    const sentPayloads: SendEmailPayload[] = [];
    const mailer: AuthMailer = {
      isConfigured: true,
      sendEmail: vi.fn(async (payload) => {
        sentPayloads.push(payload);
      }),
    };

    const { db, bookings } = createMockDb({
      centers: DEFAULT_CENTERS,
      workers: DEFAULT_WORKERS,
      treatments: [{ id: "tr-1", title: "Manicura Semipermanente" }],
      users: [
        { _id: "u1", name: "María", email: "maria@example.com" },
        { _id: "u2", name: "SinEmail", email: "not-an-email" },
        { _id: "u3", name: "Rebotada", email: "bad@gamil.com", emailBounced: true },
        {
          _id: "u4",
          name: "SinRecordatorio",
          email: "noreminder@example.com",
          notifications: { bookReminder: "none" },
        },
      ],
      bookings: [
        {
          _id: "b-eligible",
          start: tomorrow10,
          end: tomorrow11,
          workerId: "laura",
          clientId: "u1",
          treatments: ["tr-1"],
          label: "In&Out Salitre",
          processId: 97,
          reminderSent: "none",
        },
        {
          _id: "b-already-sent",
          start: tomorrow10,
          end: tomorrow11,
          workerId: "laura",
          clientId: "u1",
          processId: 97,
          reminderSent: "email",
        },
        {
          _id: "b-day-note",
          start: tomorrow10,
          end: tomorrow11,
          workerId: "laura",
          clientId: "u1",
          processId: 96,
          reminderSent: "none",
        },
        {
          _id: "b-waiting-list",
          start: tomorrow10,
          end: tomorrow11,
          workerId: "lista-espera",
          clientId: "u1",
          processId: 97,
          reminderSent: "none",
        },
        {
          _id: "b-invalid-email",
          start: tomorrow10,
          end: tomorrow11,
          workerId: "laura",
          clientId: "u2",
          processId: 97,
          reminderSent: "none",
        },
        {
          _id: "b-bounced-email",
          start: tomorrow10,
          end: tomorrow11,
          workerId: "laura",
          clientId: "u3",
          processId: 97,
          reminderSent: "none",
        },
        {
          _id: "b-disabled-reminder",
          start: tomorrow10,
          end: tomorrow11,
          workerId: "laura",
          clientId: "u4",
          processId: 97,
          reminderSent: "none",
        },
      ],
    });

    const result = await runBookingReminders({
      db,
      mailer,
      webOrigin: "https://inandoutbelleza.es",
      nowMs,
      delayMs: 0,
    });

    expect(result.targetDate).toBe("2026-06-11");
    expect(result.scanned).toBe(7);
    expect(result.eligible).toBe(1);
    expect(result.sent).toBe(1);
    expect(result.skipped).toBe(6);
    expect(result.failed).toBe(0);

    expect(sentPayloads).toHaveLength(1);
    expect(sentPayloads[0]?.to).toBe("maria@example.com");
    expect(sentPayloads[0]?.subject).toContain("10:00");
    expect(sentPayloads[0]?.html).toContain("Manicura Semipermanente");
    expect(sentPayloads[0]?.html).toContain("Calle Salitre 11, Málaga");
    expect(sentPayloads[0]?.html).toContain("952 111 222");

    const updated = bookings.find((b) => b._id === "b-eligible");
    expect(updated?.reminderSent).toBe("email");
    expect(typeof updated?.reminderSentAt).toBe("number");
    expect(updated?.reminderClaimedAt).toBeUndefined();
  });

  it("rolls back reminderSent to none when mailer fails and continues with other bookings", async () => {
    const sendEmail = vi
      .fn<(p: SendEmailPayload) => Promise<void>>()
      .mockRejectedValueOnce(new Error("SMTP timeout"))
      .mockResolvedValueOnce(undefined);

    const { db, bookings } = createMockDb({
      centers: DEFAULT_CENTERS,
      workers: DEFAULT_WORKERS,
      users: [
        { _id: "u1", name: "Uno", email: "uno@example.com" },
        { _id: "u2", name: "Dos", email: "dos@example.com" },
      ],
      bookings: [
        {
          _id: "b1",
          start: tomorrow10,
          end: tomorrow11,
          workerId: "laura",
          clientId: "u1",
          summary: "Pedicura",
          reminderSent: "none",
        },
        {
          _id: "b2",
          start: tomorrow11,
          end: tomorrow11 + 30 * 60 * 1000,
          workerId: "laura",
          clientId: "u2",
          summary: "Cejas",
          reminderSent: "none",
        },
      ],
    });

    const result = await runBookingReminders({
      db,
      mailer: { isConfigured: true, sendEmail },
      nowMs,
      delayMs: 0,
    });

    expect(result.sent).toBe(1);
    expect(result.failed).toBe(1);
    expect(result.errors).toEqual([
      { bookingId: "b1", email: "uno@example.com", reason: "SMTP timeout" },
    ]);
    expect(bookings.find((b) => b._id === "b1")?.reminderSent).toBe("none");
    expect(bookings.find((b) => b._id === "b2")?.reminderSent).toBe("email");
  });

  it("skips sending when another instance already claimed the booking", async () => {
    const sendEmail = vi.fn(async () => {});
    const { db } = createMockDb({
      centers: DEFAULT_CENTERS,
      workers: DEFAULT_WORKERS,
      users: [{ _id: "u1", name: "María", email: "maria@example.com" }],
      bookings: [
        {
          _id: "b-raced",
          start: tomorrow10,
          end: tomorrow11,
          workerId: "laura",
          clientId: "u1",
          summary: "Facial",
          reminderSent: "none",
        },
      ],
      failClaimIds: ["b-raced"],
    });

    const result = await runBookingReminders({
      db,
      mailer: { isConfigured: true, sendEmail },
      nowMs,
      delayMs: 0,
    });

    expect(result.sent).toBe(0);
    expect(result.skipped).toBe(1);
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("reclaims stale sending locks and respects devAllowlistEmails and dryRun", async () => {
    const sendEmail = vi.fn(async () => {});
    const { db, bookings } = createMockDb({
      centers: DEFAULT_CENTERS,
      workers: DEFAULT_WORKERS,
      users: [
        { _id: "u1", name: "Allowed", email: "allowed@example.com" },
        { _id: "u2", name: "Blocked", email: "blocked@example.com" },
      ],
      bookings: [
        {
          _id: "b-stale",
          start: tomorrow10,
          end: tomorrow11,
          workerId: "laura",
          clientId: "u1",
          summary: "Masaje",
          reminderSent: "sending",
          reminderClaimedAt: nowMs - 30 * 60 * 1000, // 30 min old (> 15 min staleLockMs)
        },
        {
          _id: "b-blocked",
          start: tomorrow10,
          end: tomorrow11,
          workerId: "laura",
          clientId: "u2",
          summary: "Masaje",
          reminderSent: "none",
        },
      ],
    });

    const dry = await runBookingReminders({
      db,
      mailer: { isConfigured: true, sendEmail },
      nowMs,
      devAllowlistEmails: ["allowed@example.com"],
      dryRun: true,
      delayMs: 0,
    });
    expect(dry.dryRun).toBe(true);
    expect(dry.eligible).toBe(1);
    expect(dry.sent).toBe(0);
    expect(sendEmail).not.toHaveBeenCalled();

    const live = await runBookingReminders({
      db,
      mailer: { isConfigured: true, sendEmail },
      nowMs,
      devAllowlistEmails: ["allowed@example.com"],
      delayMs: 0,
    });
    expect(live.sent).toBe(1);
    expect(live.skipped).toBe(1);
    expect(bookings.find((b) => b._id === "b-stale")?.reminderSent).toBe("email");
    expect(bookings.find((b) => b._id === "b-blocked")?.reminderSent).toBe("none");
  });
});
