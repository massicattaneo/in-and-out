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
  type ClosureDoc,
  type ResolveWorkerCenterForDate,
  type WorkerDoc,
  type WorkerHolidayDoc,
  type WorkerHolidayLedgerEntry,
} from "@in-and-out/domain";
import type { Db } from "mongodb";
import { ensureWorkerHolidaysIndexes } from "../adminWorkerHolidays.js";
import { createCalendarCenterResolver, parseValidDocs } from "./calendarSchedule.js";

function toLedgerEntry(doc: WorkerHolidayDoc): WorkerHolidayLedgerEntry {
  return {
    id: doc._id,
    workerIndex: doc.workerIndex,
    year: doc.year,
    days: doc.days,
    category: doc.category,
    description: doc.description,
    expiresAt: doc.expiresAt ?? null,
    created: doc.created,
  };
}

interface BuildWorkerHolidaySummariesParams {
  workers: readonly WorkerDoc[];
  ledgerEntries: readonly WorkerHolidayLedgerEntry[];
  holidayClosures: readonly ClosureDoc[];
  bankHolidays: readonly ClosureDoc[];
  year: number;
  asOfDate: string;
  resolveCenter: ResolveWorkerCenterForDate;
}

function buildWorkerHolidaySummaries(params: BuildWorkerHolidaySummariesParams): {
  workers: AdminWorkerHolidaySummaryItem[];
  hasLegacyPositive: boolean;
} {
  const summaries: AdminWorkerHolidaySummaryItem[] = [];
  let hasLegacyPositive = false;

  for (const worker of params.workers) {
    if (worker.deleted || worker.isWaitingList) continue;

    if (typeof worker.totalHolidays === "number" && worker.totalHolidays > 0) {
      hasLegacyPositive = true;
    }

    const balance = computeWorkerHolidayBalance({
      entries: params.ledgerEntries,
      holidays: params.holidayClosures,
      bankHolidays: params.bankHolidays,
      workerIndex: worker.index,
      year: params.year,
      asOfDate: params.asOfDate,
      resolveWorkerCenterForDate: params.resolveCenter,
    });

    summaries.push({
      workerId: worker.id,
      workerIndex: worker.index,
      workerLabel: worker.label,
      workerFullName: worker.fullName,
      ...balance,
    });
  }

  summaries.sort((a, b) => a.workerIndex - b.workerIndex);
  return { workers: summaries, hasLegacyPositive };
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

  const ledgerEntries = parseValidDocs(rawEntries, workerHolidayDocSchema).map(toLedgerEntry);
  const closures = parseValidDocs(rawClosures, closureDocSchema);
  const calendars = parseValidDocs(rawCalendars, calendarDocSchema);
  const workers = parseValidDocs(rawWorkers, workerDocSchema);

  const summary = buildWorkerHolidaySummaries({
    workers,
    ledgerEntries,
    holidayClosures: closures.filter((c) => c.type === "holiday"),
    bankHolidays: closures.filter((c) => c.type === "bankHoliday"),
    year: input.year,
    asOfDate,
    resolveCenter: createCalendarCenterResolver(calendars),
  });

  return {
    year: input.year,
    asOfDate,
    hasLegacyImportCandidates: ledgerEntries.length === 0 && summary.hasLegacyPositive,
    workers: summary.workers,
  };
}
