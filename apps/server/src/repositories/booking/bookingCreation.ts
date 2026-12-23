import {
  apiError,
  createdBookingResponseSchema,
  type ApiError,
  type AuthSessionUser,
  type CenterDoc,
  type CreateBookingInput,
  type CreatedBookingResponse,
} from "@in-and-out/domain";
import { ObjectId, type Db } from "mongodb";
import { err, errAsync, ok, ResultAsync, type Result } from "neverthrow";
import { buildBookingConfirmationEmailMessage, type AuthMailer } from "../../auth/mailer.js";
import {
  computeBookingAvailabilityWithCandidates,
  type CandidateWorkerSlot,
  type ComputeBookingAvailabilityInput,
} from "./availabilityEngine.js";
import { recordBookingInsertAuditLog } from "./bookingAuditLog.js";
import { getMadridDateParts } from "./madridTime.js";
import { loadSchedulingSnapshot } from "./schedulingSnapshot.js";

interface ValidatedBookingSelection {
  center: CenterDoc;
  candidate: CandidateWorkerSlot;
  summary: string;
}

function buildBookingInsertDocument(params: {
  candidate: CandidateWorkerSlot;
  center: CenterDoc;
  customer: AuthSessionUser;
  input: CreateBookingInput;
  summary: string;
  nowMs: number;
}) {
  const { candidate, center, customer, input, summary, nowMs } = params;

  return {
    workerId: candidate.worker.id,
    summary,
    start: candidate.start,
    end: candidate.end,
    duration: candidate.durationMinutes / 60,
    label: center.label,
    processId: 97,
    clientId: customer.legacyUserId ?? "",
    treatments: [...input.treatmentIds],
    email: customer.email,
    blockedWith: "",
    reminderSent: "none",
    created: nowMs,
    source: "client" as const,
    worker: {
      _id: candidate.worker._id,
      id: candidate.worker.id,
      index: candidate.worker.index,
      label: candidate.worker.label,
      fullName: candidate.worker.fullName,
      photo: candidate.worker.photo,
      breakTimeDuration: candidate.worker.breakTimeDuration,
      isWaitingList: candidate.worker.isWaitingList,
      treatments: candidate.worker.treatments,
    },
  };
}

function validateBookingSelection(
  scheduling: ComputeBookingAvailabilityInput,
  input: CreateBookingInput,
): Result<ValidatedBookingSelection, ApiError> {
  if (!scheduling.bookingOnlineEnabled) {
    return err(
      apiError({
        code: "FORBIDDEN",
        message: "Online booking is currently disabled",
        service: "booking",
      }),
    );
  }

  const center = scheduling.centers.find((c) => c.id === input.centerId && !c.closed && c.physical);
  if (!center) {
    return err(
      apiError({
        code: "BAD_REQUEST",
        message: "Selected beauty center is unavailable",
        service: "booking",
      }),
    );
  }

  const computed = computeBookingAvailabilityWithCandidates(scheduling);
  if (computed.requestedTreatments.length !== input.treatmentIds.length) {
    return err(
      apiError({
        code: "BAD_REQUEST",
        message: "One or more selected treatments cannot be booked online",
        service: "booking",
      }),
    );
  }

  const candidate = computed.candidates.find(
    (c) => c.center.id === center.id && c.start === input.start,
  );
  if (!candidate) {
    return err(
      apiError({
        code: "CONFLICT",
        message: "Selected time slot is no longer available",
        service: "booking",
      }),
    );
  }

  const summary = computed.requestedTreatments.map((tr) => tr.title).join(", ");
  return ok({ center, candidate, summary });
}

async function touchLegacyCustomerBookingTimestamps(
  db: Db,
  legacyUserId: string | null | undefined,
  nowMs: number,
): Promise<void> {
  if (!legacyUserId || !ObjectId.isValid(legacyUserId)) return;
  await db
    .collection("users")
    .updateOne(
      { _id: new ObjectId(legacyUserId) },
      { $set: { lastActionOnline: nowMs, lastBookOnline: nowMs } },
    )
    .catch(() => {});
}

async function sendBookingConfirmationEmail(params: {
  mailer: AuthMailer | undefined;
  bookingId: string;
  customer: AuthSessionUser;
  center: CenterDoc;
  candidate: CandidateWorkerSlot;
  summary: string;
  timeLabel: string;
  endTimeLabel: string;
}): Promise<void> {
  const { mailer, bookingId, customer, center, candidate, summary, timeLabel, endTimeLabel } =
    params;
  if (!mailer) return;

  const emailPayload = buildBookingConfirmationEmailMessage({
    bookingId,
    email: customer.email,
    clientName: customer.name,
    summary,
    centerLabel: center.label,
    centerAddress: center.address,
    startMs: candidate.start,
    endMs: candidate.end,
    timeLabel,
    endTimeLabel,
    locale: customer.preferredLocale,
  });
  await mailer.sendEmail(emailPayload).catch(() => {});
}

async function persistCustomerBooking(params: {
  db: Db;
  customer: AuthSessionUser;
  input: CreateBookingInput;
  selection: ValidatedBookingSelection;
  nowMs: number;
  mailer?: AuthMailer;
}): Promise<CreatedBookingResponse> {
  const { db, customer, input, selection, nowMs, mailer } = params;
  const { center, candidate, summary } = selection;

  const bookingInsertDoc = buildBookingInsertDocument({
    candidate,
    center,
    customer,
    input,
    summary,
    nowMs,
  });

  const insertRes = await db.collection("bookings").insertOne(bookingInsertDoc);
  const bookingId = String(insertRes.insertedId);
  const timeLabel = getMadridDateParts(candidate.start).timeLabel;
  const endTimeLabel = getMadridDateParts(candidate.end).timeLabel;

  await recordBookingInsertAuditLog({
    db,
    bookingId,
    bookingInsertDoc,
    center,
    customer,
    nowMs,
  });
  await touchLegacyCustomerBookingTimestamps(db, customer.legacyUserId, nowMs);
  await sendBookingConfirmationEmail({
    mailer,
    bookingId,
    customer,
    center,
    candidate,
    summary,
    timeLabel,
    endTimeLabel,
  });

  return createdBookingResponseSchema.parse({
    id: bookingId,
    start: candidate.start,
    end: candidate.end,
    durationMinutes: candidate.durationMinutes,
    timeLabel,
    endTimeLabel,
    centerId: center.id,
    centerLabel: center.label,
    centerAddress: center.address,
    treatments: [...input.treatmentIds],
    summary,
    workerName: candidate.worker.label || null,
  });
}

/** Validates live slot availability and persists a confirmed customer appointment into MongoDB. */
export function createCustomerBooking(
  db: Db,
  customer: AuthSessionUser,
  input: CreateBookingInput,
  options: { mailer?: AuthMailer; nowMs?: number } = {},
): ResultAsync<CreatedBookingResponse, ApiError> {
  const nowMs = options.nowMs ?? Date.now();

  return ResultAsync.fromPromise(
    loadSchedulingSnapshot(db, input.date, input.treatmentIds, nowMs),
    (error) =>
      apiError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to load scheduling data",
        service: "mongodb",
        originalError: error,
      }),
  ).andThen((scheduling) => {
    const validated = validateBookingSelection(scheduling, input);
    if (validated.isErr()) return errAsync(validated.error);

    return ResultAsync.fromPromise(
      persistCustomerBooking({
        db,
        customer,
        input,
        selection: validated.value,
        nowMs,
        mailer: options.mailer,
      }),
      (error) =>
        apiError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to persist appointment booking",
          service: "mongodb",
          originalError: error,
        }),
    );
  });
}
