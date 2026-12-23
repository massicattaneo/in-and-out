import {
  apiError,
  calendarDocSchema,
  closureDocSchema,
  computeWorkerHolidayBalance,
  workerDocSchema,
  workerHolidayDocSchema,
  type ApiError,
  type CalendarDoc,
  type ClosureDoc,
  type InitializeYearHolidaysInput,
  type ResolveWorkerCenterForDate,
  type WorkerDoc,
  type WorkerHolidayLedgerEntry,
} from "@in-and-out/domain";
import { ObjectId, type Db } from "mongodb";
import { errAsync, ResultAsync } from "neverthrow";
import { resolveDayCalendarSlots } from "../booking.js";
import {
  collectWorkerIndexesWithEntries,
  ensureWorkerHolidaysIndexes,
} from "./holidayPersistence.js";

export interface InitializeYearHolidaysResult {
  fromYear: number;
  toYear: number;
  annualInsertedCount: number;
  carryoverInsertedCount: number;
  skippedWorkersCount: number;
}

interface YearRolloverContext {
  activeWorkers: WorkerDoc[];
  fromEntries: WorkerHolidayLedgerEntry[];
  workersWithToEntries: Set<number>;
  bankHolidays: ClosureDoc[];
  holidayClosures: ClosureDoc[];
  resolveCenter: ResolveWorkerCenterForDate;
}

interface WorkerRolloverCounts {
  annualInsertedCount: number;
  carryoverInsertedCount: number;
  skipped: boolean;
}

function createCalendarCenterResolver(
  calendars: readonly CalendarDoc[],
): ResolveWorkerCenterForDate {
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

function parseHolidayLedgerEntries(rawEntries: readonly unknown[]): WorkerHolidayLedgerEntry[] {
  const entries: WorkerHolidayLedgerEntry[] = [];
  for (const raw of rawEntries) {
    const parsed = workerHolidayDocSchema.safeParse(raw);
    if (!parsed.success) continue;
    entries.push({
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
  return entries;
}

function parseActiveWorkers(rawWorkers: readonly unknown[]): WorkerDoc[] {
  const workers: WorkerDoc[] = [];
  for (const raw of rawWorkers) {
    const parsed = workerDocSchema.safeParse(raw);
    if (!parsed.success) continue;
    if (parsed.data.deleted || parsed.data.isWaitingList) continue;
    workers.push(parsed.data);
  }
  return workers;
}

function parseClosuresByType(rawClosures: readonly unknown[]): {
  bankHolidays: ClosureDoc[];
  holidayClosures: ClosureDoc[];
} {
  const closures: ClosureDoc[] = [];
  for (const raw of rawClosures) {
    const parsed = closureDocSchema.safeParse(raw);
    if (parsed.success) closures.push(parsed.data);
  }
  return {
    bankHolidays: closures.filter((c) => c.type === "bankHoliday"),
    holidayClosures: closures.filter((c) => c.type === "holiday"),
  };
}

function parseCalendars(rawCalendars: readonly unknown[]): CalendarDoc[] {
  const calendars: CalendarDoc[] = [];
  for (const raw of rawCalendars) {
    const parsed = calendarDocSchema.safeParse(raw);
    if (parsed.success) calendars.push(parsed.data);
  }
  return calendars;
}

async function loadYearRolloverContext(
  db: Db,
  input: InitializeYearHolidaysInput,
): Promise<YearRolloverContext> {
  await ensureWorkerHolidaysIndexes(db);
  const [rawWorkers, rawFromEntries, rawToEntries, rawClosures, rawCalendars] = await Promise.all([
    db.collection("workers").find({}).sort({ index: 1 }).toArray(),
    db.collection("workerHolidays").find({ year: input.fromYear }).toArray(),
    db.collection("workerHolidays").find({ year: input.toYear }).toArray(),
    input.includeCarryover ? db.collection("closures").find({}).toArray() : Promise.resolve([]),
    input.includeCarryover
      ? db.collection("calendars").find({}).sort({ from: -1 }).toArray()
      : Promise.resolve([]),
  ]);

  const { bankHolidays, holidayClosures } = parseClosuresByType(rawClosures);
  const calendars = parseCalendars(rawCalendars);

  return {
    activeWorkers: parseActiveWorkers(rawWorkers),
    fromEntries: parseHolidayLedgerEntries(rawFromEntries),
    workersWithToEntries: collectWorkerIndexesWithEntries(rawToEntries),
    bankHolidays,
    holidayClosures,
    resolveCenter: createCalendarCenterResolver(calendars),
  };
}

async function insertAnnualAllocationsForWorker(params: {
  db: Db;
  workerIndex: number;
  annualEntries: readonly WorkerHolidayLedgerEntry[];
  toYear: number;
  nowMs: number;
  createdBy?: string;
}): Promise<number> {
  let insertedCount = 0;
  for (const annual of params.annualEntries) {
    await params.db.collection("workerHolidays").insertOne({
      _id: new ObjectId(),
      workerIndex: params.workerIndex,
      year: params.toYear,
      days: annual.days,
      category: "annual",
      description: `Cuota anual ${params.toYear}`,
      expiresAt: null,
      created: params.nowMs,
      ...(params.createdBy ? { createdBy: params.createdBy } : {}),
    });
    insertedCount += 1;
  }
  return insertedCount;
}

async function insertCarryoverAllocationForWorker(params: {
  db: Db;
  workerIndex: number;
  input: InitializeYearHolidaysInput;
  context: YearRolloverContext;
  nowMs: number;
  createdBy?: string;
}): Promise<number> {
  if (!params.input.includeCarryover) return 0;

  const balance = computeWorkerHolidayBalance({
    entries: params.context.fromEntries,
    holidays: params.context.holidayClosures,
    bankHolidays: params.context.bankHolidays,
    workerIndex: params.workerIndex,
    year: params.input.fromYear,
    asOfDate: `${params.input.fromYear}-12-31`,
    resolveWorkerCenterForDate: params.context.resolveCenter,
  });

  if (balance.availableDays <= 0) return 0;

  await params.db.collection("workerHolidays").insertOne({
    _id: new ObjectId(),
    workerIndex: params.workerIndex,
    year: params.input.toYear,
    days: balance.availableDays,
    category: "carryover",
    description: `Remanente ${params.input.fromYear}`,
    expiresAt: params.input.carryoverExpiresAt ?? null,
    created: params.nowMs + 1,
    ...(params.createdBy ? { createdBy: params.createdBy } : {}),
  });
  return 1;
}

async function rolloverWorkerHolidays(params: {
  db: Db;
  workerIndex: number;
  input: InitializeYearHolidaysInput;
  context: YearRolloverContext;
  nowMs: number;
  createdBy?: string;
}): Promise<WorkerRolloverCounts> {
  if (params.context.workersWithToEntries.has(params.workerIndex)) {
    return { annualInsertedCount: 0, carryoverInsertedCount: 0, skipped: true };
  }

  const workerAnnualEntries = params.context.fromEntries.filter(
    (entry) => entry.workerIndex === params.workerIndex && entry.category === "annual",
  );

  const annualInsertedCount = await insertAnnualAllocationsForWorker({
    db: params.db,
    workerIndex: params.workerIndex,
    annualEntries: workerAnnualEntries,
    toYear: params.input.toYear,
    nowMs: params.nowMs,
    createdBy: params.createdBy,
  });

  const carryoverInsertedCount = await insertCarryoverAllocationForWorker({
    db: params.db,
    workerIndex: params.workerIndex,
    input: params.input,
    context: params.context,
    nowMs: params.nowMs,
    createdBy: params.createdBy,
  });

  return {
    annualInsertedCount,
    carryoverInsertedCount,
    skipped: annualInsertedCount === 0 && carryoverInsertedCount === 0,
  };
}

async function executeYearRollover(params: {
  db: Db;
  input: InitializeYearHolidaysInput;
  nowMs: number;
  createdBy?: string;
}): Promise<InitializeYearHolidaysResult> {
  const context = await loadYearRolloverContext(params.db, params.input);
  let annualInsertedCount = 0;
  let carryoverInsertedCount = 0;
  let skippedWorkersCount = 0;

  for (const worker of context.activeWorkers) {
    const counts = await rolloverWorkerHolidays({
      db: params.db,
      workerIndex: worker.index,
      input: params.input,
      context,
      nowMs: params.nowMs,
      createdBy: params.createdBy,
    });
    annualInsertedCount += counts.annualInsertedCount;
    carryoverInsertedCount += counts.carryoverInsertedCount;
    if (counts.skipped) {
      skippedWorkersCount += 1;
    }
  }

  return {
    fromYear: params.input.fromYear,
    toYear: params.input.toYear,
    annualInsertedCount,
    carryoverInsertedCount,
    skippedWorkersCount,
  };
}

/**
 * Copies `annual` allocations from `fromYear` to `toYear` for active workers without entries in `toYear`,
 * and optionally adds remaining positive days from `fromYear` as `carryover` entries with `carryoverExpiresAt`.
 */
export function initializeYearHolidays(
  db: Db,
  input: InitializeYearHolidaysInput,
  options?: { createdBy?: string; nowMs?: number },
): ResultAsync<InitializeYearHolidaysResult, ApiError> {
  if (input.fromYear === input.toYear) {
    return errAsync(
      apiError({
        code: "BAD_REQUEST",
        message: "El año de origen y destino deben ser distintos",
        service: "admin-worker-holidays",
      }),
    );
  }

  const nowMs = options?.nowMs ?? Date.now();

  return ResultAsync.fromPromise(
    executeYearRollover({ db, input, nowMs, createdBy: options?.createdBy }),
    (error) =>
      apiError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to initialize holiday year",
        service: "admin-worker-holidays",
        originalError: error,
      }),
  );
}
