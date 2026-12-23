import {
  apiError,
  bookingDocSchema,
  computeWorkerHolidayBalance,
  getAdminMadridParts,
  getMadridDateStartEndMs,
  workerDocSchema,
  workerHomeOutputSchema,
  worktimeDocSchema,
  type ApiError,
  type WorkerDoc,
  type WorkerHomeOutput,
} from "@in-and-out/domain";
import type { Db, ObjectId } from "mongodb";
import { errAsync, okAsync, ResultAsync } from "neverthrow";
import { syncCompletedWorkerHours } from "../../jobs/workerHours.js";
import { ensureWorkerHolidaysIndexes } from "../adminWorkerHolidays.js";
import {
  buildIdFilter,
  createCalendarCenterResolver,
  isClientAppointment,
  parseCalendars,
  parseCentersByIndex,
  parseClosures,
  parseLedgerEntries,
  resolveWorkerDayStatus,
  toWorkerProfile,
} from "./scheduleDocuments.js";

/** Resolves the authenticated worker document strictly from `desktopUser.id` (`workers._id`). */
export function resolveWorkerByDesktopUserId(
  db: Db,
  desktopUserId: string,
): ResultAsync<WorkerDoc, ApiError> {
  return ResultAsync.fromPromise(
    db.collection<{ _id: string | ObjectId }>("workers").findOne(buildIdFilter(desktopUserId)),
    (error) =>
      apiError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to load worker profile",
        service: "worker-app",
        originalError: error,
      }),
  ).andThen((raw) => {
    if (!raw) {
      return errAsync(
        apiError({
          code: "UNAUTHORIZED",
          message: "Worker account not found",
          service: "worker-app",
        }),
      );
    }
    const parsed = workerDocSchema.safeParse(raw);
    if (!parsed.success || parsed.data.deleted) {
      return errAsync(
        apiError({
          code: "UNAUTHORIZED",
          message: "Worker account is inactive",
          service: "worker-app",
        }),
      );
    }
    return okAsync(parsed.data);
  });
}

async function fetchHomeDashboardDocuments(params: {
  db: Db;
  worker: WorkerDoc;
  currentYear: number;
  todayStartMs: number;
  todayEndMs: number;
}) {
  const { db, worker, currentYear, todayStartMs, todayEndMs } = params;
  const workerBookingIds = Array.from(new Set([worker.id, worker._id]));

  const [
    rawCalendars,
    rawClosures,
    rawCenters,
    rawLedgerEntries,
    rawPendingWorktimes,
    rawBookings,
  ] = await Promise.all([
    db.collection("calendars").find({}).sort({ from: -1 }).toArray(),
    db.collection("closures").find({}).toArray(),
    db.collection("centers").find({}).sort({ index: 1 }).toArray(),
    db
      .collection("workerHolidays")
      .find({ workerIndex: worker.index, year: currentYear })
      .toArray(),
    db.collection("worktime").find({ workerIndex: worker.index, status: "pending" }).toArray(),
    db
      .collection("bookings")
      .find({
        workerId: { $in: workerBookingIds },
        start: { $lte: todayEndMs },
        end: { $gte: todayStartMs },
      })
      .toArray(),
  ]);

  return {
    calendars: parseCalendars(rawCalendars),
    closures: parseClosures(rawClosures),
    centersByIndex: parseCentersByIndex(rawCenters),
    ledgerEntries: parseLedgerEntries(rawLedgerEntries),
    rawPendingWorktimes,
    rawBookings,
  };
}

function countClientAppointments(rawBookings: readonly unknown[]): number {
  let count = 0;
  for (const raw of rawBookings) {
    const parsed = bookingDocSchema.safeParse(raw);
    if (parsed.success && isClientAppointment(parsed.data)) {
      count += 1;
    }
  }
  return count;
}

function countPendingWorktimes(rawPendingWorktimes: readonly unknown[]): number {
  let count = 0;
  for (const raw of rawPendingWorktimes) {
    const parsed = worktimeDocSchema.safeParse(raw);
    if (parsed.success && parsed.data.status === "pending") {
      count += 1;
    }
  }
  return count;
}

/** Returns the worker's Home dashboard snapshot: profile, today's shift, FEFO holiday summary, and pending worktime count. */
export async function getWorkerHomeSummary(
  db: Db,
  worker: WorkerDoc,
  nowMs = Date.now(),
): Promise<WorkerHomeOutput> {
  await ensureWorkerHolidaysIndexes(db);
  // Instant sync so workers immediately see shifts that just ended when opening the app.
  await syncCompletedWorkerHours({ db, workerIndex: worker.index, nowMs }).catch((err: unknown) => {
    console.warn("[worker-app] Failed to sync completed worker hours on home load", err);
  });

  const todayParts = getAdminMadridParts(nowMs);
  const todayStr = todayParts.dateStr;
  const currentYear = todayParts.year;
  const { startMs: todayStartMs, endMs: todayEndMs } = getMadridDateStartEndMs(todayStr);

  const sources = await fetchHomeDashboardDocuments({
    db,
    worker,
    currentYear,
    todayStartMs,
    todayEndMs,
  });

  const daySchedule = resolveWorkerDayStatus({
    calendars: sources.calendars,
    closures: sources.closures,
    centersByIndex: sources.centersByIndex,
    workerIndex: worker.index,
    dateStr: todayStr,
  });

  const balance = computeWorkerHolidayBalance({
    entries: sources.ledgerEntries,
    holidays: sources.closures.filter((c) => c.type === "holiday"),
    bankHolidays: sources.closures.filter((c) => c.type === "bankHoliday"),
    workerIndex: worker.index,
    year: currentYear,
    asOfDate: todayStr,
    resolveWorkerCenterForDate: createCalendarCenterResolver(sources.calendars),
  });

  return workerHomeOutputSchema.parse({
    profile: toWorkerProfile(worker),
    todayShift: {
      date: todayStr,
      dayStatus: daySchedule.dayStatus,
      center: daySchedule.center,
      slots: daySchedule.slots,
      appointmentsCount: countClientAppointments(sources.rawBookings),
      closureDescription: daySchedule.closureDescription,
    },
    holidaySummary: {
      year: currentYear,
      allocatedDays: balance.allocatedDays,
      usedDays: balance.usedDays,
      pendingDays: balance.pendingDays,
      expiredDays: balance.expiredDays,
      availableDays: balance.availableDays,
      expiringSoonDays: balance.expiringSoonDays,
      nextExpiryDate: balance.nextExpiryDate,
    },
    pendingWorktimeCount: countPendingWorktimes(sources.rawPendingWorktimes),
  });
}
