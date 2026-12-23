import {
  apiError,
  desktopBookingDeleteResponseSchema,
  type ApiError,
  type DesktopBookingCreateInput,
  type DesktopBookingDeleteInput,
  type DesktopBookingDeleteResponse,
  type DesktopBookingEvent,
  type DesktopBookingUpdateInput,
  type DesktopUser,
} from "@in-and-out/domain";
import { ObjectId, type Db } from "mongodb";
import { errAsync, type ResultAsync } from "neverthrow";
import type { AuthMailer } from "../../auth/mailer.js";
import { fromMongoPromise } from "../../trpc/helpers.js";
import {
  asIdString,
  buildMongoIdFilter,
  computeDurationHours,
  loadBookingNormalizationCatalog,
  normalizeBookingEvent,
  toStoredClientId,
} from "./bookingNormalization.js";
import { dispatchBookingConfirmationEmail } from "./confirmationEmail.js";
import { checkAdminSlotAvailability } from "./slotAvailability.js";

function buildBookingLogSession(desktopUser: DesktopUser) {
  return {
    cookie: {
      httpOnly: true,
      originalMaxAge: 0,
      path: "/",
      secure: false,
    },
    userId: desktopUser.id,
    adminLevel: desktopUser.adminLevel,
    isAdmin: true,
  };
}

async function appendBookingAuditLog(db: Db, entry: Record<string, unknown>): Promise<void> {
  await db
    .collection("bookings-logs")
    .insertOne(entry)
    .catch(() => {});
}

function mapConflictApiError(err: ApiError): ApiError {
  const orig = err.originalError;
  if (orig instanceof Error && orig.message.startsWith("CONFLICT:")) {
    return apiError({
      code: "CONFLICT",
      message: orig.message.slice("CONFLICT:".length),
      service: "desktop-bookings",
    });
  }
  return err;
}

function validateBookingTimeRange(start: number, end: number): ApiError | null {
  if (end > start) return null;
  return apiError({
    code: "BAD_REQUEST",
    message: "La hora de fin debe ser posterior a la de inicio",
    service: "desktop-bookings",
  });
}

function buildBookingWriteFields(input: DesktopBookingCreateInput | DesktopBookingUpdateInput) {
  return {
    workerId: input.workerId,
    summary: input.summary,
    start: input.start,
    end: input.end,
    duration: computeDurationHours(input.start, input.end),
    label: input.label,
    processId: input.processId,
    clientId: toStoredClientId(input.clientId),
    treatments: input.treatments,
    email: input.email.trim().toLowerCase(),
    blockedWith: input.blockedWith,
  };
}

async function executeCreateDesktopBooking(params: {
  db: Db;
  desktopUser: DesktopUser;
  input: DesktopBookingCreateInput;
  mailer?: AuthMailer;
  nowMs: number;
}): Promise<DesktopBookingEvent> {
  let matchedCenterIndex = -1;
  if (!params.input.skipCheckAvailability) {
    const check = await checkAdminSlotAvailability(params.db, {
      workerId: params.input.workerId,
      start: params.input.start,
      end: params.input.end,
    });
    if (!check.ok) throw new Error(`CONFLICT:${check.reason}`);
    matchedCenterIndex = check.centerIndex;
  }

  const newId = new ObjectId();
  const fields = buildBookingWriteFields(params.input);
  const insertDoc = {
    _id: newId,
    ...fields,
    reminderSent: "none",
    created: params.nowMs,
    source: "admin" as const,
  };

  await params.db.collection("bookings").insertOne(insertDoc);
  await appendBookingAuditLog(params.db, {
    timestamp: params.nowMs,
    action: "insert",
    source: "admin",
    event: { ...insertDoc, _id: newId.toHexString() },
    session: buildBookingLogSession(params.desktopUser),
  });

  const { treatments, processes, clientLookups } = await loadBookingNormalizationCatalog(
    params.db,
    [insertDoc],
  );

  if (params.input.sendConfirmationEmail && params.mailer) {
    await dispatchBookingConfirmationEmail({
      db: params.db,
      mailer: params.mailer,
      bookingId: newId.toHexString(),
      input: params.input,
      normalizedEmail: insertDoc.email,
      matchedCenterIndex,
      clientLookups,
      treatments,
    });
  }

  const normalized = normalizeBookingEvent(
    { ...insertDoc, _id: newId.toHexString() },
    clientLookups,
    treatments,
    processes,
  );
  if (!normalized) throw new Error("Failed to normalize created booking");
  return normalized;
}

/** Creates a booking (appointment, note, break, closure, holiday) from the desktop Citas UI. */
export function createDesktopBooking(
  db: Db,
  desktopUser: DesktopUser,
  input: DesktopBookingCreateInput,
  options: { mailer?: AuthMailer; nowMs?: number } = {},
): ResultAsync<DesktopBookingEvent, ApiError> {
  const timeRangeError = validateBookingTimeRange(input.start, input.end);
  if (timeRangeError) return errAsync(timeRangeError);

  return fromMongoPromise(
    executeCreateDesktopBooking({
      db,
      desktopUser,
      input,
      ...(options.mailer ? { mailer: options.mailer } : {}),
      nowMs: options.nowMs ?? Date.now(),
    }),
    "Failed to create booking",
  ).mapErr(mapConflictApiError);
}

async function executeUpdateDesktopBooking(params: {
  db: Db;
  desktopUser: DesktopUser;
  existingRow: Record<string, unknown>;
  input: DesktopBookingUpdateInput;
  nowMs: number;
}): Promise<DesktopBookingEvent> {
  const existingId = asIdString(params.existingRow._id);
  if (!params.input.skipCheckAvailability) {
    const check = await checkAdminSlotAvailability(params.db, {
      workerId: params.input.workerId,
      start: params.input.start,
      end: params.input.end,
      excludeBookingId: existingId,
    });
    if (!check.ok) throw new Error(`CONFLICT:${check.reason}`);
  }

  const updates = buildBookingWriteFields(params.input);
  await params.db
    .collection("bookings")
    .updateOne(buildMongoIdFilter(params.input.id), { $set: updates });

  const merged = { ...params.existingRow, ...updates, _id: existingId };
  // Keep the original start so the day the booking was moved away from also sees a new revision.
  const previousStart =
    typeof params.existingRow.start === "number" && params.existingRow.start !== updates.start
      ? params.existingRow.start
      : undefined;

  await appendBookingAuditLog(params.db, {
    timestamp: params.nowMs,
    action: "update",
    source: "admin",
    event: merged,
    ...(previousStart !== undefined ? { previousStart } : {}),
    session: buildBookingLogSession(params.desktopUser),
  });

  const { treatments, processes, clientLookups } = await loadBookingNormalizationCatalog(
    params.db,
    [merged],
  );
  const normalized = normalizeBookingEvent(merged, clientLookups, treatments, processes);
  if (!normalized) throw new Error("Failed to normalize updated booking");
  return normalized;
}

/** Updates an existing booking (time/worker drag-drop, edit form, or note summary). */
export function updateDesktopBooking(
  db: Db,
  desktopUser: DesktopUser,
  input: DesktopBookingUpdateInput,
  nowMs = Date.now(),
): ResultAsync<DesktopBookingEvent, ApiError> {
  const timeRangeError = validateBookingTimeRange(input.start, input.end);
  if (timeRangeError) return errAsync(timeRangeError);

  return fromMongoPromise(
    db.collection("bookings").findOne(buildMongoIdFilter(input.id)),
    "Failed to load booking",
  ).andThen((existing) => {
    if (!existing) {
      return errAsync(
        apiError({ code: "NOT_FOUND", message: "Cita no encontrada", service: "desktop-bookings" }),
      );
    }

    return fromMongoPromise(
      executeUpdateDesktopBooking({
        db,
        desktopUser,
        existingRow: existing as Record<string, unknown>,
        input,
        nowMs,
      }),
      "Failed to update booking",
    ).mapErr(mapConflictApiError);
  });
}

async function executeDeleteDesktopBooking(params: {
  db: Db;
  desktopUser: DesktopUser;
  existingRow: Record<string, unknown>;
  input: DesktopBookingDeleteInput;
  nowMs: number;
}): Promise<DesktopBookingDeleteResponse> {
  const resolvedId = asIdString(params.existingRow._id) || params.input.id.trim();
  await params.db.collection("bookings").deleteOne(buildMongoIdFilter(params.input.id));

  const trimmedMotivation = params.input.motivation.trim();
  await appendBookingAuditLog(params.db, {
    timestamp: params.nowMs,
    action: "delete",
    source: "admin-web",
    event: { ...params.existingRow, _id: resolvedId },
    ...(trimmedMotivation ? { motivation: trimmedMotivation } : {}),
    session: buildBookingLogSession(params.desktopUser),
  });

  return desktopBookingDeleteResponseSchema.parse({
    deleted: true,
    id: resolvedId,
  });
}

/** Deletes a booking and records an audit entry in `bookings-logs`. */
export function deleteDesktopBooking(
  db: Db,
  desktopUser: DesktopUser,
  input: DesktopBookingDeleteInput,
  nowMs = Date.now(),
): ResultAsync<DesktopBookingDeleteResponse, ApiError> {
  return fromMongoPromise(
    db.collection("bookings").findOne(buildMongoIdFilter(input.id)),
    "Failed to load booking",
  ).andThen((existing) => {
    if (!existing) {
      return errAsync(
        apiError({ code: "NOT_FOUND", message: "Cita no encontrada", service: "desktop-bookings" }),
      );
    }

    return fromMongoPromise(
      executeDeleteDesktopBooking({
        db,
        desktopUser,
        existingRow: existing as Record<string, unknown>,
        input,
        nowMs,
      }),
      "Failed to delete booking",
    );
  });
}
