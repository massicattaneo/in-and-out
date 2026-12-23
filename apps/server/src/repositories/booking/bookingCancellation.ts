import {
  apiError,
  cancelBookingResponseSchema,
  type ApiError,
  type AuthSessionUser,
  type CancelBookingInput,
  type CancelBookingResponse,
} from "@in-and-out/domain";
import { ObjectId, type Db } from "mongodb";
import { err, errAsync, ok, ResultAsync, type Result } from "neverthrow";
import { recordBookingDeleteAuditLog } from "./bookingAuditLog.js";

function buildBookingIdFilter(bookingId: string) {
  const cleanId = bookingId.trim();
  if (ObjectId.isValid(cleanId)) {
    return {
      $or: [{ _id: new ObjectId(cleanId) }, { _id: cleanId as unknown as ObjectId }],
    };
  }
  return { _id: cleanId as unknown as ObjectId };
}

function isBookingOwnedByCustomer(
  booking: Record<string, unknown>,
  customer: AuthSessionUser,
): boolean {
  const bookingEmail = typeof booking.email === "string" ? booking.email.trim().toLowerCase() : "";
  if (bookingEmail && bookingEmail === customer.email.trim().toLowerCase()) {
    return true;
  }
  const bookingClientId =
    booking.clientId !== undefined && booking.clientId !== null ? String(booking.clientId) : "";
  if (!bookingClientId) return false;
  return (
    bookingClientId === customer.id ||
    (Boolean(customer.legacyUserId) && bookingClientId === customer.legacyUserId)
  );
}

function validateBookingCancellation(
  rawBooking: unknown,
  customer: AuthSessionUser,
  nowMs: number,
): Result<Record<string, unknown>, ApiError> {
  if (!rawBooking) {
    return err(
      apiError({
        code: "NOT_FOUND",
        message: "Appointment booking not found",
        service: "booking",
      }),
    );
  }

  const booking = rawBooking as Record<string, unknown>;
  if (!isBookingOwnedByCustomer(booking, customer)) {
    return err(
      apiError({
        code: "FORBIDDEN",
        message: "You do not have permission to cancel this appointment",
        service: "booking",
      }),
    );
  }

  if (booking.source === "admin") {
    return err(
      apiError({
        code: "FORBIDDEN",
        message: "Studio-created appointments cannot be cancelled online",
        service: "booking",
      }),
    );
  }

  if (typeof booking.start === "number" && booking.start <= nowMs) {
    return err(
      apiError({
        code: "BAD_REQUEST",
        message: "Past or already started appointments cannot be cancelled",
        service: "booking",
      }),
    );
  }

  return ok(booking);
}

async function deleteBookingAndLogCancellation(params: {
  db: Db;
  bookingsCol: ReturnType<Db["collection"]>;
  idFilter: ReturnType<typeof buildBookingIdFilter>;
  booking: Record<string, unknown>;
  customer: AuthSessionUser;
  bookingId: string;
  motivation: string | undefined;
  nowMs: number;
}): Promise<CancelBookingResponse> {
  const { db, bookingsCol, idFilter, booking, customer, bookingId, motivation, nowMs } = params;

  const deleteRes = await bookingsCol.deleteOne(idFilter);
  if (deleteRes.deletedCount === 0) {
    throw new Error("BOOKING_DELETE_MISSING");
  }

  await recordBookingDeleteAuditLog({
    db,
    booking,
    customer,
    motivation,
    nowMs,
  });

  return cancelBookingResponseSchema.parse({
    id: bookingId.trim(),
    cancelled: true,
  });
}

function mapCancelBookingError(error: unknown): ApiError {
  if (error instanceof Error && error.message === "BOOKING_DELETE_MISSING") {
    return apiError({
      code: "NOT_FOUND",
      message: "Appointment booking not found",
      service: "booking",
    });
  }
  return apiError({
    code: "INTERNAL_SERVER_ERROR",
    message: "Failed to cancel appointment booking",
    service: "mongodb",
    originalError: error,
  });
}

/**
 * Cancels an upcoming client-booked appointment and records an audit log entry.
 */
export function cancelCustomerBooking(
  db: Db,
  customer: AuthSessionUser,
  input: CancelBookingInput,
  options: { nowMs?: number } = {},
): ResultAsync<CancelBookingResponse, ApiError> {
  if (!customer.emailVerified) {
    return errAsync(
      apiError({
        code: "FORBIDDEN",
        message: "Verify your email address before cancelling appointments",
        service: "booking",
      }),
    );
  }

  const nowMs = options.nowMs ?? Date.now();
  const idFilter = buildBookingIdFilter(input.bookingId);
  const bookingsCol = db.collection("bookings");

  return ResultAsync.fromPromise(bookingsCol.findOne(idFilter), (error) =>
    apiError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Failed to load appointment booking",
      service: "mongodb",
      originalError: error,
    }),
  ).andThen((rawBooking) => {
    const validated = validateBookingCancellation(rawBooking, customer, nowMs);
    if (validated.isErr()) return errAsync(validated.error);

    return ResultAsync.fromPromise(
      deleteBookingAndLogCancellation({
        db,
        bookingsCol,
        idFilter,
        booking: validated.value,
        customer,
        bookingId: input.bookingId,
        motivation: input.motivation?.trim(),
        nowMs,
      }),
      mapCancelBookingError,
    );
  });
}
