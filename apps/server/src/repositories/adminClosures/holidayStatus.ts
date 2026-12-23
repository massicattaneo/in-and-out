import {
  apiError,
  closureDocSchema,
  workerDocSchema,
  type AdminClosureItem,
  type ApiError,
  type UpdateHolidayStatusInput,
} from "@in-and-out/domain";
import { type Db, type ObjectId } from "mongodb";
import { err, ok, ResultAsync, type Result } from "neverthrow";
import { buildWorkerHolidayStatusEmailMessage, type AuthMailer } from "../../auth/mailer.js";
import {
  buildClosureIdFilter,
  closureInternalError,
  toAdminClosureItem,
  type ParsedClosureDoc,
} from "./closureRecordMapper.js";

interface HolidayNotificationWorker {
  label: string;
  email: string;
}

function validateHolidayClosure(existing: unknown): Result<ParsedClosureDoc, ApiError> {
  if (!existing) {
    return err(
      apiError({
        code: "NOT_FOUND",
        message: "Solicitud de vacaciones no encontrada",
        service: "admin-closures",
      }),
    );
  }

  const parsedExisting = closureDocSchema.safeParse(existing);
  if (!parsedExisting.success) {
    return err(
      apiError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Invalid closure document",
        service: "admin-closures",
      }),
    );
  }

  if (parsedExisting.data.type !== "holiday") {
    return err(
      apiError({
        code: "BAD_REQUEST",
        message: "Solo se puede aprobar o rechazar una solicitud de vacaciones",
        service: "admin-closures",
      }),
    );
  }

  return ok(parsedExisting.data);
}

async function loadWorkersForHolidayNotification(
  db: Db,
  targetWorkerIndex: number | null | undefined,
): Promise<{
  workerLabels: Map<number, string>;
  targetWorker: HolidayNotificationWorker | null;
}> {
  const rawWorkers = await db.collection("workers").find({}).toArray();
  const workerLabels = new Map<number, string>();
  let targetWorker: HolidayNotificationWorker | null = null;

  for (const raw of rawWorkers) {
    const parsed = workerDocSchema.safeParse(raw);
    if (!parsed.success) continue;
    workerLabels.set(parsed.data.index, parsed.data.label);
    if (parsed.data.index === targetWorkerIndex) {
      targetWorker = { label: parsed.data.label, email: parsed.data.email ?? "" };
    }
  }

  return { workerLabels, targetWorker };
}

async function deliverHolidayStatusEmail(params: {
  mailer: AuthMailer | undefined;
  targetWorker: HolidayNotificationWorker | null;
  updatedItem: AdminClosureItem;
  status: UpdateHolidayStatusInput["status"];
}): Promise<boolean> {
  const recipientEmail = params.targetWorker?.email.trim() ?? "";
  if (!recipientEmail || !params.mailer) {
    return false;
  }

  try {
    await params.mailer.sendEmail(
      buildWorkerHolidayStatusEmailMessage({
        email: recipientEmail,
        workerName: params.targetWorker?.label ?? params.updatedItem.workerLabel ?? "Equipo",
        status: params.status,
        fromDate: params.updatedItem.fromDate,
        toDate: params.updatedItem.toDate,
      }),
    );
    return true;
  } catch {
    // Do not fail status update if SMTP delivery fails.
    return false;
  }
}

async function persistHolidayStatusAndNotify(params: {
  db: Db;
  input: UpdateHolidayStatusInput;
  existingClosure: ParsedClosureDoc;
  mailer: AuthMailer | undefined;
}): Promise<AdminClosureItem & { emailSent: boolean }> {
  const { db, input, existingClosure, mailer } = params;
  await db
    .collection<{ _id: string | ObjectId }>("closures")
    .updateOne(buildClosureIdFilter(input.id), { $set: { status: input.status } });

  const { workerLabels, targetWorker } = await loadWorkersForHolidayNotification(
    db,
    existingClosure.workerIndex,
  );

  const updatedItem = toAdminClosureItem(
    { ...existingClosure, status: input.status },
    new Map(),
    workerLabels,
  );

  const emailSent = await deliverHolidayStatusEmail({
    mailer,
    targetWorker,
    updatedItem,
    status: input.status,
  });

  return { ...updatedItem, emailSent };
}

export function updateHolidayStatus(
  db: Db,
  input: UpdateHolidayStatusInput,
  options?: { mailer?: AuthMailer },
): ResultAsync<AdminClosureItem & { emailSent: boolean }, ApiError> {
  return ResultAsync.fromPromise(
    db.collection<{ _id: string | ObjectId }>("closures").findOne(buildClosureIdFilter(input.id)),
    (error) => closureInternalError("Failed to load closure", error),
  )
    .andThen(validateHolidayClosure)
    .andThen((existingClosure) =>
      ResultAsync.fromPromise(
        persistHolidayStatusAndNotify({
          db,
          input,
          existingClosure,
          mailer: options?.mailer,
        }),
        (error) => closureInternalError("Failed to update holiday status", error),
      ),
    );
}
