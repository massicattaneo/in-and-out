import {
  addDaysToDateStr,
  calculateHolidayDuration,
  computeWorkerHolidayBalance,
  diffCalendarDays,
  getAdminMadridParts,
  settingsDocSchema,
  toMadridClosureDateSpan,
  workerHolidayClosureItemSchema,
  workerHolidaysOutputSchema,
  type ClosureDoc,
  type ResolveWorkerCenterForDate,
  type WorkerDoc,
  type WorkerHolidayClosureItem,
  type WorkerHolidayLedgerEntry,
  type WorkerHolidaysOutput,
} from "@in-and-out/domain";
import type { Db } from "mongodb";
import { ensureWorkerHolidaysIndexes } from "../adminWorkerHolidays.js";
import {
  createCalendarCenterResolver,
  parseCalendars,
  parseClosures,
  parseLedgerEntries,
} from "./scheduleDocuments.js";

const DEFAULT_MIN_DAYS_HOLIDAY_REQUEST = 15;

export interface HolidayPlanningContext {
  ledgerEntries: WorkerHolidayLedgerEntry[];
  closures: ClosureDoc[];
  bankHolidays: ClosureDoc[];
  holidayClosures: ClosureDoc[];
  resolveCenter: ResolveWorkerCenterForDate;
  minDaysHolidayRequest: number;
  earliestAllowedDate: string;
}

async function getMinDaysHolidayRequest(db: Db): Promise<number> {
  const raw = await db.collection("settings").findOne({});
  if (!raw) return DEFAULT_MIN_DAYS_HOLIDAY_REQUEST;
  const parsed = settingsDocSchema.safeParse(raw);
  if (parsed.success && Number.isFinite(parsed.data.minDaysHolidayRequest)) {
    return Math.max(0, Math.round(parsed.data.minDaysHolidayRequest));
  }
  const fallback = (raw as Record<string, unknown>).minDaysHolidayRequest;
  if (typeof fallback === "number" && Number.isFinite(fallback)) {
    return Math.max(0, Math.round(fallback));
  }
  return DEFAULT_MIN_DAYS_HOLIDAY_REQUEST;
}

export async function loadHolidayPlanningContext(params: {
  db: Db;
  workerIndex: number;
  year: number;
  asOfDate: string;
}): Promise<HolidayPlanningContext> {
  const { db, workerIndex, year, asOfDate } = params;
  const [rawLedgerEntries, rawClosures, rawCalendars, minDaysHolidayRequest] = await Promise.all([
    db.collection("workerHolidays").find({ workerIndex, year }).toArray(),
    db.collection("closures").find({}).toArray(),
    db.collection("calendars").find({}).sort({ from: -1 }).toArray(),
    getMinDaysHolidayRequest(db),
  ]);

  const closures = parseClosures(rawClosures);
  const calendars = parseCalendars(rawCalendars);

  return {
    ledgerEntries: parseLedgerEntries(rawLedgerEntries),
    closures,
    bankHolidays: closures.filter((c) => c.type === "bankHoliday"),
    holidayClosures: closures.filter((c) => c.type === "holiday"),
    resolveCenter: createCalendarCenterResolver(calendars),
    minDaysHolidayRequest,
    earliestAllowedDate: addDaysToDateStr(asOfDate, minDaysHolidayRequest),
  };
}

function mapClosureToWorkerItem(params: {
  closure: ClosureDoc;
  workerIndex: number;
  bankHolidays: readonly ClosureDoc[];
  resolveCenter: ResolveWorkerCenterForDate;
}): WorkerHolidayClosureItem {
  const { closure, workerIndex, bankHolidays, resolveCenter } = params;
  const { fromDate, toDate } = toMadridClosureDateSpan(closure.from, closure.to);
  const workingDays =
    closure.type === "holiday"
      ? calculateHolidayDuration({
          from: closure.from,
          to: closure.to,
          workerIndex,
          bankHolidays,
          resolveWorkerCenterForDate: resolveCenter,
        })
      : Math.max(1, diffCalendarDays(fromDate, toDate) + 1);

  return workerHolidayClosureItemSchema.parse({
    id: closure._id,
    type: closure.type === "exception" ? "exception" : "holiday",
    status: closure.type === "holiday" ? (closure.status ?? "pending") : null,
    fromDate,
    toDate,
    from: closure.from,
    to: closure.to,
    workingDays,
    description: closure.description,
    created: closure.created,
    canCancel: closure.type === "holiday" && closure.status === "pending",
  });
}

function listWorkerYearClosureItems(params: {
  closures: readonly ClosureDoc[];
  workerIndex: number;
  year: number;
  bankHolidays: readonly ClosureDoc[];
  resolveCenter: ResolveWorkerCenterForDate;
}): WorkerHolidayClosureItem[] {
  const { closures, workerIndex, year, bankHolidays, resolveCenter } = params;
  return closures
    .filter((closure) => {
      if (closure.workerIndex !== workerIndex) return false;
      if (closure.type !== "holiday" && closure.type !== "exception") return false;
      return getAdminMadridParts(closure.from).year === year;
    })
    .sort((a, b) => b.from - a.from)
    .map((closure) =>
      mapClosureToWorkerItem({ closure, workerIndex, bankHolidays, resolveCenter }),
    );
}

/** Returns the worker's FEFO holiday balance, ledger movements, and holiday/baja list for a calendar year. */
export async function getWorkerHolidays(
  db: Db,
  worker: WorkerDoc,
  year: number,
  nowMs = Date.now(),
): Promise<WorkerHolidaysOutput> {
  await ensureWorkerHolidaysIndexes(db);
  const asOfDate = getAdminMadridParts(nowMs).dateStr;
  const context = await loadHolidayPlanningContext({
    db,
    workerIndex: worker.index,
    year,
    asOfDate,
  });

  const balance = computeWorkerHolidayBalance({
    entries: context.ledgerEntries,
    holidays: context.holidayClosures,
    bankHolidays: context.bankHolidays,
    workerIndex: worker.index,
    year,
    asOfDate,
    resolveWorkerCenterForDate: context.resolveCenter,
  });

  const workerYearClosures = listWorkerYearClosureItems({
    closures: context.closures,
    workerIndex: worker.index,
    year,
    bankHolidays: context.bankHolidays,
    resolveCenter: context.resolveCenter,
  });

  return workerHolidaysOutputSchema.parse({
    year,
    asOfDate,
    minDaysHolidayRequest: context.minDaysHolidayRequest,
    earliestAllowedDate: context.earliestAllowedDate,
    balance: {
      year,
      allocatedDays: balance.allocatedDays,
      usedDays: balance.usedDays,
      pendingDays: balance.pendingDays,
      expiredDays: balance.expiredDays,
      availableDays: balance.availableDays,
      expiringSoonDays: balance.expiringSoonDays,
      nextExpiryDate: balance.nextExpiryDate,
    },
    ledgerEntries: balance.entries,
    closures: workerYearClosures,
  });
}
