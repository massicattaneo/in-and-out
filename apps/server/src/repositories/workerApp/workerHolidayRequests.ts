import {
  apiError,
  closureDocSchema,
  getMadridDateStartEndMs,
  workerHolidayClosureItemSchema,
  type ApiError,
  type WorkerDoc,
  type WorkerHolidayClosureItem,
  type WorkerRequestHolidayInput,
} from "@in-and-out/domain";
import { ObjectId, type Db } from "mongodb";
import { errAsync, okAsync, ResultAsync } from "neverthrow";
import { buildWorkerHolidayRequestEmailMessage, type AuthMailer } from "../../auth/mailer.js";
import { buildIdFilter } from "./scheduleDocuments.js";
import { previewWorkerHolidayRequest } from "./workerHolidayPreview.js";

const DEFAULT_HOLIDAY_ADMIN_EMAIL = "info@inandoutbelleza.com";

export interface WorkerHolidayRequestOptions {
  mailer?: AuthMailer;
  adminEmail?: string;
  nowMs?: number;
}

async function notifyManagementOfHolidayRequest(params: {
  options?: WorkerHolidayRequestOptions;
  workerName: string;
  input: WorkerRequestHolidayInput;
  workingDays: number;
}): Promise<void> {
  const { options, workerName, input, workingDays } = params;
  if (!options?.mailer) return;

  const emailPayload = buildWorkerHolidayRequestEmailMessage({
    to: options.adminEmail?.trim() || DEFAULT_HOLIDAY_ADMIN_EMAIL,
    workerName,
    fromDate: input.fromDate,
    toDate: input.toDate,
    workingDays,
  });
  try {
    await options.mailer.sendEmail(emailPayload);
  } catch {
    // Non-fatal: holiday request is already persisted.
  }
}

async function persistPendingHolidayClosure(params: {
  db: Db;
  worker: WorkerDoc;
  input: WorkerRequestHolidayInput;
  workingDays: number;
  nowMs: number;
  options?: WorkerHolidayRequestOptions;
}): Promise<{ closure: WorkerHolidayClosureItem }> {
  const { db, worker, input, workingDays, nowMs, options } = params;
  const { startMs: fromMs } = getMadridDateStartEndMs(input.fromDate);
  const { endMs: toMs } = getMadridDateStartEndMs(input.toDate);
  const workerName = worker.fullName.trim() || worker.label.trim();
  const _id = new ObjectId();

  const doc = {
    _id,
    type: "holiday" as const,
    description: `Vacaciones ${workerName}`,
    status: "pending" as const,
    workerIndex: worker.index,
    from: fromMs,
    to: toMs,
    created: nowMs,
  };

  await db.collection("closures").insertOne(doc);
  await notifyManagementOfHolidayRequest({ options, workerName, input, workingDays });

  return {
    closure: workerHolidayClosureItemSchema.parse({
      id: _id.toHexString(),
      type: "holiday",
      status: "pending",
      fromDate: input.fromDate,
      toDate: input.toDate,
      from: fromMs,
      to: toMs,
      workingDays,
      description: doc.description,
      created: nowMs,
      canCancel: true,
    }),
  };
}

/** Validates and creates a `pending` holiday request in `closures`, emailing studio management. */
export function requestWorkerHoliday(
  db: Db,
  worker: WorkerDoc,
  input: WorkerRequestHolidayInput,
  options?: WorkerHolidayRequestOptions,
): ResultAsync<{ closure: WorkerHolidayClosureItem }, ApiError> {
  const nowMs = options?.nowMs ?? Date.now();

  return ResultAsync.fromPromise(previewWorkerHolidayRequest(db, worker, input, nowMs), (error) =>
    apiError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Failed to validate holiday request",
      service: "worker-holidays",
      originalError: error,
    }),
  ).andThen((preview) => {
    if (!preview.canSubmit) {
      return errAsync(
        apiError({
          code: "BAD_REQUEST",
          message: preview.reason ?? "Solicitud de vacaciones no válida",
          service: "worker-holidays",
        }),
      );
    }

    return ResultAsync.fromPromise(
      persistPendingHolidayClosure({
        db,
        worker,
        input,
        workingDays: preview.workingDays,
        nowMs,
        options,
      }),
      (error) =>
        apiError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to create holiday request",
          service: "worker-holidays",
          originalError: error,
        }),
    );
  });
}

function validateCancellableHolidayClosure(
  raw: unknown,
  workerIndex: number,
): ResultAsync<true, ApiError> {
  if (!raw) {
    return errAsync(
      apiError({
        code: "NOT_FOUND",
        message: "Solicitud de vacaciones no encontrada",
        service: "worker-holidays",
      }),
    );
  }

  const parsed = closureDocSchema.safeParse(raw);
  if (!parsed.success || parsed.data.workerIndex !== workerIndex) {
    return errAsync(
      apiError({
        code: "NOT_FOUND",
        message: "Solicitud de vacaciones no encontrada",
        service: "worker-holidays",
      }),
    );
  }

  if (parsed.data.type !== "holiday" || parsed.data.status !== "pending") {
    return errAsync(
      apiError({
        code: "BAD_REQUEST",
        message: "Solo puedes cancelar solicitudes de vacaciones pendientes",
        service: "worker-holidays",
      }),
    );
  }

  return okAsync(true);
}

/** Deletes a `pending` holiday request owned by the authenticated worker. */
export function cancelWorkerHolidayRequest(
  db: Db,
  worker: WorkerDoc,
  id: string,
): ResultAsync<{ id: string; deleted: true }, ApiError> {
  return ResultAsync.fromPromise(
    db.collection<{ _id: string | ObjectId }>("closures").findOne(buildIdFilter(id)),
    (error) =>
      apiError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to load holiday request",
        service: "worker-holidays",
        originalError: error,
      }),
  )
    .andThen((raw) => validateCancellableHolidayClosure(raw, worker.index))
    .andThen(() =>
      ResultAsync.fromPromise(
        db.collection<{ _id: string | ObjectId }>("closures").deleteOne(buildIdFilter(id)),
        (error) =>
          apiError({
            code: "INTERNAL_SERVER_ERROR",
            message: "Failed to cancel holiday request",
            service: "worker-holidays",
            originalError: error,
          }),
      ).map(() => ({ id, deleted: true as const })),
    );
}
