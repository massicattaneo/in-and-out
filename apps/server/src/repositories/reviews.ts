import {
  apiError,
  publicReviewSchema,
  type AuthSessionUser,
  type PendingAppointmentFeedback,
  type PublicReview,
  type ReviewsPage,
  type SubmitReviewInput,
} from "@in-and-out/domain";
import { ObjectId, type Db, type Document } from "mongodb";
import { errAsync, okAsync, ResultAsync } from "neverthrow";
import {
  buildBookingClientMatch,
  buildMongoIdFilter,
  loadBookingDisplayContext,
  mapBookingDoc,
} from "./customerAccount.js";

function clampRating(raw: unknown): number {
  if (typeof raw !== "number" || !Number.isFinite(raw)) return 0;
  return Math.max(0, Math.min(5, Math.round(raw)));
}

function normalizeReviewLang(raw: unknown): string {
  if (typeof raw !== "string") return "es";
  const trimmed = raw.trim().toLowerCase();
  return trimmed || "es";
}

function formatPublicReviewerName(raw: unknown): string {
  if (typeof raw !== "string") return "Cliente";
  const firstName = raw.trim().split(/\s+/)[0] ?? "";
  return firstName || "Cliente";
}

function mapReviewDoc(doc: Document): PublicReview | null {
  const id = doc._id ? String(doc._id) : "";
  const description = typeof doc.description === "string" ? doc.description.trim() : "";
  if (!id || !description) return null;

  const name = formatPublicReviewerName(doc.name);
  const created =
    typeof doc.created === "number" && Number.isFinite(doc.created) ? doc.created : Date.now();

  return publicReviewSchema.parse({
    id,
    name,
    rate: clampRating(doc.rate),
    description,
    created,
    lang: normalizeReviewLang(doc.lang),
  });
}

/** Lists public customer reviews/comments newest-first without exposing internal user IDs. */
export async function listPublicReviews(
  db: Db,
  options: { offset?: number; limit?: number } = {},
): Promise<ReviewsPage> {
  const safeOffset = Math.max(0, options.offset ?? 0);
  const safeLimit = Math.min(50, Math.max(1, options.limit ?? 12));

  const rawDocs = await db
    .collection("reviews")
    .find({}, { projection: { _id: 1, name: 1, rate: 1, description: 1, created: 1, lang: 1 } })
    .sort({ created: -1, _id: -1 })
    .toArray();

  const allItems = rawDocs.map(mapReviewDoc).filter((item): item is PublicReview => item !== null);

  const total = allItems.length;
  const ratedItems = allItems.filter((item) => item.rate >= 1);
  const ratedCount = ratedItems.length;
  const ratingSum = ratedItems.reduce((sum, item) => sum + item.rate, 0);
  const averageRating = ratedCount > 0 ? Math.round((ratingSum / ratedCount) * 10) / 10 : 5;

  const items = allItems.slice(safeOffset, safeOffset + safeLimit);
  const nextOffset = safeOffset + items.length < total ? safeOffset + items.length : null;

  return {
    items,
    total,
    ratedCount,
    averageRating,
    nextOffset,
  };
}

/** Finds the latest completed appointment awaiting optional review feedback from the logged-in customer. */
export async function findPendingAppointmentFeedback(
  db: Db,
  customer: AuthSessionUser,
  nowMs = Date.now(),
): Promise<PendingAppointmentFeedback | null> {
  const bookingFilter = buildBookingClientMatch(customer);
  if (!bookingFilter) return null;

  const bookingDocs = await db
    .collection("bookings")
    .find({
      ...bookingFilter,
      start: { $gt: 0 },
      end: { $gt: 0, $lte: nowMs },
    })
    .sort({ end: -1, start: -1 })
    .limit(1)
    .toArray();

  const latestDoc = bookingDocs[0];
  if (!latestDoc) return null;

  const displayContext = await loadBookingDisplayContext(db, [latestDoc], customer.preferredLocale);
  const booking = mapBookingDoc(latestDoc, displayContext);
  if (!booking) return null;

  const userDoc = await db.collection("user").findOne(buildMongoIdFilter(customer.id));
  if (
    userDoc &&
    (userDoc.dismissedFeedbackBookingId === booking.id ||
      userDoc.lastReviewedBookingId === booking.id)
  ) {
    return null;
  }

  const userIds = [customer.id, ...(customer.legacyUserId ? [customer.legacyUserId] : [])];
  const existingReviews = await db
    .collection("reviews")
    .find({
      $or: [
        { bookingId: booking.id },
        { userId: { $in: userIds }, created: { $gte: booking.start } },
      ],
    })
    .limit(1)
    .toArray();

  if (existingReviews.length > 0) {
    return null;
  }

  return {
    bookingId: booking.id,
    summary: booking.summary,
    start: booking.start,
    end: booking.end,
    centerLabel: booking.centerLabel,
    workerName: booking.workerName,
  };
}

function buildBookingIdAndClientFilter(
  bookingId: string,
  clientFilter: Record<string, unknown>,
): Record<string, unknown> {
  const trimmed = bookingId.trim();
  const idMatch = ObjectId.isValid(trimmed)
    ? { $or: [{ _id: new ObjectId(trimmed) }, { _id: trimmed }] }
    : { _id: trimmed };
  return {
    $and: [idMatch, clientFilter],
  };
}

type SubmitReviewOutcome =
  { kind: "ok"; review: PublicReview } | { kind: "not_found" } | { kind: "not_completed" };

type BookingReviewResolution =
  | { kind: "found"; bookingId: string }
  | { kind: "existing"; review: PublicReview }
  | { kind: "not_found" }
  | { kind: "not_completed" };

async function resolveCompletedBookingForReview(params: {
  db: Db;
  bookingId: string;
  clientFilter: Record<string, unknown>;
  nowMs: number;
}): Promise<BookingReviewResolution> {
  const { db, bookingId, clientFilter, nowMs } = params;
  const bookingDocs = await db
    .collection("bookings")
    .find(buildBookingIdAndClientFilter(bookingId, clientFilter))
    .limit(1)
    .toArray();

  const bookingDoc = bookingDocs[0];
  if (!bookingDoc) {
    return { kind: "not_found" };
  }

  const end = typeof bookingDoc.end === "number" ? bookingDoc.end : 0;
  if (end <= 0 || end > nowMs) {
    return { kind: "not_completed" };
  }

  const resolvedBookingId = String(bookingDoc._id);
  const existing = await db
    .collection("reviews")
    .find({ bookingId: resolvedBookingId })
    .limit(1)
    .toArray();
  const mappedExisting = existing[0] ? mapReviewDoc(existing[0]) : null;
  if (mappedExisting) {
    return { kind: "existing", review: mappedExisting };
  }

  return { kind: "found", bookingId: resolvedBookingId };
}

async function insertCustomerReviewRecord(params: {
  db: Db;
  customer: AuthSessionUser;
  input: SubmitReviewInput;
  resolvedBookingId?: string;
  nowMs: number;
}): Promise<PublicReview> {
  const { db, customer, input, resolvedBookingId, nowMs } = params;
  const lang = input.lang ?? customer.preferredLocale ?? "es";
  const displayName = formatPublicReviewerName(customer.name);
  const description = input.description.trim();
  const userId = customer.legacyUserId ?? customer.id;

  const insertResult = await db.collection("reviews").insertOne({
    name: displayName,
    rate: input.rate,
    description,
    created: nowMs,
    userId,
    lang,
    ...(resolvedBookingId ? { bookingId: resolvedBookingId } : {}),
  });

  if (resolvedBookingId) {
    await db.collection("user").updateOne(buildMongoIdFilter(customer.id), {
      $set: {
        lastReviewedBookingId: resolvedBookingId,
        updatedAt: new Date(nowMs),
      },
      $unset: {
        dismissedFeedbackBookingId: "",
      },
    });
  }

  return publicReviewSchema.parse({
    id: String(insertResult.insertedId),
    name: displayName,
    rate: input.rate,
    description,
    created: nowMs,
    lang,
  });
}

async function persistCustomerReview(params: {
  db: Db;
  customer: AuthSessionUser;
  input: SubmitReviewInput;
  bookingIdInput?: string;
  clientFilter: Record<string, unknown> | null;
  nowMs: number;
}): Promise<SubmitReviewOutcome> {
  const { db, customer, input, bookingIdInput, clientFilter, nowMs } = params;
  let resolvedBookingId: string | undefined;

  if (bookingIdInput && clientFilter) {
    const resolution = await resolveCompletedBookingForReview({
      db,
      bookingId: bookingIdInput,
      clientFilter,
      nowMs,
    });
    if (resolution.kind === "not_found" || resolution.kind === "not_completed") {
      return resolution;
    }
    if (resolution.kind === "existing") {
      return { kind: "ok", review: resolution.review };
    }
    resolvedBookingId = resolution.bookingId;
  }

  const review = await insertCustomerReviewRecord({
    db,
    customer,
    input,
    resolvedBookingId,
    nowMs,
  });
  return { kind: "ok", review };
}

function mapSubmitReviewOutcome(outcome: SubmitReviewOutcome) {
  if (outcome.kind === "not_found") {
    return errAsync(
      apiError({
        code: "NOT_FOUND",
        message: "Completed appointment not found",
        service: "reviews",
      }),
    );
  }
  if (outcome.kind === "not_completed") {
    return errAsync(
      apiError({
        code: "BAD_REQUEST",
        message: "You can submit feedback after your appointment finishes",
        service: "reviews",
      }),
    );
  }
  return okAsync(outcome.review);
}

/** Persists a customer review in `reviews` (linked to a completed appointment when `bookingId` is provided). */
export function submitCustomerReview(
  db: Db,
  customer: AuthSessionUser,
  input: SubmitReviewInput,
  nowMs = Date.now(),
) {
  const bookingIdInput = input.bookingId?.trim();
  const clientFilter = bookingIdInput ? buildBookingClientMatch(customer) : null;
  if (bookingIdInput && !clientFilter) {
    return errAsync(
      apiError({
        code: "FORBIDDEN",
        message: "Verified email is required to leave appointment feedback",
        service: "reviews",
      }),
    );
  }

  return ResultAsync.fromPromise(
    persistCustomerReview({ db, customer, input, bookingIdInput, clientFilter, nowMs }),
    (error) =>
      apiError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Failed to save customer review",
        service: "reviews",
        originalError: error,
      }),
  ).andThen(mapSubmitReviewOutcome);
}

/** Marks a completed appointment feedback prompt as dismissed for the signed-in customer. */
export async function dismissAppointmentFeedback(
  db: Db,
  customer: AuthSessionUser,
  bookingId: string,
  nowMs = Date.now(),
): Promise<{ ok: true }> {
  await db.collection("user").updateOne(buildMongoIdFilter(customer.id), {
    $set: {
      dismissedFeedbackBookingId: bookingId.trim(),
      updatedAt: new Date(nowMs),
    },
  });
  return { ok: true };
}
