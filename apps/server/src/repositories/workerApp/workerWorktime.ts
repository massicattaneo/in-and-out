import {
  apiError,
  getAdminMadridParts,
  roundCurrency,
  workerWorktimeItemSchema,
  worktimeDocSchema,
  type ApiError,
  type CenterDoc,
  type WorkerDoc,
  type WorkerWorktimeItem,
  type WorkerWorktimeListInput,
  type WorktimeDoc,
} from "@in-and-out/domain";
import type { Db, ObjectId } from "mongodb";
import { err, errAsync, ok, ResultAsync, type Result } from "neverthrow";
import { syncCompletedWorkerHours } from "../../jobs/workerHours.js";
import { buildIdFilter, formatMadridTime, parseCentersByIndex } from "./scheduleDocuments.js";

function mapWorktimeToItem(
  wt: WorktimeDoc,
  centersByIndex: Map<number, CenterDoc>,
): WorkerWorktimeItem {
  const center = centersByIndex.get(wt.centerIndex);
  const date = getAdminMadridParts(wt.from).dateStr;
  const durationHours = wt.to > wt.from ? roundCurrency((wt.to - wt.from) / 3_600_000) : 0;

  return workerWorktimeItemSchema.parse({
    id: wt._id,
    date,
    from: wt.from,
    to: wt.to,
    fromLabel: formatMadridTime(wt.from),
    toLabel: formatMadridTime(wt.to),
    durationHours,
    status: wt.status,
    centerIndex: wt.centerIndex,
    centerLabel: center?.label ?? `Centro #${wt.centerIndex}`,
    centerColor: center?.color ?? "#56ab29",
  });
}

function matchesWorktimeListMode(
  status: WorktimeDoc["status"],
  mode: "pending" | "recent",
): boolean {
  return mode === "pending" ? status === "pending" : status !== "pending";
}

function parseWorktimesForMode(
  rawWorktimes: readonly unknown[],
  mode: "pending" | "recent",
): WorktimeDoc[] {
  const parsed: WorktimeDoc[] = [];
  for (const raw of rawWorktimes) {
    const result = worktimeDocSchema.safeParse(raw);
    if (result.success && matchesWorktimeListMode(result.data.status, mode)) {
      parsed.push(result.data);
    }
  }
  return parsed.sort((a, b) => b.from - a.from);
}

/** Lists pending or recent confirmed worktime records strictly for the authenticated worker. */
export async function listWorkerWorktime(
  db: Db,
  worker: WorkerDoc,
  input?: WorkerWorktimeListInput,
  nowMs = Date.now(),
): Promise<{ items: WorkerWorktimeItem[] }> {
  await syncCompletedWorkerHours({ db, workerIndex: worker.index, nowMs }).catch((err: unknown) => {
    console.warn("[worker-app] Failed to sync completed worker hours on worktime list load", err);
  });
  const mode = input?.status ?? "pending";
  const limit = input?.limit ?? (mode === "recent" ? 30 : 100);

  const filter: Record<string, unknown> =
    mode === "pending"
      ? { workerIndex: worker.index, status: "pending" }
      : { workerIndex: worker.index, status: { $in: ["worked", "not-worked"] } };

  const [rawWorktimes, rawCenters] = await Promise.all([
    db.collection("worktime").find(filter).sort({ from: -1 }).toArray(),
    db.collection("centers").find({}).sort({ index: 1 }).toArray(),
  ]);

  const centersByIndex = parseCentersByIndex(rawCenters);
  const matchingWorktimes = parseWorktimesForMode(rawWorktimes, mode);
  const items = matchingWorktimes
    .slice(0, limit)
    .map((wt) => mapWorktimeToItem(wt, centersByIndex));

  return { items };
}

function validateConfirmableWorktime(
  rawWorktime: unknown,
  workerIndex: number,
): Result<WorktimeDoc, ApiError> {
  if (!rawWorktime) {
    return err(
      apiError({
        code: "NOT_FOUND",
        message: "Registro horario no encontrado",
        service: "worker-worktime",
      }),
    );
  }

  const parsed = worktimeDocSchema.safeParse(rawWorktime);
  if (!parsed.success || parsed.data.workerIndex !== workerIndex) {
    return err(
      apiError({
        code: "NOT_FOUND",
        message: "Registro horario no encontrado",
        service: "worker-worktime",
      }),
    );
  }

  if (parsed.data.status !== "pending") {
    return err(
      apiError({
        code: "BAD_REQUEST",
        message: "Este turno ya ha sido confirmado",
        service: "worker-worktime",
      }),
    );
  }

  return ok(parsed.data);
}

/** Confirms a pending worktime entry (`worked` or `not-worked`) belonging strictly to the authenticated worker. */
export function confirmWorkerWorktime(
  db: Db,
  worker: WorkerDoc,
  input: { id: string; status: "worked" | "not-worked" },
): ResultAsync<{ item: WorkerWorktimeItem }, ApiError> {
  return ResultAsync.fromPromise(
    Promise.all([
      db.collection<{ _id: string | ObjectId }>("worktime").findOne(buildIdFilter(input.id)),
      db.collection("centers").find({}).sort({ index: 1 }).toArray(),
    ]),
    (error) =>
      apiError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to load worktime entry",
        service: "worker-worktime",
        originalError: error,
      }),
  ).andThen(([rawWorktime, rawCenters]) => {
    const validated = validateConfirmableWorktime(rawWorktime, worker.index);
    if (validated.isErr()) {
      return errAsync(validated.error);
    }

    const worktime = validated.value;
    const centersByIndex = parseCentersByIndex(rawCenters);
    return ResultAsync.fromPromise(
      db
        .collection<{ _id: string | ObjectId }>("worktime")
        .updateOne(buildIdFilter(input.id), { $set: { status: input.status } }),
      (error) =>
        apiError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to confirm worktime entry",
          service: "worker-worktime",
          originalError: error,
        }),
    ).map(() => ({
      item: mapWorktimeToItem({ ...worktime, status: input.status }, centersByIndex),
    }));
  });
}
