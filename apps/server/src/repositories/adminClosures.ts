import {
  apiError,
  centerDocSchema,
  closureDocSchema,
  diffCalendarDays,
  getAdminMadridParts,
  getMadridDateStartEndMs,
  toMadridClosureDateSpan,
  workerDocSchema,
  type AdminClosureCenterOption,
  type AdminClosureItem,
  type ApiError,
  type CreateCenterClosureInput,
  type CreateWorkerAbsenceInput,
  type ListAdminClosuresInput,
  type ListAdminClosuresOutput,
  type UpdateHolidayStatusInput,
} from "@in-and-out/domain";
import { ObjectId, type Db, type Filter } from "mongodb";
import { errAsync, okAsync, ResultAsync } from "neverthrow";
import { buildWorkerHolidayStatusEmailMessage, type AuthMailer } from "../auth/mailer.js";

const CENTER_CLOSURE_TYPES = new Set(["bankHoliday", "closure"]);
const WORKER_CLOSURE_TYPES = new Set(["holiday", "exception"]);

function buildIdFilter(id: string): Filter<{ _id: string | ObjectId }> {
  const candidates: Array<string | ObjectId> = [id];
  if (ObjectId.isValid(id)) {
    candidates.push(new ObjectId(id));
  }
  return candidates.length === 1 ? { _id: id } : { _id: { $in: candidates } };
}

function toClosureItem(
  raw: ReturnType<typeof closureDocSchema.parse>,
  centerMap: Map<number, string>,
  workerMap: Map<number, string>,
): AdminClosureItem {
  const { fromDate, toDate } = toMadridClosureDateSpan(raw.from, raw.to);
  const daysCount = Math.max(1, diffCalendarDays(fromDate, toDate) + 1);
  const centerIndex = raw.centerIndex ?? null;
  const workerIndex = raw.workerIndex ?? null;

  return {
    id: raw._id,
    type: raw.type,
    description: raw.description,
    status: raw.status ?? null,
    centerIndex,
    centerLabel:
      centerIndex !== null ? (centerMap.get(centerIndex) ?? `Centro #${centerIndex}`) : null,
    workerIndex,
    workerLabel:
      workerIndex !== null ? (workerMap.get(workerIndex) ?? `Empleado #${workerIndex}`) : null,
    from: raw.from,
    to: raw.to,
    fromDate,
    toDate,
    daysCount,
    created: raw.created,
  };
}

export async function listAdminClosures(
  db: Db,
  input: ListAdminClosuresInput,
  nowMs = Date.now(),
): Promise<ListAdminClosuresOutput> {
  const [rawCenters, rawWorkers, rawClosures] = await Promise.all([
    db.collection("centers").find({}).sort({ index: 1 }).toArray(),
    db.collection("workers").find({}).sort({ index: 1 }).toArray(),
    db.collection("closures").find({}).sort({ from: 1 }).toArray(),
  ]);

  const centers: AdminClosureCenterOption[] = [];
  const centerMap = new Map<number, string>();
  for (const raw of rawCenters) {
    const parsed = centerDocSchema.safeParse(raw);
    if (!parsed.success) continue;
    centerMap.set(parsed.data.index, parsed.data.label);
    centers.push({
      id: parsed.data.id,
      index: parsed.data.index,
      label: parsed.data.label,
      color: parsed.data.color,
      closed: parsed.data.closed,
      physical: parsed.data.physical,
    });
  }

  const workerMap = new Map<number, string>();
  for (const raw of rawWorkers) {
    const parsed = workerDocSchema.safeParse(raw);
    if (!parsed.success) continue;
    workerMap.set(parsed.data.index, parsed.data.label);
  }

  const currentYear = getAdminMadridParts(nowMs).year;
  const yearsSet = new Set<number>([currentYear, currentYear + 1, input.year]);

  const yearStart = `${input.year}-01-01`;
  const yearEnd = `${input.year}-12-31`;
  const normalizedQuery = input.query?.trim().toLowerCase() ?? "";

  const items: AdminClosureItem[] = [];

  for (const raw of rawClosures) {
    const parsed = closureDocSchema.safeParse(raw);
    if (!parsed.success) continue;
    const doc = parsed.data;

    if (input.scope === "centers" && !CENTER_CLOSURE_TYPES.has(doc.type)) continue;
    if (input.scope === "workers" && !WORKER_CLOSURE_TYPES.has(doc.type)) continue;

    const { fromDate, toDate } = toMadridClosureDateSpan(doc.from, doc.to);
    const fromYear = Number(fromDate.slice(0, 4));
    const toYear = Number(toDate.slice(0, 4));
    if (Number.isFinite(fromYear)) yearsSet.add(fromYear);
    if (Number.isFinite(toYear)) yearsSet.add(toYear);

    if (toDate < yearStart || fromDate > yearEnd) continue;
    if (input.type && doc.type !== input.type) continue;
    if (input.status && doc.status !== input.status) continue;
    if (input.centerIndex !== undefined && doc.centerIndex !== input.centerIndex) continue;
    if (input.workerIndex !== undefined && doc.workerIndex !== input.workerIndex) continue;

    const item = toClosureItem(doc, centerMap, workerMap);
    if (normalizedQuery) {
      const haystack = [
        item.description,
        item.centerLabel ?? "",
        item.workerLabel ?? "",
        item.fromDate,
        item.toDate,
      ]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(normalizedQuery)) continue;
    }

    items.push(item);
  }

  items.sort((a, b) => {
    if (a.from !== b.from) return a.from - b.from;
    const aCenter = a.centerIndex ?? Number.MAX_SAFE_INTEGER;
    const bCenter = b.centerIndex ?? Number.MAX_SAFE_INTEGER;
    if (aCenter !== bCenter) return aCenter - bCenter;
    return a.created - b.created;
  });

  const availableYears = Array.from(yearsSet).sort((a, b) => b - a);

  return {
    year: input.year,
    availableYears,
    centers,
    items,
  };
}

export function createCenterClosures(
  db: Db,
  input: CreateCenterClosureInput,
  nowMs = Date.now(),
): ResultAsync<AdminClosureItem[], ApiError> {
  const uniqueCenterIndexes = Array.from(new Set(input.centerIndexes));

  return ResultAsync.fromPromise(db.collection("centers").find({}).toArray(), (error) =>
    apiError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Failed to load centers",
      service: "admin-closures",
      originalError: error,
    }),
  ).andThen((rawCenters) => {
    const centerMap = new Map<number, string>();
    for (const raw of rawCenters) {
      const parsed = centerDocSchema.safeParse(raw);
      if (parsed.success) {
        centerMap.set(parsed.data.index, parsed.data.label);
      }
    }

    for (const centerIndex of uniqueCenterIndexes) {
      if (!centerMap.has(centerIndex)) {
        return errAsync(
          apiError({
            code: "BAD_REQUEST",
            message: `Centro no encontrado (#${centerIndex})`,
            service: "admin-closures",
          }),
        );
      }
    }

    const fromMs = getMadridDateStartEndMs(input.fromDate).startMs;
    const toMs = getMadridDateStartEndMs(input.toDate).endMs;

    return ResultAsync.fromPromise(
      (async () => {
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
            toClosureItem(
              closureDocSchema.parse({ ...doc, _id: _id.toHexString() }),
              centerMap,
              new Map(),
            ),
          );
        }
        return createdItems;
      })(),
      (error) =>
        apiError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to create center closures",
          service: "admin-closures",
          originalError: error,
        }),
    );
  });
}

export function deleteAdminClosure(
  db: Db,
  closureId: string,
): ResultAsync<{ id: string; deleted: true }, ApiError> {
  return ResultAsync.fromPromise(
    db.collection<{ _id: string | ObjectId }>("closures").deleteOne(buildIdFilter(closureId)),
    (error) =>
      apiError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to delete closure",
        service: "admin-closures",
        originalError: error,
      }),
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

export function createWorkerAbsence(
  db: Db,
  input: CreateWorkerAbsenceInput,
  nowMs = Date.now(),
): ResultAsync<AdminClosureItem, ApiError> {
  return ResultAsync.fromPromise(db.collection("workers").find({}).toArray(), (error) =>
    apiError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Failed to load workers",
      service: "admin-closures",
      originalError: error,
    }),
  ).andThen((rawWorkers) => {
    const workerMap = new Map<number, string>();
    for (const raw of rawWorkers) {
      const parsed = workerDocSchema.safeParse(raw);
      if (parsed.success) {
        workerMap.set(parsed.data.index, parsed.data.label);
      }
    }

    const workerLabel = workerMap.get(input.workerIndex);
    if (!workerLabel) {
      return errAsync(
        apiError({
          code: "BAD_REQUEST",
          message: `Empleado no encontrado (#${input.workerIndex})`,
          service: "admin-closures",
        }),
      );
    }

    const fromMs = getMadridDateStartEndMs(input.fromDate).startMs;
    const toMs = getMadridDateStartEndMs(input.toDate).endMs;
    const customDescription = input.description?.trim() ?? "";
    const description =
      input.type === "holiday"
        ? customDescription || workerLabel
        : customDescription || `Baja · ${workerLabel}`;

    const _id = new ObjectId();
    const doc = {
      _id,
      type: input.type,
      description,
      status: "accepted" as const,
      workerIndex: input.workerIndex,
      from: fromMs,
      to: toMs,
      created: nowMs,
    };

    return ResultAsync.fromPromise(db.collection("closures").insertOne(doc), (error) =>
      apiError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to create worker absence",
        service: "admin-closures",
        originalError: error,
      }),
    ).map(() =>
      toClosureItem(
        closureDocSchema.parse({ ...doc, _id: _id.toHexString() }),
        new Map(),
        workerMap,
      ),
    );
  });
}

export function updateHolidayStatus(
  db: Db,
  input: UpdateHolidayStatusInput,
  options?: { mailer?: AuthMailer },
): ResultAsync<AdminClosureItem & { emailSent: boolean }, ApiError> {
  return ResultAsync.fromPromise(
    db.collection<{ _id: string | ObjectId }>("closures").findOne(buildIdFilter(input.id)),
    (error) =>
      apiError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to load closure",
        service: "admin-closures",
        originalError: error,
      }),
  ).andThen((existing) => {
    if (!existing) {
      return errAsync(
        apiError({
          code: "NOT_FOUND",
          message: "Solicitud de vacaciones no encontrada",
          service: "admin-closures",
        }),
      );
    }

    const parsedExisting = closureDocSchema.safeParse(existing);
    if (!parsedExisting.success) {
      return errAsync(
        apiError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Invalid closure document",
          service: "admin-closures",
        }),
      );
    }

    if (parsedExisting.data.type !== "holiday") {
      return errAsync(
        apiError({
          code: "BAD_REQUEST",
          message: "Solo se puede aprobar o rechazar una solicitud de vacaciones",
          service: "admin-closures",
        }),
      );
    }

    return ResultAsync.fromPromise(
      (async () => {
        await db
          .collection<{ _id: string | ObjectId }>("closures")
          .updateOne(buildIdFilter(input.id), { $set: { status: input.status } });

        const rawWorkers = await db.collection("workers").find({}).toArray();
        const workerMap = new Map<number, string>();
        let targetWorker: { label: string; email: string } | null = null;
        for (const raw of rawWorkers) {
          const parsed = workerDocSchema.safeParse(raw);
          if (!parsed.success) continue;
          workerMap.set(parsed.data.index, parsed.data.label);
          if (parsed.data.index === parsedExisting.data.workerIndex) {
            targetWorker = { label: parsed.data.label, email: parsed.data.email ?? "" };
          }
        }

        const updatedItem = toClosureItem(
          { ...parsedExisting.data, status: input.status },
          new Map(),
          workerMap,
        );

        let emailSent = false;
        const recipientEmail = targetWorker?.email.trim() ?? "";
        if (recipientEmail && options?.mailer) {
          try {
            await options.mailer.sendEmail(
              buildWorkerHolidayStatusEmailMessage({
                email: recipientEmail,
                workerName: targetWorker?.label ?? updatedItem.workerLabel ?? "Equipo",
                status: input.status,
                fromDate: updatedItem.fromDate,
                toDate: updatedItem.toDate,
              }),
            );
            emailSent = true;
          } catch {
            // Do not fail status update if SMTP delivery fails.
          }
        }

        return { ...updatedItem, emailSent };
      })(),
      (error) =>
        apiError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to update holiday status",
          service: "admin-closures",
          originalError: error,
        }),
    );
  });
}
