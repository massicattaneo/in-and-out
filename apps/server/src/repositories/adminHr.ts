import {
  calendarDocSchema,
  closureDocSchema,
  computeWorkerHolidayBalance,
  getAdminMadridParts,
  workerDocSchema,
  workerHolidayDocSchema,
  type AdminHolidaySummaryInput,
  type AdminHolidaySummaryOutput,
  type AdminWorkerHolidaySummaryItem,
  type CalendarDoc,
  type ClosureDoc,
  type ResolveWorkerCenterForDate,
  type WorkerHolidayLedgerEntry,
} from "@in-and-out/domain";
import type { Db } from "mongodb";
import { ensureWorkerHolidaysIndexes } from "./adminWorkerHolidays.js";
import { resolveDayCalendarSlots } from "./booking.js";

function createCalendarCenterResolver(calendars: readonly CalendarDoc[]): ResolveWorkerCenterForDate {
  const slotsByDate = new Map<string, ReturnType<typeof resolveDayCalendarSlots>>();
  return (dateStr, _dayOfWeek, _dayMiddayMs, workerIndex) => {
    let slots = slotsByDate.get(dateStr);
    if (!slots) {
      slots = resolveDayCalendarSlots(calendars, dateStr);
      slotsByDate.set(dateStr, slots);
    }
    return slots.find((slot) => slot.workerIndex === workerIndex)?.centerIndex;
  };
}

export async function getAdminHolidaySummary(
  db: Db,
  input: AdminHolidaySummaryInput,
  nowMs = Date.now(),
): Promise<AdminHolidaySummaryOutput> {
  await ensureWorkerHolidaysIndexes(db);
  const asOfDate = input.asOfDate ?? getAdminMadridParts(nowMs).dateStr;

  const [rawWorkers, rawEntries, rawClosures, rawCalendars] = await Promise.all([
    db.collection("workers").find({}).sort({ index: 1 }).toArray(),
    db.collection("workerHolidays").find({ year: input.year }).toArray(),
    db.collection("closures").find({}).toArray(),
    db.collection("calendars").find({}).sort({ from: -1 }).toArray(),
  ]);

  const ledgerEntries: WorkerHolidayLedgerEntry[] = [];
  for (const raw of rawEntries) {
    const parsed = workerHolidayDocSchema.safeParse(raw);
    if (!parsed.success) continue;
    ledgerEntries.push({
      id: parsed.data._id,
      workerIndex: parsed.data.workerIndex,
      year: parsed.data.year,
      days: parsed.data.days,
      category: parsed.data.category,
      description: parsed.data.description,
      expiresAt: parsed.data.expiresAt ?? null,
      created: parsed.data.created,
    });
  }

  const closures: ClosureDoc[] = [];
  for (const raw of rawClosures) {
    const parsed = closureDocSchema.safeParse(raw);
    if (parsed.success) closures.push(parsed.data);
  }
  const bankHolidays = closures.filter((c) => c.type === "bankHoliday");
  const holidayClosures = closures.filter((c) => c.type === "holiday");

  const calendars: CalendarDoc[] = [];
  for (const raw of rawCalendars) {
    const parsed = calendarDocSchema.safeParse(raw);
    if (parsed.success) calendars.push(parsed.data);
  }
  const resolveCenter = createCalendarCenterResolver(calendars);

  const workers: AdminWorkerHolidaySummaryItem[] = [];
  let hasLegacyPositive = false;

  for (const raw of rawWorkers) {
    const parsed = workerDocSchema.safeParse(raw);
    if (!parsed.success) continue;
    const worker = parsed.data;
    if (worker.deleted || worker.isWaitingList) continue;

    if (typeof worker.totalHolidays === "number" && worker.totalHolidays > 0) {
      hasLegacyPositive = true;
    }

    const balance = computeWorkerHolidayBalance({
      entries: ledgerEntries,
      holidays: holidayClosures,
      bankHolidays,
      workerIndex: worker.index,
      year: input.year,
      asOfDate,
      resolveWorkerCenterForDate: resolveCenter,
    });

    workers.push({
      workerId: worker.id,
      workerIndex: worker.index,
      workerLabel: worker.label,
      workerFullName: worker.fullName,
      ...balance,
    });
  }

  workers.sort((a, b) => a.workerIndex - b.workerIndex);

  return {
    year: input.year,
    asOfDate,
    hasLegacyImportCandidates: ledgerEntries.length === 0 && hasLegacyPositive,
    workers,
  };
}
