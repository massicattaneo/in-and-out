import {
  apiError,
  calendarDocSchema,
  getAdminMadridParts,
  getMadridDateStartEndMs,
  treatmentDocSchema,
  workerDocSchema,
  type AdminWorkerDetail,
  type AdminWorkerTreatmentOption,
  type ApiError,
  type CalendarDoc,
  type CreateAdminWorkerInput,
  type ListAdminWorkersInput,
  type ListAdminWorkersOutput,
  type UpdateAdminWorkerInput,
} from "@in-and-out/domain";
import { ObjectId, type Db } from "mongodb";
import { errAsync, ResultAsync } from "neverthrow";
import { revokeDesktopSessionsBulk } from "./desktopAuth.js";
export { sendWorkerAppGuideEmails } from "./adminWorkersGuide.js";

function toAdminWorkerDetail(
  raw: ReturnType<typeof workerDocSchema.parse>,
  hasCalendarShifts?: boolean,
): AdminWorkerDetail {
  return {
    id: raw.id,
    index: raw.index,
    label: raw.label,
    fullName: raw.fullName,
    email: raw.email ?? "",
    photo: raw.photo,
    breakTimeDuration: raw.breakTimeDuration,
    autoAcceptHours: Boolean(raw.autoAcceptHours),
    accessBlocked: Boolean(raw.accessBlocked),
    isWaitingList: Boolean(raw.isWaitingList),
    deleted: Boolean(raw.deleted),
    ...(hasCalendarShifts !== undefined ? { hasCalendarShifts } : {}),
    treatments: raw.treatments.map((t) => ({ id: t.id, duration: t.duration })),
  };
}

function collectScheduledWorkersInCalendar(
  calendar: CalendarDoc,
  closedCenterIndexes: ReadonlySet<number>,
  target: Set<number>,
): void {
  for (const slot of calendar.weeks.flatMap((week) => week.days.flat())) {
    if (slot.to > slot.from && !closedCenterIndexes.has(slot.centerIndex)) {
      target.add(slot.workerIndex);
    }
  }
}

function selectCurrentAndFutureCalendars(
  calendars: readonly CalendarDoc[],
  todayMidMs: number,
): CalendarDoc[] {
  const coveringToday = calendars
    .filter((cal) => cal.from <= todayMidMs && cal.to >= todayMidMs)
    .sort((a, b) => b.from - a.from);
  const futureCalendars = calendars.filter((cal) => cal.from > todayMidMs);
  const activeToday = coveringToday[0];

  if (activeToday) return [activeToday, ...futureCalendars];
  if (futureCalendars.length > 0) return futureCalendars;
  return [[...calendars].sort((a, b) => b.from - a.from)[0]!];
}

function resolveWorkerIndexesWithCalendarShifts(
  rawCalendars: readonly unknown[],
  closedCenterIndexes: ReadonlySet<number>,
  nowMs = Date.now(),
): Set<number> | null {
  const calendars: CalendarDoc[] = [];
  for (const raw of rawCalendars) {
    const parsed = calendarDocSchema.safeParse(raw);
    if (parsed.success) calendars.push(parsed.data);
  }
  if (calendars.length === 0) return null;

  const todayStr = getAdminMadridParts(nowMs).dateStr;
  const { startMs: todayStartMs, endMs: todayEndMs } = getMadridDateStartEndMs(todayStr);
  const todayMidMs = Math.round((todayStartMs + todayEndMs) / 2);
  const relevant = selectCurrentAndFutureCalendars(calendars, todayMidMs);

  const scheduledWorkers = new Set<number>();
  for (const cal of relevant) {
    collectScheduledWorkersInCalendar(cal, closedCenterIndexes, scheduledWorkers);
  }
  return scheduledWorkers;
}

export async function listAdminWorkers(
  db: Db,
  input?: ListAdminWorkersInput,
): Promise<ListAdminWorkersOutput> {
  const includeDeleted = Boolean(input?.includeDeleted);
  const [rawWorkers, rawTreatments, rawCalendars, rawClosedCenters] = await Promise.all([
    db.collection("workers").find({}).sort({ index: 1 }).toArray(),
    db
      .collection("treatments")
      .find({ deleted: { $ne: true } })
      .sort({ title: 1 })
      .toArray(),
    db.collection("calendars").find({}).sort({ from: -1 }).toArray(),
    db.collection("centers").find({ closed: true }).toArray(),
  ]);

  const closedCenterIndexes = new Set<number>();
  for (const center of rawClosedCenters) {
    const idx = (center as { index?: unknown }).index;
    if (typeof idx === "number" && Number.isFinite(idx)) closedCenterIndexes.add(idx);
  }

  const scheduledWorkers = resolveWorkerIndexesWithCalendarShifts(
    rawCalendars,
    closedCenterIndexes,
  );
  const workers: AdminWorkerDetail[] = [];
  for (const raw of rawWorkers) {
    const parsed = workerDocSchema.safeParse(raw);
    if (!parsed.success) continue;
    if (!includeDeleted && parsed.data.deleted) continue;
    const hasCalendarShifts = scheduledWorkers
      ? scheduledWorkers.has(parsed.data.index)
      : undefined;
    workers.push(toAdminWorkerDetail(parsed.data, hasCalendarShifts));
  }

  workers.sort((a, b) => a.index - b.index);

  const treatments: AdminWorkerTreatmentOption[] = [];
  for (const raw of rawTreatments) {
    const parsed = treatmentDocSchema.safeParse(raw);
    if (!parsed.success) continue;
    treatments.push({
      id: parsed.data.id,
      title: parsed.data.title,
      averageDuration: parsed.data.averageDuration,
      active: parsed.data.active,
    });
  }

  treatments.sort((a, b) => a.title.localeCompare(b.title, "es"));

  return { workers, treatments };
}

export function createAdminWorker(
  db: Db,
  input: CreateAdminWorkerInput,
): ResultAsync<AdminWorkerDetail, ApiError> {
  return ResultAsync.fromPromise(db.collection("workers").find({}).toArray(), (error) =>
    apiError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Failed to load workers",
      service: "admin-workers",
      originalError: error,
    }),
  ).andThen((rawWorkers) => {
    let maxIndex = 0;
    for (const raw of rawWorkers) {
      const idx = Number((raw as { index?: unknown }).index ?? 0);
      if (Number.isFinite(idx) && idx > maxIndex) {
        maxIndex = idx;
      }
    }

    const nextIndex = maxIndex + 1;
    const nextId = String(nextIndex);
    const _id = new ObjectId();

    const doc = {
      _id,
      id: nextId,
      index: nextIndex,
      fullName: input.fullName.trim(),
      label: input.label.trim(),
      email: input.email.trim(),
      photo: input.photo.trim(),
      breakTimeDuration: input.breakTimeDuration,
      autoAcceptHours: input.autoAcceptHours,
      accessBlocked: input.accessBlocked,
      isWaitingList: input.isWaitingList,
      deleted: false,
      treatments: input.treatments.map((t) => ({ id: t.id, duration: t.duration })),
    };

    return ResultAsync.fromPromise(db.collection("workers").insertOne(doc), (error) =>
      apiError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to create worker",
        service: "admin-workers",
        originalError: error,
      }),
    ).map(() => toAdminWorkerDetail(workerDocSchema.parse({ ...doc, _id: _id.toHexString() })));
  });
}

function buildWorkerMutableFields(input: UpdateAdminWorkerInput) {
  return {
    fullName: input.fullName.trim(),
    label: input.label.trim(),
    email: input.email.trim(),
    photo: input.photo.trim(),
    breakTimeDuration: input.breakTimeDuration,
    autoAcceptHours: input.autoAcceptHours,
    accessBlocked: input.accessBlocked,
    isWaitingList: input.isWaitingList,
    treatments: input.treatments.map((t) => ({ id: t.id, duration: t.duration })),
  };
}

function persistAdminWorkerUpdate(
  db: Db,
  existing: ReturnType<typeof workerDocSchema.parse>,
  input: UpdateAdminWorkerInput,
): ResultAsync<AdminWorkerDetail, ApiError> {
  const updatedFields = buildWorkerMutableFields(input);

  return ResultAsync.fromPromise(
    (async () => {
      await db.collection("workers").updateOne({ id: input.id }, { $set: updatedFields });
      if (input.accessBlocked) {
        // Propagate revocation failure so a blocked worker is never silently left with active sessions.
        await revokeDesktopSessionsBulk(db, { userId: existing._id });
      }
    })(),
    (error) =>
      apiError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to update worker",
        service: "admin-workers",
        originalError: error,
      }),
  ).map(() =>
    toAdminWorkerDetail({
      ...existing,
      ...updatedFields,
    }),
  );
}

export function updateAdminWorker(
  db: Db,
  input: UpdateAdminWorkerInput,
): ResultAsync<AdminWorkerDetail, ApiError> {
  return ResultAsync.fromPromise(db.collection("workers").findOne({ id: input.id }), (error) =>
    apiError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Failed to find worker",
      service: "admin-workers",
      originalError: error,
    }),
  ).andThen((existing) => {
    if (!existing) {
      return errAsync(
        apiError({
          code: "NOT_FOUND",
          message: "Empleado no encontrado",
          service: "admin-workers",
        }),
      );
    }

    const parsedExisting = workerDocSchema.safeParse(existing);
    if (!parsedExisting.success) {
      return errAsync(
        apiError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Invalid worker document",
          service: "admin-workers",
        }),
      );
    }

    return persistAdminWorkerUpdate(db, parsedExisting.data, input);
  });
}

async function cleanupWorkerOnDelete(
  db: Db,
  workerIndex: number,
  nowMs: number,
): Promise<{ confirmedPendingWorktimes: number; closedOpenBajas: number }> {
  const todayStr = getAdminMadridParts(nowMs).dateStr;
  const { endMs: todayEndMs } = getMadridDateStartEndMs(todayStr);

  const [wtRes, closedBajasRes, removedFutureBajasRes] = await Promise.all([
    db
      .collection("worktime")
      .updateMany({ workerIndex, status: "pending" }, { $set: { status: "worked" } }),
    db
      .collection("closures")
      .updateMany(
        { workerIndex, type: "exception", from: { $lte: todayEndMs }, to: { $gt: todayEndMs } },
        { $set: { to: todayEndMs } },
      ),
    db
      .collection("closures")
      .deleteMany({ workerIndex, type: "exception", from: { $gt: todayEndMs } }),
  ]);

  return {
    confirmedPendingWorktimes: wtRes.modifiedCount,
    closedOpenBajas: closedBajasRes.modifiedCount + removedFutureBajasRes.deletedCount,
  };
}

export function softDeleteAdminWorker(
  db: Db,
  workerId: string,
  nowMs = Date.now(),
): ResultAsync<
  { id: string; deleted: true; confirmedPendingWorktimes: number; closedOpenBajas: number },
  ApiError
> {
  return ResultAsync.fromPromise(db.collection("workers").findOne({ id: workerId }), (error) =>
    apiError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Failed to find worker",
      service: "admin-workers",
      originalError: error,
    }),
  ).andThen((existing) => {
    if (!existing) {
      return errAsync(
        apiError({
          code: "NOT_FOUND",
          message: "Empleado no encontrado",
          service: "admin-workers",
        }),
      );
    }

    const rawIndex = (existing as { index?: unknown }).index;
    const workerIndex =
      typeof rawIndex === "number" && Number.isFinite(rawIndex) ? rawIndex : null;

    return ResultAsync.fromPromise(
      (async () => {
        await db
          .collection("workers")
          .updateOne({ id: workerId }, { $set: { deleted: true, accessBlocked: true } });
        await revokeDesktopSessionsBulk(db, { userId: String(existing._id) });
        const cleanup =
          workerIndex !== null
            ? await cleanupWorkerOnDelete(db, workerIndex, nowMs)
            : { confirmedPendingWorktimes: 0, closedOpenBajas: 0 };
        return { id: workerId, deleted: true as const, ...cleanup };
      })(),
      (error) =>
        apiError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to delete worker",
          service: "admin-workers",
          originalError: error,
        }),
    );
  });
}
