import {
  apiError,
  calendarDocSchema,
  centerDocSchema,
  diffCalendarDays,
  getMadridDateStartEndMs,
  toMadridClosureDateSpan,
  workerDocSchema,
  type AdminCalendarDetail,
  type AdminCalendarWorkerOption,
  type AdminSettingsCenterSummary,
  type ApiError,
  type CloneAdminCalendarInput,
  type CreateAdminCalendarInput,
  type DeleteAdminCalendarInput,
  type ListAdminCalendarsOutput,
  type UpdateAdminCalendarInput,
  type UpdateAdminCalendarWorkerOrderInput,
} from "@in-and-out/domain";
import { ObjectId, type Db, type Document, type Filter } from "mongodb";
import { errAsync, ResultAsync } from "neverthrow";

function buildCalendarIdFilter(id: string): Filter<Document> {
  const candidates: Array<string | ObjectId> = [id];
  if (ObjectId.isValid(id)) {
    candidates.push(new ObjectId(id));
  }
  return (candidates.length === 1 ? { _id: id } : { _id: { $in: candidates } }) as Filter<Document>;
}

function toCalendarDetail(raw: ReturnType<typeof calendarDocSchema.parse>): AdminCalendarDetail {
  const { fromDate, toDate } = toMadridClosureDateSpan(raw.from, raw.to);
  return {
    id: raw._id,
    from: raw.from,
    to: raw.to,
    fromDate,
    toDate,
    weeks: raw.weeks,
    exceptions: raw.exceptions,
  };
}

export async function listAdminCalendars(db: Db): Promise<ListAdminCalendarsOutput> {
  const [rawCalendars, rawCenters, rawWorkers] = await Promise.all([
    db.collection("calendars").find({}).sort({ from: -1 }).toArray(),
    db.collection("centers").find({}).sort({ index: 1 }).toArray(),
    db.collection("workers").find({}).sort({ index: 1 }).toArray(),
  ]);

  const calendars: AdminCalendarDetail[] = [];
  for (const raw of rawCalendars) {
    const parsed = calendarDocSchema.safeParse(raw);
    if (!parsed.success) continue;
    calendars.push(toCalendarDetail(parsed.data));
  }
  calendars.sort((a, b) => b.from - a.from);

  const centers: AdminSettingsCenterSummary[] = [];
  for (const raw of rawCenters) {
    const parsed = centerDocSchema.safeParse(raw);
    if (!parsed.success) continue;
    if (!parsed.data.physical || parsed.data.closed) continue;
    centers.push({
      id: parsed.data.id,
      index: parsed.data.index,
      label: parsed.data.label,
      color: parsed.data.color,
      workerOrder: parsed.data.workerOrder ?? [],
    });
  }
  centers.sort((a, b) => a.index - b.index);

  const workers: AdminCalendarWorkerOption[] = [];
  for (const raw of rawWorkers) {
    const parsed = workerDocSchema.safeParse(raw);
    if (!parsed.success) continue;
    workers.push({
      id: parsed.data.id,
      index: parsed.data.index,
      label: parsed.data.label,
      fullName: parsed.data.fullName,
      deleted: Boolean(parsed.data.deleted),
    });
  }
  workers.sort((a, b) => a.index - b.index);

  return { calendars, centers, workers };
}

export function createAdminCalendar(
  db: Db,
  input: CreateAdminCalendarInput,
): ResultAsync<AdminCalendarDetail, ApiError> {
  if (input.fromDate > input.toDate) {
    return errAsync(
      apiError({
        code: "BAD_REQUEST",
        message: "La fecha de inicio no puede ser posterior a la fecha de fin.",
        service: "admin-calendars",
      }),
    );
  }

  const from = getMadridDateStartEndMs(input.fromDate).startMs;
  const to = getMadridDateStartEndMs(input.toDate).endMs;
  const _id = new ObjectId();
  const doc = {
    _id,
    from,
    to,
    weeks: [],
    exceptions: [],
  };

  return ResultAsync.fromPromise(db.collection("calendars").insertOne(doc), (error) =>
    apiError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Failed to create calendar",
      service: "admin-calendars",
      originalError: error,
    }),
  ).map(() => toCalendarDetail(calendarDocSchema.parse({ ...doc, _id: _id.toHexString() })));
}

export function updateAdminCalendar(
  db: Db,
  input: UpdateAdminCalendarInput,
): ResultAsync<AdminCalendarDetail, ApiError> {
  return ResultAsync.fromPromise(
    db.collection("calendars").findOne(buildCalendarIdFilter(input.id)),
    (error) =>
      apiError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to load calendar",
        service: "admin-calendars",
        originalError: error,
      }),
  ).andThen((existingRaw) => {
    const existingParsed = existingRaw ? calendarDocSchema.safeParse(existingRaw) : null;
    if (!existingRaw || !existingParsed?.success) {
      return errAsync(
        apiError({
          code: "NOT_FOUND",
          message: `Calendario no encontrado (${input.id})`,
          service: "admin-calendars",
        }),
      );
    }

    const currentSpan = toMadridClosureDateSpan(existingParsed.data.from, existingParsed.data.to);
    const nextFromDate = input.fromDate ?? currentSpan.fromDate;
    const nextToDate = input.toDate ?? currentSpan.toDate;

    if (nextFromDate > nextToDate) {
      return errAsync(
        apiError({
          code: "BAD_REQUEST",
          message: "La fecha de inicio no puede ser posterior a la fecha de fin.",
          service: "admin-calendars",
        }),
      );
    }

    const from = input.fromDate
      ? getMadridDateStartEndMs(input.fromDate).startMs
      : existingParsed.data.from;
    const to = input.toDate ? getMadridDateStartEndMs(input.toDate).endMs : existingParsed.data.to;

    const updateDoc = {
      from,
      to,
      weeks: input.weeks ?? existingParsed.data.weeks,
      exceptions: input.exceptions ?? existingParsed.data.exceptions,
    };

    return ResultAsync.fromPromise(
      db.collection("calendars").updateOne({ _id: existingRaw._id }, { $set: updateDoc }),
      (error) =>
        apiError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to update calendar",
          service: "admin-calendars",
          originalError: error,
        }),
    ).map(() => toCalendarDetail({ ...existingParsed.data, ...updateDoc }));
  });
}

type ParsedCalendarDoc = ReturnType<typeof calendarDocSchema.parse>;

function rotateCalendarWeeks(
  weeks: ParsedCalendarDoc["weeks"],
  sourceFromDate: string,
  changeDate: string,
): ParsedCalendarDoc["weeks"] {
  if (weeks.length <= 1) return weeks;
  const daysElapsed = Math.max(0, diffCalendarDays(sourceFromDate, changeDate));
  const weeksElapsed = Math.floor(daysElapsed / 7);
  const offset = weeksElapsed % weeks.length;
  return offset > 0 ? [...weeks.slice(offset), ...weeks.slice(0, offset)] : weeks;
}

function persistClonedCalendar(params: {
  db: Db;
  sourceRawId: ObjectId;
  source: ParsedCalendarDoc;
  sourceFromDate: string;
  changeDate: string;
}): ResultAsync<{ closed: AdminCalendarDetail; created: AdminCalendarDetail }, ApiError> {
  const { db, sourceRawId, source, sourceFromDate, changeDate } = params;
  const newFrom = getMadridDateStartEndMs(changeDate).startMs;
  const closedTo = newFrom - 1;
  const rotatedWeeks = rotateCalendarWeeks(source.weeks, sourceFromDate, changeDate);
  const closedExceptions = source.exceptions.filter((e) => e.timestamp <= closedTo);
  const nextExceptions = source.exceptions.filter((e) => e.timestamp >= newFrom);
  const newId = new ObjectId();
  const newDoc = {
    _id: newId,
    from: newFrom,
    to: source.to,
    weeks: rotatedWeeks,
    exceptions: nextExceptions,
  };

  return ResultAsync.fromPromise(
    Promise.all([
      db
        .collection("calendars")
        .updateOne({ _id: sourceRawId }, { $set: { to: closedTo, exceptions: closedExceptions } }),
      db.collection("calendars").insertOne(newDoc),
    ]),
    (error) =>
      apiError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to clone calendar",
        service: "admin-calendars",
        originalError: error,
      }),
  ).map(() => ({
    closed: toCalendarDetail({ ...source, to: closedTo, exceptions: closedExceptions }),
    created: toCalendarDetail(calendarDocSchema.parse({ ...newDoc, _id: newId.toHexString() })),
  }));
}

/**
 * Clones an existing calendar starting on `changeDate`:
 * - Closes the source calendar at the end of the day before `changeDate` (keeping exceptions `<= prevTo`).
 * - Creates a new calendar from `changeDate` through the original `to`, rotating `weeks` to preserve
 *   the weekly cadence (matching legacy `SettingsCloneModal`) and moving exceptions `>= newFrom`.
 */
export function cloneAdminCalendar(
  db: Db,
  input: CloneAdminCalendarInput,
): ResultAsync<{ closed: AdminCalendarDetail; created: AdminCalendarDetail }, ApiError> {
  return ResultAsync.fromPromise(
    db.collection("calendars").findOne(buildCalendarIdFilter(input.id)),
    (error) =>
      apiError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to load source calendar",
        service: "admin-calendars",
        originalError: error,
      }),
  ).andThen((existingRaw) => {
    const existingParsed = existingRaw ? calendarDocSchema.safeParse(existingRaw) : null;
    if (!existingRaw || !existingParsed?.success) {
      return errAsync(
        apiError({
          code: "NOT_FOUND",
          message: `Calendario no encontrado (${input.id})`,
          service: "admin-calendars",
        }),
      );
    }

    const source = existingParsed.data;
    const sourceSpan = toMadridClosureDateSpan(source.from, source.to);
    if (input.changeDate <= sourceSpan.fromDate || input.changeDate > sourceSpan.toDate) {
      return errAsync(
        apiError({
          code: "BAD_REQUEST",
          message: `La fecha de cambio debe estar entre ${sourceSpan.fromDate} y ${sourceSpan.toDate}.`,
          service: "admin-calendars",
        }),
      );
    }

    return persistClonedCalendar({
      db,
      sourceRawId: existingRaw._id,
      source,
      sourceFromDate: sourceSpan.fromDate,
      changeDate: input.changeDate,
    });
  });
}

export function deleteAdminCalendar(
  db: Db,
  input: DeleteAdminCalendarInput,
): ResultAsync<{ deleted: true; id: string }, ApiError> {
  return ResultAsync.fromPromise(
    db.collection("calendars").findOne(buildCalendarIdFilter(input.id)),
    (error) =>
      apiError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to load calendar",
        service: "admin-calendars",
        originalError: error,
      }),
  ).andThen((existingRaw) => {
    if (!existingRaw) {
      return errAsync(
        apiError({
          code: "NOT_FOUND",
          message: `Calendario no encontrado (${input.id})`,
          service: "admin-calendars",
        }),
      );
    }

    return ResultAsync.fromPromise(
      db.collection("calendars").deleteOne({ _id: existingRaw._id }),
      (error) =>
        apiError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to delete calendar",
          service: "admin-calendars",
          originalError: error,
        }),
    ).map(() => ({ deleted: true as const, id: input.id }));
  });
}

export function updateAdminCalendarWorkerOrder(
  db: Db,
  input: UpdateAdminCalendarWorkerOrderInput,
): ResultAsync<
  { centerId: UpdateAdminCalendarWorkerOrderInput["centerId"]; workerOrder: string[] },
  ApiError
> {
  const seen = new Set<string>();
  const workerOrder: string[] = [];
  for (const rawId of input.workerOrder) {
    const id = rawId.trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    workerOrder.push(id);
  }

  return ResultAsync.fromPromise(
    db.collection("centers").updateOne({ id: input.centerId }, { $set: { workerOrder } }),
    (error) =>
      apiError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to update center worker order",
        service: "admin-calendars",
        originalError: error,
      }),
  ).andThen((result) => {
    if (result.matchedCount === 0) {
      return errAsync(
        apiError({
          code: "NOT_FOUND",
          message: `Centro no encontrado (${input.centerId})`,
          service: "admin-calendars",
        }),
      );
    }
    return ResultAsync.fromSafePromise(Promise.resolve({ centerId: input.centerId, workerOrder }));
  });
}
