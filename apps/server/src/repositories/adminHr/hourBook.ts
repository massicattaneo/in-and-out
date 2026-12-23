import {
  calendarDocSchema,
  centerDocSchema,
  closureDocSchema,
  getAdminMadridParts,
  getMadridDateStartEndMs,
  toMadridClosureDateSpan,
  workerDocSchema,
  worktimeDocSchema,
  type AdminHourBookEntry,
  type AdminHourBookInput,
  type AdminHourBookOutput,
  type AdminHourBookWorker,
  type ClosureDoc,
  type ResolveWorkerCenterForDate,
  type WorkerDoc,
  type WorktimeDoc,
} from "@in-and-out/domain";
import type { Db } from "mongodb";
import {
  createCalendarCenterResolver,
  enumerateDateRange,
  getWorktimeDurationHours,
  parseValidDocs,
  round2,
} from "./calendarSchedule.js";

interface WorkerClosureEntry {
  status: "holiday" | "exception";
  description: string;
}

interface CenterClosureEntry {
  status: "bankHoliday" | "closure";
  description: string;
}

interface HourBookClosureMaps {
  workerClosureByDate: Map<string, WorkerClosureEntry>;
  centerClosureByDate: Map<string, CenterClosureEntry>;
}

function groupWorktimesByWorkerDate(params: {
  rawWorktimes: readonly unknown[];
  rangeStartMs: number;
  rangeEndMs: number;
  workerIndex: number | undefined;
  centerIndex: number | undefined;
}): { worktimesByWorkerDate: Map<string, WorktimeDoc[]>; workersWithWorktime: Set<number> } {
  const worktimesByWorkerDate = new Map<string, WorktimeDoc[]>();
  const workersWithWorktime = new Set<number>();

  for (const wt of parseValidDocs(params.rawWorktimes, worktimeDocSchema)) {
    if (wt.from < params.rangeStartMs || wt.from > params.rangeEndMs) continue;
    if (wt.status === "not-worked") continue;
    if (params.workerIndex !== undefined && wt.workerIndex !== params.workerIndex) continue;
    if (params.centerIndex !== undefined && wt.centerIndex !== params.centerIndex) continue;

    const dateStr = getAdminMadridParts(wt.from).dateStr;
    const key = `${wt.workerIndex}:${dateStr}`;
    const list = worktimesByWorkerDate.get(key) ?? [];
    list.push(wt);
    worktimesByWorkerDate.set(key, list);
    workersWithWorktime.add(wt.workerIndex);
  }

  return { worktimesByWorkerDate, workersWithWorktime };
}

function recordWorkerExceptionDates(
  closure: ClosureDoc,
  dates: readonly string[],
  workerClosureByDate: Map<string, WorkerClosureEntry>,
): void {
  if (closure.workerIndex === undefined) return;
  const description = closure.description || "Baja";
  for (const dateStr of dates) {
    workerClosureByDate.set(`${closure.workerIndex}:${dateStr}`, {
      status: "exception",
      description,
    });
  }
}

function recordWorkerHolidayDates(
  closure: ClosureDoc,
  dates: readonly string[],
  workerClosureByDate: Map<string, WorkerClosureEntry>,
): void {
  if (closure.workerIndex === undefined) return;
  const description = closure.description || "Vacaciones";
  for (const dateStr of dates) {
    const key = `${closure.workerIndex}:${dateStr}`;
    if (!workerClosureByDate.has(key)) {
      workerClosureByDate.set(key, { status: "holiday", description });
    }
  }
}

function recordCenterClosureEntries(
  closure: ClosureDoc,
  dates: readonly string[],
  centerClosureByDate: Map<string, CenterClosureEntry>,
): void {
  if (closure.centerIndex === undefined) return;
  if (closure.type !== "bankHoliday" && closure.type !== "closure") return;
  const fallbackLabel = closure.type === "bankHoliday" ? "Festivo" : "Cierre";
  const description = closure.description || fallbackLabel;
  for (const dateStr of dates) {
    centerClosureByDate.set(`${closure.centerIndex}:${dateStr}`, {
      status: closure.type,
      description,
    });
  }
}

function applyClosureToHourBookMaps(
  closure: ClosureDoc,
  dates: readonly string[],
  maps: HourBookClosureMaps,
): void {
  if (closure.type === "exception") {
    recordWorkerExceptionDates(closure, dates, maps.workerClosureByDate);
    return;
  }
  if (closure.type === "holiday" && closure.status === "accepted") {
    recordWorkerHolidayDates(closure, dates, maps.workerClosureByDate);
    return;
  }
  recordCenterClosureEntries(closure, dates, maps.centerClosureByDate);
}

function buildHourBookClosureMaps(
  rawClosures: readonly unknown[],
  fromDate: string,
  toDate: string,
): HourBookClosureMaps {
  const maps: HourBookClosureMaps = {
    workerClosureByDate: new Map<string, WorkerClosureEntry>(),
    centerClosureByDate: new Map<string, CenterClosureEntry>(),
  };

  for (const closure of parseValidDocs(rawClosures, closureDocSchema)) {
    const { fromDate: cFrom, toDate: cTo } = toMadridClosureDateSpan(closure.from, closure.to);
    if (cTo < fromDate || cFrom > toDate) continue;
    const clampedFrom = cFrom < fromDate ? fromDate : cFrom;
    const clampedTo = cTo > toDate ? toDate : cTo;
    applyClosureToHourBookMaps(closure, enumerateDateRange(clampedFrom, clampedTo), maps);
  }

  return maps;
}

function buildWorktimeDayEntry(params: {
  workerIndex: number;
  dateStr: string;
  dayWorktimes: WorktimeDoc[];
  centerLabelByIndex: ReadonlyMap<number, string>;
}): { entry: AdminHourBookEntry; workedHours: number; isPending: boolean } {
  const { workerIndex, dateStr, dayWorktimes, centerLabelByIndex } = params;
  dayWorktimes.sort((a, b) => a.from - b.from);
  const first = dayWorktimes[0]!;
  const last = dayWorktimes[dayWorktimes.length - 1]!;
  const dayHours = round2(dayWorktimes.reduce((sum, wt) => sum + getWorktimeDurationHours(wt), 0));
  const isPending = dayWorktimes.some((wt) => wt.status === "pending");

  return {
    entry: {
      date: dateStr,
      workerIndex,
      centerIndex: first.centerIndex,
      centerLabel: centerLabelByIndex.get(first.centerIndex) ?? `Centro #${first.centerIndex}`,
      fromLabel: getAdminMadridParts(first.from).timeLabel,
      toLabel: getAdminMadridParts(last.to).timeLabel,
      hours: dayHours,
      status: isPending ? "pending" : "worked",
      overtime: dayHours > 8,
      note: dayWorktimes.length > 1 ? `${dayWorktimes.length} tramos` : null,
    },
    workedHours: isPending ? 0 : dayHours,
    isPending,
  };
}

interface ResolveClosureDayEntryParams {
  workerIndex: number;
  dateStr: string;
  centerFilter: number | undefined;
  closures: HourBookClosureMaps;
  centerLabelByIndex: ReadonlyMap<number, string>;
  resolveCenter: ResolveWorkerCenterForDate;
}

function resolveClosureDayEntry(params: ResolveClosureDayEntryParams): AdminHourBookEntry | null {
  const { workerIndex, dateStr, centerFilter, closures, centerLabelByIndex, resolveCenter } =
    params;
  const scheduledCenter = resolveCenter(dateStr, 0, 0, workerIndex);
  const workerClosure = closures.workerClosureByDate.get(`${workerIndex}:${dateStr}`);

  if (workerClosure) {
    if (centerFilter !== undefined && scheduledCenter !== centerFilter) return null;
    const centerLabel =
      scheduledCenter !== undefined
        ? (centerLabelByIndex.get(scheduledCenter) ?? `Centro #${scheduledCenter}`)
        : null;
    return {
      date: dateStr,
      workerIndex,
      centerIndex: scheduledCenter ?? null,
      centerLabel,
      fromLabel: null,
      toLabel: null,
      hours: 0,
      status: workerClosure.status,
      overtime: false,
      note: workerClosure.description,
    };
  }

  if (scheduledCenter === undefined) return null;
  if (centerFilter !== undefined && scheduledCenter !== centerFilter) return null;
  const centerClosure = closures.centerClosureByDate.get(`${scheduledCenter}:${dateStr}`);
  if (!centerClosure) return null;

  return {
    date: dateStr,
    workerIndex,
    centerIndex: scheduledCenter,
    centerLabel: centerLabelByIndex.get(scheduledCenter) ?? `Centro #${scheduledCenter}`,
    fromLabel: null,
    toLabel: null,
    hours: 0,
    status: centerClosure.status,
    overtime: false,
    note: centerClosure.description,
  };
}

interface BuildWorkerHourBookParams {
  worker: WorkerDoc;
  allDates: readonly string[];
  centerFilter: number | undefined;
  worktimesByWorkerDate: ReadonlyMap<string, WorktimeDoc[]>;
  closures: HourBookClosureMaps;
  centerLabelByIndex: ReadonlyMap<number, string>;
  resolveCenter: ResolveWorkerCenterForDate;
}

function buildWorkerHourBook(params: BuildWorkerHourBookParams): AdminHourBookWorker | null {
  const entries: AdminHourBookEntry[] = [];
  let totalHours = 0;
  let pendingDays = 0;

  for (const dateStr of params.allDates) {
    const dayWorktimes = params.worktimesByWorkerDate.get(`${params.worker.index}:${dateStr}`);
    if (dayWorktimes && dayWorktimes.length > 0) {
      const built = buildWorktimeDayEntry({
        workerIndex: params.worker.index,
        dateStr,
        dayWorktimes,
        centerLabelByIndex: params.centerLabelByIndex,
      });
      entries.push(built.entry);
      totalHours += built.workedHours;
      if (built.isPending) pendingDays += 1;
      continue;
    }

    const closureEntry = resolveClosureDayEntry({
      workerIndex: params.worker.index,
      dateStr,
      centerFilter: params.centerFilter,
      closures: params.closures,
      centerLabelByIndex: params.centerLabelByIndex,
      resolveCenter: params.resolveCenter,
    });
    if (closureEntry) entries.push(closureEntry);
  }

  if (entries.length === 0 && params.centerFilter !== undefined) return null;

  return {
    workerIndex: params.worker.index,
    workerLabel: params.worker.label,
    workerFullName: params.worker.fullName,
    totalHours: round2(totalHours),
    pendingDays,
    entries,
  };
}

export async function getAdminHourBook(
  db: Db,
  input: AdminHourBookInput,
): Promise<AdminHourBookOutput> {
  const rangeStartMs = getMadridDateStartEndMs(input.fromDate).startMs;
  const rangeEndMs = getMadridDateStartEndMs(input.toDate).endMs;

  const [rawWorkers, rawCenters, rawWorktimes, rawClosures, rawCalendars] = await Promise.all([
    db.collection("workers").find({}).sort({ index: 1 }).toArray(),
    db.collection("centers").find({}).sort({ index: 1 }).toArray(),
    db
      .collection("worktime")
      .find({ from: { $gte: rangeStartMs, $lte: rangeEndMs } })
      .sort({ from: 1 })
      .toArray(),
    db.collection("closures").find({}).toArray(),
    db.collection("calendars").find({}).sort({ from: -1 }).toArray(),
  ]);

  const workers = parseValidDocs(rawWorkers, workerDocSchema).filter(
    (w) => !w.isWaitingList && (input.workerIndex === undefined || w.index === input.workerIndex),
  );
  const centerLabelByIndex = new Map(
    parseValidDocs(rawCenters, centerDocSchema).map((c) => [c.index, c.label] as const),
  );
  const resolveCenter = createCalendarCenterResolver(
    parseValidDocs(rawCalendars, calendarDocSchema),
  );
  const { worktimesByWorkerDate, workersWithWorktime } = groupWorktimesByWorkerDate({
    rawWorktimes,
    rangeStartMs,
    rangeEndMs,
    workerIndex: input.workerIndex,
    centerIndex: input.centerIndex,
  });
  const closures = buildHourBookClosureMaps(rawClosures, input.fromDate, input.toDate);
  const allDates = enumerateDateRange(input.fromDate, input.toDate);

  const resultWorkers: AdminHourBookWorker[] = [];
  for (const worker of workers) {
    if (worker.deleted && !workersWithWorktime.has(worker.index)) continue;
    const book = buildWorkerHourBook({
      worker,
      allDates,
      centerFilter: input.centerIndex,
      worktimesByWorkerDate,
      closures,
      centerLabelByIndex,
      resolveCenter,
    });
    if (book) resultWorkers.push(book);
  }

  resultWorkers.sort((a, b) => a.workerIndex - b.workerIndex);
  return { fromDate: input.fromDate, toDate: input.toDate, workers: resultWorkers };
}
