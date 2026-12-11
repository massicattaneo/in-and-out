import {
  apiError,
  calendarDocSchema,
  closureDocSchema,
  computeWorkerHolidayBalance,
  getAdminMadridParts,
  workerDocSchema,
  workerHolidayDocSchema,
  type AdminWorkerHolidayItem,
  type ApiError,
  type CalendarDoc,
  type ClosureDoc,
  type CreateWorkerHolidayInput,
  type InitializeYearHolidaysInput,
  type ListWorkerHolidaysInput,
  type ResolveWorkerCenterForDate,
  type UpdateWorkerHolidayInput,
  type WorkerHolidayLedgerEntry,
} from "@in-and-out/domain";
import { ObjectId, type Db, type Filter } from "mongodb";
import { errAsync, okAsync, ResultAsync } from "neverthrow";
import { resolveDayCalendarSlots } from "./booking.js";

let workerHolidaysIndexesEnsured = false;

function buildIdFilter(id: string): Filter<{ _id: string | ObjectId }> {
  const candidates: Array<string | ObjectId> = [id];
  if (ObjectId.isValid(id)) {
    candidates.push(new ObjectId(id));
  }
  return candidates.length === 1 ? { _id: id } : { _id: { $in: candidates } };
}

function toWorkerHolidayItem(
  doc: ReturnType<typeof workerHolidayDocSchema.parse>,
): AdminWorkerHolidayItem {
  return {
    id: doc._id,
    workerIndex: doc.workerIndex,
    year: doc.year,
    days: doc.days,
    category: doc.category,
    description: doc.description,
    expiresAt: doc.expiresAt ?? null,
    created: doc.created,
    updatedAt: doc.updatedAt ?? null,
    createdBy: doc.createdBy ?? null,
  };
}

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

/** Ensures MongoDB 3.6-compatible indexes on `workerHolidays` (safe on mock DBs). */
export async function ensureWorkerHolidaysIndexes(db: Db): Promise<void> {
  if (workerHolidaysIndexesEnsured) return;
  const col = db.collection("workerHolidays");
  if (typeof col.createIndex !== "function") {
    workerHolidaysIndexesEnsured = true;
    return;
  }
  try {
    await col.createIndex({ workerIndex: 1, year: 1 });
    await col.createIndex({ year: 1 });
    workerHolidaysIndexesEnsured = true;
  } catch {
    // Non-fatal on restricted or mock DB environments.
  }
}

export async function listWorkerHolidays(
  db: Db,
  input: ListWorkerHolidaysInput,
): Promise<AdminWorkerHolidayItem[]> {
  await ensureWorkerHolidaysIndexes(db);
  const filter: Record<string, unknown> = { year: input.year };
  if (input.workerIndex !== undefined) {
    filter.workerIndex = input.workerIndex;
  }

  const rawDocs = await db
    .collection("workerHolidays")
    .find(filter)
    .sort({ workerIndex: 1, created: 1 })
    .toArray();

  const items: AdminWorkerHolidayItem[] = [];
  for (const raw of rawDocs) {
    const parsed = workerHolidayDocSchema.safeParse(raw);
    if (!parsed.success) continue;
    items.push(toWorkerHolidayItem(parsed.data));
  }

  items.sort((a, b) => {
    if (a.workerIndex !== b.workerIndex) return a.workerIndex - b.workerIndex;
    return a.created - b.created;
  });

  return items;
}

export function createWorkerHoliday(
  db: Db,
  input: CreateWorkerHolidayInput,
  options?: { createdBy?: string; nowMs?: number },
): ResultAsync<AdminWorkerHolidayItem[], ApiError> {
  const uniqueWorkerIndexes = Array.from(new Set(input.workerIndexes));
  const nowMs = options?.nowMs ?? Date.now();

  return ResultAsync.fromPromise(
    (async () => {
      await ensureWorkerHolidaysIndexes(db);
      return db.collection("workers").find({}).toArray();
    })(),
    (error) =>
      apiError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to load workers",
        service: "admin-worker-holidays",
        originalError: error,
      }),
  ).andThen((rawWorkers) => {
    const validWorkerIndexes = new Set<number>();
    for (const raw of rawWorkers) {
      const parsed = workerDocSchema.safeParse(raw);
      if (parsed.success) {
        validWorkerIndexes.add(parsed.data.index);
      }
    }

    for (const workerIndex of uniqueWorkerIndexes) {
      if (!validWorkerIndexes.has(workerIndex)) {
        return errAsync(
          apiError({
            code: "BAD_REQUEST",
            message: `Empleado no encontrado (#${workerIndex})`,
            service: "admin-worker-holidays",
          }),
        );
      }
    }

    return ResultAsync.fromPromise(
      (async () => {
        const createdItems: AdminWorkerHolidayItem[] = [];
        for (const workerIndex of uniqueWorkerIndexes) {
          const _id = new ObjectId();
          const doc: Record<string, unknown> = {
            _id,
            workerIndex,
            year: input.year,
            days: input.days,
            category: input.category,
            description: input.description.trim(),
            expiresAt: input.expiresAt ?? null,
            created: nowMs,
            ...(options?.createdBy ? { createdBy: options.createdBy } : {}),
          };

          await db.collection("workerHolidays").insertOne(doc);
          createdItems.push(
            toWorkerHolidayItem(
              workerHolidayDocSchema.parse({ ...doc, _id: _id.toHexString() }),
            ),
          );
        }
        return createdItems;
      })(),
      (error) =>
        apiError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to create holiday allocation",
          service: "admin-worker-holidays",
          originalError: error,
        }),
    );
  });
}

export function updateWorkerHoliday(
  db: Db,
  input: UpdateWorkerHolidayInput,
  nowMs = Date.now(),
): ResultAsync<AdminWorkerHolidayItem, ApiError> {
  return ResultAsync.fromPromise(
    db.collection<{ _id: string | ObjectId }>("workerHolidays").findOne(buildIdFilter(input.id)),
    (error) =>
      apiError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to load holiday allocation",
        service: "admin-worker-holidays",
        originalError: error,
      }),
  ).andThen((existing) => {
    if (!existing) {
      return errAsync(
        apiError({
          code: "NOT_FOUND",
          message: "Movimiento de vacaciones no encontrado",
          service: "admin-worker-holidays",
        }),
      );
    }

    const parsedExisting = workerHolidayDocSchema.safeParse(existing);
    if (!parsedExisting.success) {
      return errAsync(
        apiError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Invalid holiday allocation document",
          service: "admin-worker-holidays",
        }),
      );
    }

    const $set = {
      days: input.days,
      category: input.category,
      description: input.description.trim(),
      expiresAt: input.expiresAt ?? null,
      updatedAt: nowMs,
    };

    return ResultAsync.fromPromise(
      db
        .collection<{ _id: string | ObjectId }>("workerHolidays")
        .updateOne(buildIdFilter(input.id), { $set }),
      (error) =>
        apiError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to update holiday allocation",
          service: "admin-worker-holidays",
          originalError: error,
        }),
    ).map(() =>
      toWorkerHolidayItem(
        workerHolidayDocSchema.parse({
          ...parsedExisting.data,
          ...$set,
        }),
      ),
    );
  });
}

export function deleteWorkerHoliday(
  db: Db,
  id: string,
): ResultAsync<{ id: string; deleted: true }, ApiError> {
  return ResultAsync.fromPromise(
    db.collection<{ _id: string | ObjectId }>("workerHolidays").deleteOne(buildIdFilter(id)),
    (error) =>
      apiError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to delete holiday allocation",
        service: "admin-worker-holidays",
        originalError: error,
      }),
  ).andThen((result) => {
    if (result.deletedCount === 0) {
      return errAsync(
        apiError({
          code: "NOT_FOUND",
          message: "Movimiento de vacaciones no encontrado",
          service: "admin-worker-holidays",
        }),
      );
    }
    return okAsync({ id, deleted: true as const });
  });
}

export interface ImportLegacyWorkerHolidaysResult {
  year: number;
  insertedCount: number;
  skippedCount: number;
}

/**
 * One-time idempotent migration from legacy `workers.totalHolidays` into `workerHolidays`.
 * Only inserts for active non-waiting-list workers with `totalHolidays > 0` that have no entries for `year`.
 */
export async function importLegacyWorkerHolidays(
  db: Db,
  params: { year: number; createdBy?: string; nowMs?: number },
): Promise<ImportLegacyWorkerHolidaysResult> {
  await ensureWorkerHolidaysIndexes(db);
  const nowMs = params.nowMs ?? Date.now();

  const [rawWorkers, existingEntries] = await Promise.all([
    db.collection("workers").find({}).sort({ index: 1 }).toArray(),
    db.collection("workerHolidays").find({ year: params.year }).toArray(),
  ]);

  const workersWithEntries = new Set<number>();
  for (const raw of existingEntries) {
    const parsed = workerHolidayDocSchema.safeParse(raw);
    if (parsed.success) {
      workersWithEntries.add(parsed.data.workerIndex);
    }
  }

  let insertedCount = 0;
  let skippedCount = 0;

  for (const raw of rawWorkers) {
    const parsed = workerDocSchema.safeParse(raw);
    if (!parsed.success) continue;
    const worker = parsed.data;
    if (worker.deleted || worker.isWaitingList) continue;

    const legacyDays = typeof worker.totalHolidays === "number" ? worker.totalHolidays : 0;
    if (legacyDays <= 0 || workersWithEntries.has(worker.index)) {
      skippedCount += 1;
      continue;
    }

    await db.collection("workerHolidays").insertOne({
      _id: new ObjectId(),
      workerIndex: worker.index,
      year: params.year,
      days: legacyDays,
      category: "annual",
      description: "Migración inicial",
      expiresAt: null,
      created: nowMs,
      ...(params.createdBy ? { createdBy: params.createdBy } : {}),
    });
    workersWithEntries.add(worker.index);
    insertedCount += 1;
  }

  return {
    year: params.year,
    insertedCount,
    skippedCount,
  };
}

export interface InitializeYearHolidaysResult {
  fromYear: number;
  toYear: number;
  annualInsertedCount: number;
  carryoverInsertedCount: number;
  skippedWorkersCount: number;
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
  const asOfDate = `${input.fromYear}-12-31`;

  return ResultAsync.fromPromise(
    (async () => {
      await ensureWorkerHolidaysIndexes(db);
      const [rawWorkers, rawFromEntries, rawToEntries, rawClosures, rawCalendars] =
        await Promise.all([
          db.collection("workers").find({}).sort({ index: 1 }).toArray(),
          db.collection("workerHolidays").find({ year: input.fromYear }).toArray(),
          db.collection("workerHolidays").find({ year: input.toYear }).toArray(),
          input.includeCarryover ? db.collection("closures").find({}).toArray() : Promise.resolve([]),
          input.includeCarryover
            ? db.collection("calendars").find({}).sort({ from: -1 }).toArray()
            : Promise.resolve([]),
        ]);

      const fromEntries: WorkerHolidayLedgerEntry[] = [];
      for (const raw of rawFromEntries) {
        const parsed = workerHolidayDocSchema.safeParse(raw);
        if (!parsed.success) continue;
        fromEntries.push({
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

      const workersWithToEntries = new Set<number>();
      for (const raw of rawToEntries) {
        const parsed = workerHolidayDocSchema.safeParse(raw);
        if (parsed.success) {
          workersWithToEntries.add(parsed.data.workerIndex);
        }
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

      let annualInsertedCount = 0;
      let carryoverInsertedCount = 0;
      let skippedWorkersCount = 0;

      for (const raw of rawWorkers) {
        const parsed = workerDocSchema.safeParse(raw);
        if (!parsed.success) continue;
        const worker = parsed.data;
        if (worker.deleted || worker.isWaitingList) continue;

        if (workersWithToEntries.has(worker.index)) {
          skippedWorkersCount += 1;
          continue;
        }

        const workerAnnualEntries = fromEntries.filter(
          (entry) => entry.workerIndex === worker.index && entry.category === "annual",
        );

        let insertedForWorker = false;
        for (const annual of workerAnnualEntries) {
          await db.collection("workerHolidays").insertOne({
            _id: new ObjectId(),
            workerIndex: worker.index,
            year: input.toYear,
            days: annual.days,
            category: "annual",
            description: `Cuota anual ${input.toYear}`,
            expiresAt: null,
            created: nowMs,
            ...(options?.createdBy ? { createdBy: options.createdBy } : {}),
          });
          annualInsertedCount += 1;
          insertedForWorker = true;
        }

        if (input.includeCarryover) {
          const balance = computeWorkerHolidayBalance({
            entries: fromEntries,
            holidays: holidayClosures,
            bankHolidays,
            workerIndex: worker.index,
            year: input.fromYear,
            asOfDate,
            resolveWorkerCenterForDate: resolveCenter,
          });
          if (balance.availableDays > 0) {
            await db.collection("workerHolidays").insertOne({
              _id: new ObjectId(),
              workerIndex: worker.index,
              year: input.toYear,
              days: balance.availableDays,
              category: "carryover",
              description: `Remanente ${input.fromYear}`,
              expiresAt: input.carryoverExpiresAt ?? null,
              created: nowMs + 1,
              ...(options?.createdBy ? { createdBy: options.createdBy } : {}),
            });
            carryoverInsertedCount += 1;
            insertedForWorker = true;
          }
        }

        if (!insertedForWorker) {
          skippedWorkersCount += 1;
        }
      }

      return {
        fromYear: input.fromYear,
        toYear: input.toYear,
        annualInsertedCount,
        carryoverInsertedCount,
        skippedWorkersCount,
      };
    })(),
    (error) =>
      apiError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to initialize holiday year",
        service: "admin-worker-holidays",
        originalError: error,
      }),
  );
}

/** Helper to get today's Spain date string (`YYYY-MM-DD`). */
export function getTodayMadridDateStr(nowMs = Date.now()): string {
  return getAdminMadridParts(nowMs).dateStr;
}
