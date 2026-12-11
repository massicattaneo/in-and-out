import {
  addDaysToDateStr,
  getAdminMadridParts,
  getMadridDateStartEndMs,
  getPinoLogger,
} from "@in-and-out/domain";
import type { Db } from "mongodb";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "../app.js";
import { createDesktopSessionTokenService } from "../auth/desktopSessionToken.js";
import type { AuthMailer, SendEmailPayload } from "../auth/mailer.js";
import type { TrpcContext } from "./trpc.js";
import { workerRouter } from "./workerRouter.js";

function createInMemoryWorkerDb() {
  const collections = new Map<string, Record<string, unknown>[]>();
  const now = Date.now();
  const todayParts = getAdminMadridParts(now);
  const currentYear = todayParts.year;

  collections.set("centers", [
    {
      _id: "61546afe46050e003668c1b1",
      id: "salitre",
      index: 0,
      label: "SALITRE",
      color: "#d3edc4",
      address: "Calle Salitre, Málaga",
      phone: "952000000",
      mobile: "600000000",
      closed: false,
      physical: true,
      billRef: "SAL",
      bbvaRef: null,
      rooms: ["1"],
      google: { latitude: "36.7", longitude: "-4.4", placeId: "p1", embedSrc: "e1" },
    },
  ]);

  collections.set("workers", [
    {
      _id: "worker-1",
      id: "elena",
      index: 1,
      label: "Elena",
      fullName: "Elena Ruiz",
      email: "elena@inandoutbelleza.es",
      photo: "",
      breakTimeDuration: 0.5,
      isWaitingList: false,
      autoAcceptHours: false,
      treatments: [],
      deleted: false,
    },
    {
      _id: "worker-2",
      id: "laura",
      index: 2,
      label: "Laura",
      fullName: "Laura Gómez",
      email: "laura@inandoutbelleza.es",
      photo: "",
      breakTimeDuration: 0.5,
      isWaitingList: false,
      autoAcceptHours: false,
      treatments: [],
      deleted: false,
    },
  ]);

  collections.set("settings", [
    {
      _id: "settings-1",
      freeChargeLimit: 50,
      sendingCharge: 5,
      bookingOnlineEnabled: true,
      cashAdjustments: {},
      minDaysHolidayRequest: 15,
    },
  ]);

  // Calendar covering full current year + next year where Elena works Mon–Fri 10:00–18:00 at Salitre (center 0)
  const yearStartMs = getMadridDateStartEndMs(`${currentYear}-01-01`).startMs;
  const nextYearEndMs = getMadridDateStartEndMs(`${currentYear + 1}-12-31`).endMs;
  const weekdaySlot = {
    centerIndex: 0,
    workerIndex: 1,
    from: 10,
    to: 18,
    created: yearStartMs,
  };
  collections.set("calendars", [
    {
      _id: "cal-1",
      from: yearStartMs,
      to: nextYearEndMs,
      weeks: [
        {
          created: yearStartMs,
          days: [
            [], // Sun
            [weekdaySlot], // Mon
            [weekdaySlot], // Tue
            [weekdaySlot], // Wed
            [weekdaySlot], // Thu
            [weekdaySlot], // Fri
            [], // Sat
          ],
        },
      ],
      exceptions: [],
    },
  ]);

  collections.set("treatments", [
    { id: "TRT-1", title: "Limpieza Facial Profunda" },
    { id: "TRT-2", title: "Diseño de Cejas" },
  ]);

  collections.set("users", [
    {
      _id: "client-1",
      name: "Ana",
      surname: "López",
      email: "ana@example.com",
      deleted: false,
      isSmartInactive: false,
    },
  ]);

  collections.set("desktop_sessions", [
    {
      sid: "sess-worker-1",
      userId: "worker-1",
      kind: "worker",
      subject: "worker:worker-1",
      adminLevel: 1,
      createdAtMs: now - 1000,
      expiresAtMs: now + 86_400_000,
      revokedAtMs: null,
    },
    {
      sid: "sess-admin-1",
      userId: "maxi",
      kind: "admin",
      subject: "admin:maxi",
      adminLevel: 2,
      createdAtMs: now - 1000,
      expiresAtMs: now + 86_400_000,
      revokedAtMs: null,
    },
  ]);

  const getDocs = (name: string) => {
    const existing = collections.get(name);
    if (existing) return existing;
    const created: Record<string, unknown>[] = [];
    collections.set(name, created);
    return created;
  };

  const matchesFilter = (doc: Record<string, unknown>, filter: Record<string, unknown>): boolean =>
    Object.entries(filter).every(([key, expected]) => {
      if (key === "$or" && Array.isArray(expected)) {
        return expected.some((sub) => matchesFilter(doc, sub as Record<string, unknown>));
      }
      if (expected && typeof expected === "object" && "$ne" in expected) {
        return doc[key] !== (expected as { $ne: unknown }).$ne;
      }
      if (expected && typeof expected === "object" && ("$gte" in expected || "$lte" in expected)) {
        const num = Number(doc[key]);
        if ("$gte" in expected && num < Number((expected as { $gte: unknown }).$gte)) return false;
        if ("$lte" in expected && num > Number((expected as { $lte: unknown }).$lte)) return false;
        return true;
      }
      if (expected && typeof expected === "object" && "$gt" in expected) {
        return Number(doc[key]) > Number((expected as { $gt: unknown }).$gt);
      }
      if (expected && typeof expected === "object" && "$in" in expected) {
        const list = (expected as { $in: unknown[] }).$in;
        return list.some((candidate) => String(candidate) === String(doc[key]));
      }
      return String(doc[key]) === String(expected);
    });

  const db = {
    collection(name: string) {
      return {
        find(filter: Record<string, unknown> = {}) {
          const matched = getDocs(name).filter((doc) => matchesFilter(doc, filter));
          return {
            sort() {
              return this;
            },
            toArray: async () => matched,
          };
        },
        async findOne(filter: Record<string, unknown> = {}) {
          return getDocs(name).find((doc) => matchesFilter(doc, filter)) ?? null;
        },
        async insertOne(doc: Record<string, unknown>) {
          getDocs(name).push({ ...doc });
          return { acknowledged: true, insertedId: doc._id ?? "mock-id" };
        },
        async updateOne(
          filter: Record<string, unknown>,
          update: { $set?: Record<string, unknown> },
        ) {
          const doc = getDocs(name).find((item) => matchesFilter(item, filter));
          if (!doc) return { matchedCount: 0, modifiedCount: 0 };
          if (update.$set) Object.assign(doc, update.$set);
          return { matchedCount: 1, modifiedCount: 1 };
        },
        async deleteOne(filter: Record<string, unknown>) {
          const docs = getDocs(name);
          const idx = docs.findIndex((item) => matchesFilter(item, filter));
          if (idx === -1) return { deletedCount: 0 };
          docs.splice(idx, 1);
          return { deletedCount: 1 };
        },
      };
    },
  } as unknown as Db;

  return { db, collections, currentYear, todayStr: todayParts.dateStr };
}

function createWorkerCaller(
  db: Db,
  desktopSession: TrpcContext["desktopSession"],
  mailer?: AuthMailer,
) {
  const ctx: TrpcContext = {
    headers: new Headers(),
    session: null,
    desktopSession,
    db,
    mailer,
    requestId: "test-req",
    logger: getPinoLogger({ prettier: false }),
  };
  return workerRouter.createCaller(ctx);
}

const workerSession = {
  sid: "sess-worker-1",
  userId: "worker-1",
  kind: "worker" as const,
  subject: "worker:worker-1",
  adminLevel: 1 as const,
  iat: Date.now() - 1000,
  exp: Date.now() + 3_600_000,
};

const adminSession = {
  sid: "sess-admin-1",
  userId: "maxi",
  kind: "admin" as const,
  subject: "admin:maxi",
  adminLevel: 2 as const,
  iat: Date.now() - 1000,
  exp: Date.now() + 3_600_000,
};

describe("workerRouter", () => {
  it("enforces worker authentication and rejects admin or unauthenticated callers", async () => {
    const { db } = createInMemoryWorkerDb();
    const unauthCaller = createWorkerCaller(db, null);
    await expect(unauthCaller.home.get()).rejects.toMatchObject({ code: "UNAUTHORIZED" });

    const adminCaller = createWorkerCaller(db, adminSession);
    await expect(adminCaller.home.get()).rejects.toMatchObject({ code: "FORBIDDEN" });

    // Verify HTTP mount at /trpc-worker/health
    const tokens = createDesktopSessionTokenService("test-secret-123456");
    const app = createApp({ db, desktopSessionTokens: tokens });
    const res = await app.request("/trpc-worker/health");
    expect(res.status).toBe(200);
    const json = (await res.json()) as { result: { data: { ok: boolean; service: string } } };
    expect(json.result.data).toEqual({ ok: true, service: "in-and-out-worker" });
  });

  it("returns home summary and enforces ownership on worktime confirmation", async () => {
    const { db, collections, currentYear, todayStr } = createInMemoryWorkerDb();
    const { startMs } = getMadridDateStartEndMs(todayStr);

    collections.set("workerHolidays", [
      {
        _id: "wh-1",
        workerIndex: 1,
        year: currentYear,
        days: 22,
        category: "annual",
        description: `Cuota anual ${currentYear}`,
        expiresAt: null,
        created: Date.now() - 1000,
      },
    ]);

    collections.set("worktime", [
      {
        _id: "wt-1",
        status: "pending",
        created: startMs - 86_400_000,
        from: startMs - 86_400_000 + 10 * 3_600_000,
        to: startMs - 86_400_000 + 18 * 3_600_000,
        workerIndex: 1,
        centerIndex: 0,
      },
      {
        _id: "wt-other",
        status: "pending",
        created: startMs - 86_400_000,
        from: startMs - 86_400_000 + 10 * 3_600_000,
        to: startMs - 86_400_000 + 18 * 3_600_000,
        workerIndex: 2,
        centerIndex: 0,
      },
    ]);

    collections.set("bookings", [
      {
        _id: "bk-1",
        workerId: "elena",
        summary: "Ana López",
        start: startMs + 10 * 3_600_000,
        end: startMs + 11 * 3_600_000,
        duration: 1,
        label: "Piel sensible",
        processId: 0,
        clientId: "client-1",
        treatments: ["TRT-1"],
        email: "ana@example.com",
        blockedWith: 0,
        reminderSent: "none",
        created: startMs,
        source: "client",
      },
      {
        _id: "bk-block",
        workerId: "elena",
        summary: "Comida",
        start: startMs + 14 * 3_600_000,
        end: startMs + 14.5 * 3_600_000,
        duration: 0.5,
        label: "",
        processId: 0,
        clientId: "",
        treatments: [],
        email: "",
        blockedWith: 0,
        reminderSent: "none",
        created: startMs,
        source: "admin",
      },
    ]);

    const caller = createWorkerCaller(db, workerSession);

    const home = await caller.home.get();
    expect(home.profile.fullName).toBe("Elena Ruiz");
    expect(home.pendingWorktimeCount).toBe(1);
    expect(home.todayShift.appointmentsCount).toBe(1);
    expect(home.holidaySummary.availableDays).toBe(22);

    const pendingList = await caller.worktime.list({ status: "pending" });
    expect(pendingList.items).toHaveLength(1);
    expect(pendingList.items[0]?.id).toBe("wt-1");

    // Cannot confirm another worker's shift
    await expect(
      caller.worktime.confirm({ id: "wt-other", status: "worked" }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });

    // Confirm own shift
    const confirmed = await caller.worktime.confirm({ id: "wt-1", status: "worked" });
    expect(confirmed.item.status).toBe("worked");

    // Cannot confirm twice
    await expect(caller.worktime.confirm({ id: "wt-1", status: "worked" })).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });

    const recentList = await caller.worktime.list({ status: "recent" });
    expect(recentList.items).toHaveLength(1);
    expect(recentList.items[0]?.status).toBe("worked");
  });

  it("handles FEFO holiday preview, request (with email), validation, and cancel", async () => {
    const { db, collections, currentYear, todayStr } = createInMemoryWorkerDb();
    const targetYear = currentYear + 1;
    const sendEmail = vi.fn<(payload: SendEmailPayload) => Promise<void>>(async () => {});
    const mailer: AuthMailer = { isConfigured: true, sendEmail };

    collections.set("workerHolidays", [
      {
        _id: "wh-next-annual",
        workerIndex: 1,
        year: targetYear,
        days: 10,
        category: "annual",
        description: `Cuota anual ${targetYear}`,
        expiresAt: null,
        created: Date.now() - 2000,
      },
      {
        _id: "wh-next-carry",
        workerIndex: 1,
        year: targetYear,
        days: 3,
        category: "carryover",
        description: `Remanente ${currentYear}`,
        expiresAt: `${targetYear}-03-31`,
        created: Date.now() - 1000,
      },
    ]);

    const caller = createWorkerCaller(db, workerSession, mailer);

    const initial = await caller.holidays.get({ year: targetYear });
    expect(initial.balance.allocatedDays).toBe(13);
    expect(initial.balance.availableDays).toBe(13);
    expect(initial.ledgerEntries).toHaveLength(2);

    // Too soon (violates minDaysHolidayRequest = 15)
    const tooSoonDate = addDaysToDateStr(todayStr, 2);
    const tooSoonPreview = await caller.holidays.preview({
      fromDate: tooSoonDate,
      toDate: tooSoonDate,
    });
    expect(tooSoonPreview.canSubmit).toBe(false);
    expect(tooSoonPreview.reason).toContain("15 días");

    // Find a valid Monday–Wednesday in targetYear Feb
    let monday = `${targetYear}-02-01`;
    while (new Date(`${monday}T00:00:00Z`).getUTCDay() !== 1) {
      monday = addDaysToDateStr(monday, 1);
    }
    const wednesday = addDaysToDateStr(monday, 2);

    const validPreview = await caller.holidays.preview({ fromDate: monday, toDate: wednesday });
    expect(validPreview.canSubmit).toBe(true);
    expect(validPreview.workingDays).toBe(3);
    expect(validPreview.remainingAfter).toBe(10);

    // Submit request
    const created = await caller.holidays.request({ fromDate: monday, toDate: wednesday });
    expect(created.closure.status).toBe("pending");
    expect(created.closure.workingDays).toBe(3);
    expect(created.closure.canCancel).toBe(true);
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(sendEmail.mock.calls[0]?.[0]?.to).toBe("info@inandoutbelleza.com");

    // Overlapping request is rejected
    const overlapPreview = await caller.holidays.preview({ fromDate: monday, toDate: wednesday });
    expect(overlapPreview.canSubmit).toBe(false);
    expect(overlapPreview.reason).toContain("coincide");

    // Balance reflects pending days
    const afterRequest = await caller.holidays.get({ year: targetYear });
    expect(afterRequest.balance.pendingDays).toBe(3);
    expect(afterRequest.balance.availableDays).toBe(10);

    // Cancel pending request
    const cancelled = await caller.holidays.cancel({ id: created.closure.id });
    expect(cancelled.deleted).toBe(true);

    // Accepted holiday cannot be cancelled
    const { startMs: accFrom } = getMadridDateStartEndMs(monday);
    const { endMs: accTo } = getMadridDateStartEndMs(wednesday);
    collections.get("closures")?.push({
      _id: "accepted-hol",
      type: "holiday",
      description: "Vacaciones Elena Ruiz",
      status: "accepted",
      workerIndex: 1,
      from: accFrom,
      to: accTo,
      created: Date.now(),
    });
    await expect(caller.holidays.cancel({ id: "accepted-hol" })).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
  });

  it("resolves daily read-only agenda for working day, holiday, center closure, and day off", async () => {
    const { db, collections, currentYear } = createInMemoryWorkerDb();
    // Pick a Monday in May of currentYear
    let monday = `${currentYear}-05-01`;
    while (new Date(`${monday}T00:00:00Z`).getUTCDay() !== 1) {
      monday = addDaysToDateStr(monday, 1);
    }
    const tuesday = addDaysToDateStr(monday, 1);
    const wednesday = addDaysToDateStr(monday, 2);
    const sunday = addDaysToDateStr(monday, 6);

    const { startMs: monStart } = getMadridDateStartEndMs(monday);
    const { startMs: tueStart, endMs: tueEnd } = getMadridDateStartEndMs(tuesday);
    const { startMs: wedStart, endMs: wedEnd } = getMadridDateStartEndMs(wednesday);

    collections.set("bookings", [
      {
        _id: "bk-mon-1",
        workerId: "elena",
        summary: "Ana López",
        start: monStart + 10 * 3_600_000,
        end: monStart + 11 * 3_600_000,
        duration: 1,
        label: "Primera visita",
        processId: 0,
        clientId: "client-1",
        treatments: ["TRT-1", "TRT-2"],
        email: "ana@example.com",
        blockedWith: 0,
        reminderSent: "none",
        created: monStart,
        source: "client",
      },
    ]);

    collections.set("closures", [
      {
        _id: "hol-tue",
        type: "holiday",
        status: "accepted",
        workerIndex: 1,
        description: "Vacaciones Elena",
        from: tueStart,
        to: tueEnd,
        created: tueStart,
      },
      {
        _id: "bh-wed",
        type: "bankHoliday",
        centerIndex: 0,
        description: "Festivo local",
        from: wedStart,
        to: wedEnd,
        created: wedStart,
      },
    ]);

    const caller = createWorkerCaller(db, workerSession);

    const monAgenda = await caller.agenda.getDay({ date: monday });
    expect(monAgenda.dayStatus).toBe("working");
    expect(monAgenda.center?.label).toBe("SALITRE");
    expect(monAgenda.slots).toHaveLength(1);
    expect(monAgenda.slots[0]?.fromLabel).toBe("10:00");
    expect(monAgenda.appointments).toHaveLength(1);
    expect(monAgenda.appointments[0]?.clientDisplayName).toBe("Ana L.");
    expect(monAgenda.appointments[0]?.treatments).toEqual([
      "Limpieza Facial Profunda",
      "Diseño de Cejas",
    ]);

    const tueAgenda = await caller.agenda.getDay({ date: tuesday });
    expect(tueAgenda.dayStatus).toBe("holiday");

    const wedAgenda = await caller.agenda.getDay({ date: wednesday });
    expect(wedAgenda.dayStatus).toBe("center_closure");
    expect(wedAgenda.closureDescription).toBe("Festivo local");

    const sunAgenda = await caller.agenda.getDay({ date: sunday });
    expect(sunAgenda.dayStatus).toBe("day_off");
    expect(sunAgenda.slots).toHaveLength(0);
  });

  it("strips client phone numbers and emails from agenda summary, clientDisplayName, and notes", async () => {
    const { db, collections, currentYear } = createInMemoryWorkerDb();
    let monday = `${currentYear}-06-01`;
    while (new Date(`${monday}T00:00:00Z`).getUTCDay() !== 1) {
      monday = addDaysToDateStr(monday, 1);
    }
    const { startMs: monStart } = getMadridDateStartEndMs(monday);

    collections.set("bookings", [
      {
        _id: "bk-pii-1",
        workerId: "elena",
        summary: " 653 22 24 36 laura",
        start: monStart + 10 * 3_600_000,
        end: monStart + 11 * 3_600_000,
        duration: 1,
        label: "Llamar al +34 653-22-24-36, IG @laura_malaga o laura.test@gmail.com (2 sesiones)",
        processId: 0,
        clientId: "",
        treatments: ["TRT-1"],
        email: "laura.test@gmail.com",
        blockedWith: 0,
        reminderSent: "none",
        created: monStart,
        source: "admin",
      },
      {
        _id: "bk-pii-2",
        workerId: "elena",
        summary: "solo.email@example.es - 952123456",
        start: monStart + 12 * 3_600_000,
        end: monStart + 13 * 3_600_000,
        duration: 1,
        label: "Tel: 600.11.22.33",
        processId: 0,
        clientId: "",
        treatments: ["TRT-2"],
        email: "solo.email@example.es",
        blockedWith: 0,
        reminderSent: "none",
        created: monStart,
        source: "client",
      },
    ]);

    const caller = createWorkerCaller(db, workerSession);
    const agenda = await caller.agenda.getDay({ date: monday });

    expect(agenda.appointments).toHaveLength(2);
    expect(agenda.appointments[0]?.clientDisplayName).toBe("laura");
    expect("summary" in (agenda.appointments[0] ?? {})).toBe(false);
    expect(agenda.appointments[0]?.label).not.toContain("653");
    expect(agenda.appointments[0]?.label).not.toContain("@");
    expect(agenda.appointments[0]?.label).toContain("(2 sesiones)");

    expect(agenda.appointments[1]?.clientDisplayName).toBe("Clienta");
    expect(agenda.appointments[1]?.label).toBe("");
  });
});
