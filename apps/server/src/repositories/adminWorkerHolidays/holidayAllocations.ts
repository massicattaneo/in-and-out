import {
  apiError,
  workerDocSchema,
  workerHolidayDocSchema,
  type AdminWorkerHolidayItem,
  type ApiError,
  type CreateWorkerHolidayInput,
  type ListWorkerHolidaysInput,
  type UpdateWorkerHolidayInput,
  type WorkerHolidayDoc,
} from "@in-and-out/domain";
import { ObjectId, type Db } from "mongodb";
import { errAsync, okAsync, ResultAsync } from "neverthrow";
import {
  buildHolidayIdFilter,
  ensureWorkerHolidaysIndexes,
  toWorkerHolidayItem,
} from "./holidayPersistence.js";

const SERVICE_NAME = "admin-worker-holidays";

function loadWorkerDocuments(db: Db): ResultAsync<unknown[], ApiError> {
  return ResultAsync.fromPromise(
    (async () => {
      await ensureWorkerHolidaysIndexes(db);
      return db.collection("workers").find({}).toArray();
    })(),
    (error) =>
      apiError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to load workers",
        service: SERVICE_NAME,
        originalError: error,
      }),
  );
}

function collectValidWorkerIndexes(rawWorkers: readonly unknown[]): Set<number> {
  const validWorkerIndexes = new Set<number>();
  for (const raw of rawWorkers) {
    const parsed = workerDocSchema.safeParse(raw);
    if (parsed.success) {
      validWorkerIndexes.add(parsed.data.index);
    }
  }
  return validWorkerIndexes;
}

function findMissingWorkerIndex(
  workerIndexes: readonly number[],
  validWorkerIndexes: ReadonlySet<number>,
): number | undefined {
  for (const workerIndex of workerIndexes) {
    if (!validWorkerIndexes.has(workerIndex)) {
      return workerIndex;
    }
  }
  return undefined;
}

function insertHolidayAllocations(params: {
  db: Db;
  workerIndexes: readonly number[];
  input: CreateWorkerHolidayInput;
  nowMs: number;
  createdBy?: string;
}): ResultAsync<AdminWorkerHolidayItem[], ApiError> {
  return ResultAsync.fromPromise(
    (async () => {
      const createdItems: AdminWorkerHolidayItem[] = [];
      for (const workerIndex of params.workerIndexes) {
        const _id = new ObjectId();
        const doc: Record<string, unknown> = {
          _id,
          workerIndex,
          year: params.input.year,
          days: params.input.days,
          category: params.input.category,
          description: params.input.description.trim(),
          expiresAt: params.input.expiresAt ?? null,
          created: params.nowMs,
          ...(params.createdBy ? { createdBy: params.createdBy } : {}),
        };

        await params.db.collection("workerHolidays").insertOne(doc);
        createdItems.push(
          toWorkerHolidayItem(workerHolidayDocSchema.parse({ ...doc, _id: _id.toHexString() })),
        );
      }
      return createdItems;
    })(),
    (error) =>
      apiError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to create holiday allocation",
        service: SERVICE_NAME,
        originalError: error,
      }),
  );
}

function findWorkerHolidayDocument(db: Db, id: string): ResultAsync<unknown, ApiError> {
  return ResultAsync.fromPromise(
    db.collection<{ _id: string | ObjectId }>("workerHolidays").findOne(buildHolidayIdFilter(id)),
    (error) =>
      apiError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to load holiday allocation",
        service: SERVICE_NAME,
        originalError: error,
      }),
  );
}

function validateExistingHolidayDocument(
  existing: unknown,
): ResultAsync<WorkerHolidayDoc, ApiError> {
  if (!existing) {
    return errAsync(
      apiError({
        code: "NOT_FOUND",
        message: "Movimiento de vacaciones no encontrado",
        service: SERVICE_NAME,
      }),
    );
  }

  const parsedExisting = workerHolidayDocSchema.safeParse(existing);
  if (!parsedExisting.success) {
    return errAsync(
      apiError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Invalid holiday allocation document",
        service: SERVICE_NAME,
      }),
    );
  }

  return okAsync(parsedExisting.data);
}

function persistHolidayUpdate(params: {
  db: Db;
  existing: WorkerHolidayDoc;
  input: UpdateWorkerHolidayInput;
  nowMs: number;
}): ResultAsync<AdminWorkerHolidayItem, ApiError> {
  const $set = {
    days: params.input.days,
    category: params.input.category,
    description: params.input.description.trim(),
    expiresAt: params.input.expiresAt ?? null,
    updatedAt: params.nowMs,
  };

  return ResultAsync.fromPromise(
    params.db
      .collection<{ _id: string | ObjectId }>("workerHolidays")
      .updateOne(buildHolidayIdFilter(params.input.id), { $set }),
    (error) =>
      apiError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to update holiday allocation",
        service: SERVICE_NAME,
        originalError: error,
      }),
  ).map(() =>
    toWorkerHolidayItem(
      workerHolidayDocSchema.parse({
        ...params.existing,
        ...$set,
      }),
    ),
  );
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

  return loadWorkerDocuments(db).andThen((rawWorkers) => {
    const validWorkerIndexes = collectValidWorkerIndexes(rawWorkers);
    const missingWorkerIndex = findMissingWorkerIndex(uniqueWorkerIndexes, validWorkerIndexes);

    if (missingWorkerIndex !== undefined) {
      return errAsync(
        apiError({
          code: "BAD_REQUEST",
          message: `Empleado no encontrado (#${missingWorkerIndex})`,
          service: SERVICE_NAME,
        }),
      );
    }

    return insertHolidayAllocations({
      db,
      workerIndexes: uniqueWorkerIndexes,
      input,
      nowMs,
      createdBy: options?.createdBy,
    });
  });
}

export function updateWorkerHoliday(
  db: Db,
  input: UpdateWorkerHolidayInput,
  nowMs = Date.now(),
): ResultAsync<AdminWorkerHolidayItem, ApiError> {
  return findWorkerHolidayDocument(db, input.id)
    .andThen(validateExistingHolidayDocument)
    .andThen((existing) => persistHolidayUpdate({ db, existing, input, nowMs }));
}

export function deleteWorkerHoliday(
  db: Db,
  id: string,
): ResultAsync<{ id: string; deleted: true }, ApiError> {
  return ResultAsync.fromPromise(
    db.collection<{ _id: string | ObjectId }>("workerHolidays").deleteOne(buildHolidayIdFilter(id)),
    (error) =>
      apiError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to delete holiday allocation",
        service: SERVICE_NAME,
        originalError: error,
      }),
  ).andThen((result) => {
    if (result.deletedCount === 0) {
      return errAsync(
        apiError({
          code: "NOT_FOUND",
          message: "Movimiento de vacaciones no encontrado",
          service: SERVICE_NAME,
        }),
      );
    }
    return okAsync({ id, deleted: true as const });
  });
}
