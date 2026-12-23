import {
  apiError,
  closureDocSchema,
  getMadridDateStartEndMs,
  type AdminClosureItem,
  type ApiError,
  type CreateCenterClosureInput,
  type CreateWorkerAbsenceInput,
} from "@in-and-out/domain";
import { ObjectId, type Db } from "mongodb";
import { errAsync, okAsync, ResultAsync } from "neverthrow";
import {
  buildCenterCatalog,
  buildClosureIdFilter,
  buildWorkerLabelMap,
  closureInternalError,
  toAdminClosureItem,
} from "./closureRecordMapper.js";

function findMissingCenterIndex(
  centerIndexes: number[],
  centerLabels: Map<number, string>,
): number | null {
  for (const centerIndex of centerIndexes) {
    if (!centerLabels.has(centerIndex)) {
      return centerIndex;
    }
  }
  return null;
}

async function insertCenterClosures(params: {
  db: Db;
  input: CreateCenterClosureInput;
  uniqueCenterIndexes: number[];
  centerLabels: Map<number, string>;
  nowMs: number;
}): Promise<AdminClosureItem[]> {
  const { db, input, uniqueCenterIndexes, centerLabels, nowMs } = params;
  const fromMs = getMadridDateStartEndMs(input.fromDate).startMs;
  const toMs = getMadridDateStartEndMs(input.toDate).endMs;
  const createdItems: AdminClosureItem[] = [];

  for (const centerIndex of uniqueCenterIndexes) {
    const _id = new ObjectId();
    const doc = {
      _id,
      type: input.type,
      description: input.description.trim(),
      centerIndex,
      from: fromMs,
      to: toMs,
      created: nowMs,
    };

    await db.collection("closures").insertOne(doc);
    createdItems.push(
      toAdminClosureItem(
        closureDocSchema.parse({ ...doc, _id: _id.toHexString() }),
        centerLabels,
        new Map(),
      ),
    );
  }

  return createdItems;
}

export function createCenterClosures(
  db: Db,
  input: CreateCenterClosureInput,
  nowMs = Date.now(),
): ResultAsync<AdminClosureItem[], ApiError> {
  const uniqueCenterIndexes = Array.from(new Set(input.centerIndexes));

  return ResultAsync.fromPromise(db.collection("centers").find({}).toArray(), (error) =>
    closureInternalError("Failed to load centers", error),
  ).andThen((rawCenters) => {
    const { centerLabels } = buildCenterCatalog(rawCenters);
    const missingCenterIndex = findMissingCenterIndex(uniqueCenterIndexes, centerLabels);
    if (missingCenterIndex !== null) {
      return errAsync(
        apiError({
          code: "BAD_REQUEST",
          message: `Centro no encontrado (#${missingCenterIndex})`,
          service: "admin-closures",
        }),
      );
    }

    return ResultAsync.fromPromise(
      insertCenterClosures({ db, input, uniqueCenterIndexes, centerLabels, nowMs }),
      (error) => closureInternalError("Failed to create center closures", error),
    );
  });
}

export function deleteAdminClosure(
  db: Db,
  closureId: string,
): ResultAsync<{ id: string; deleted: true }, ApiError> {
  return ResultAsync.fromPromise(
    db
      .collection<{ _id: string | ObjectId }>("closures")
      .deleteOne(buildClosureIdFilter(closureId)),
    (error) => closureInternalError("Failed to delete closure", error),
  ).andThen((result) => {
    if (result.deletedCount === 0) {
      return errAsync(
        apiError({
          code: "NOT_FOUND",
          message: "Cierre o festividad no encontrado",
          service: "admin-closures",
        }),
      );
    }
    return okAsync({ id: closureId, deleted: true as const });
  });
}

function buildWorkerAbsenceDocument(params: {
  input: CreateWorkerAbsenceInput;
  workerLabel: string;
  nowMs: number;
}) {
  const { input, workerLabel, nowMs } = params;
  const fromMs = getMadridDateStartEndMs(input.fromDate).startMs;
  const toMs = getMadridDateStartEndMs(input.toDate).endMs;
  const customDescription = input.description?.trim() ?? "";
  const description =
    input.type === "holiday"
      ? customDescription || workerLabel
      : customDescription || `Baja · ${workerLabel}`;

  return {
    _id: new ObjectId(),
    type: input.type,
    description,
    status: "accepted" as const,
    workerIndex: input.workerIndex,
    from: fromMs,
    to: toMs,
    created: nowMs,
  };
}

function insertWorkerAbsence(params: {
  db: Db;
  input: CreateWorkerAbsenceInput;
  workerLabel: string;
  workerLabels: Map<number, string>;
  nowMs: number;
}): ResultAsync<AdminClosureItem, ApiError> {
  const { db, input, workerLabel, workerLabels, nowMs } = params;
  const doc = buildWorkerAbsenceDocument({ input, workerLabel, nowMs });

  return ResultAsync.fromPromise(db.collection("closures").insertOne(doc), (error) =>
    closureInternalError("Failed to create worker absence", error),
  ).map(() =>
    toAdminClosureItem(
      closureDocSchema.parse({ ...doc, _id: doc._id.toHexString() }),
      new Map(),
      workerLabels,
    ),
  );
}

export function createWorkerAbsence(
  db: Db,
  input: CreateWorkerAbsenceInput,
  nowMs = Date.now(),
): ResultAsync<AdminClosureItem, ApiError> {
  return ResultAsync.fromPromise(db.collection("workers").find({}).toArray(), (error) =>
    closureInternalError("Failed to load workers", error),
  ).andThen((rawWorkers) => {
    const workerLabels = buildWorkerLabelMap(rawWorkers);
    const workerLabel = workerLabels.get(input.workerIndex);
    if (!workerLabel) {
      return errAsync(
        apiError({
          code: "BAD_REQUEST",
          message: `Empleado no encontrado (#${input.workerIndex})`,
          service: "admin-closures",
        }),
      );
    }

    return insertWorkerAbsence({ db, input, workerLabel, workerLabels, nowMs });
  });
}
