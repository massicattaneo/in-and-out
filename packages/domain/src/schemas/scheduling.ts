import { z } from "zod";
import { legacyDateSchema, mongoIdOrEmptySchema, mongoIdSchema } from "./primitives.js";
import { centerDocSchema, workerDocSchema } from "./studio.js";

export const calendarDaySlotSchema = z.object({
  centerIndex: z.number(),
  workerIndex: z.number(),
  from: z.number(),
  to: z.number(),
  created: z.number(),
});

export const calendarWeekSchema = z.object({
  created: z.number(),
  days: z.tuple([
    z.array(calendarDaySlotSchema),
    z.array(calendarDaySlotSchema),
    z.array(calendarDaySlotSchema),
    z.array(calendarDaySlotSchema),
    z.array(calendarDaySlotSchema),
    z.array(calendarDaySlotSchema),
    z.array(calendarDaySlotSchema),
  ]),
});

export const calendarExceptionSchema = z.object({
  timestamp: z.number(),
  workerIndex: z.number(),
  centerIndex: z.number(),
  from: z.number(),
  to: z.number(),
});

/** Document schema for the `calendars` collection. */
export const calendarDocSchema = z.object({
  _id: mongoIdSchema,
  from: z.number(),
  to: z.number(),
  weeks: z.array(calendarWeekSchema),
  exceptions: z.array(calendarExceptionSchema),
  ip: z.string().optional(),
});
export type CalendarDoc = z.infer<typeof calendarDocSchema>;

const bookingWorkerSnapshotSchema = workerDocSchema.extend({
  _id: mongoIdOrEmptySchema,
});

/** Document schema for the `bookings` collection. */
export const bookingDocSchema = z.object({
  _id: mongoIdSchema,
  workerId: z.string(),
  summary: z.string(),
  start: z.number(),
  end: z.number(),
  duration: z.number(),
  label: z.string(),
  processId: z.number(),
  clientId: mongoIdOrEmptySchema,
  treatments: z.array(z.string()),
  email: z.string(),
  blockedWith: z.union([z.number(), z.string()]),
  reminderSent: z.string(),
  created: z.number(),
  source: z.enum(["client", "admin"]).optional(),
  googleEventId: z.string().optional(),
  worker: z.union([bookingWorkerSnapshotSchema, z.string()]).optional(),
});
export type BookingDoc = z.infer<typeof bookingDocSchema>;

const bookingLogCookieDataSchema = z.object({
  domain: z.string().nullable(),
  expires: legacyDateSchema,
  httpOnly: z.boolean(),
  originalMaxAge: z.number(),
  path: z.string(),
  sameSite: z.union([z.boolean(), z.string()]).nullable(),
  secure: z.boolean(),
});

const bookingLogSessionSchema = z.object({
  cookie: z.object({
    _expires: legacyDateSchema.optional(),
    expires: legacyDateSchema.optional(),
    httpOnly: z.boolean(),
    maxAge: z.number().optional(),
    originalMaxAge: z.number(),
    path: z.string(),
    secure: z.boolean(),
    data: bookingLogCookieDataSchema.optional(),
  }),
  userId: z.string(),
  email: z.string().optional(),
  adminLevel: z.number().optional(),
  isAdmin: z.boolean().optional(),
});

const bookingLogEventSchema = bookingDocSchema.extend({
  _id: mongoIdOrEmptySchema,
  clientLabel: z.string().optional(),
  center: centerDocSchema
    .extend({
      _id: mongoIdOrEmptySchema,
    })
    .optional(),
});

/** Document schema for the `bookings-logs` collection. */
export const bookingLogDocSchema = z.object({
  _id: mongoIdSchema,
  timestamp: z.number(),
  action: z.enum(["insert", "update", "delete"]),
  source: z.enum(["client", "admin", "client-web", "admin-web"]),
  event: bookingLogEventSchema,
  motivation: z.string().optional(),
  session: bookingLogSessionSchema,
});
export type BookingLogDoc = z.infer<typeof bookingLogDocSchema>;

/** Document schema for the `closures` collection. */
export const closureDocSchema = z.object({
  _id: mongoIdSchema,
  type: z.enum(["holiday", "bankHoliday", "closure", "exception"]),
  description: z.string(),
  status: z.enum(["accepted", "pending", "rejected"]).optional(),
  centerIndex: z.number().optional(),
  workerIndex: z.number().optional(),
  from: z.number(),
  to: z.number(),
  created: z.number(),
  ip: z.string().optional(),
});
export type ClosureDoc = z.infer<typeof closureDocSchema>;

/** Category for a manual holiday allocation/adjustment entry in `workerHolidays`. */
export const workerHolidayCategorySchema = z.enum(["annual", "carryover", "extra", "adjustment"]);
export type WorkerHolidayCategory = z.infer<typeof workerHolidayCategorySchema>;

/** Document schema for the `workerHolidays` collection (annual holiday ledger per worker). */
export const workerHolidayDocSchema = z.object({
  _id: mongoIdSchema,
  workerIndex: z.number().int(),
  year: z.number().int().min(2000).max(2100),
  days: z.number().refine((value) => Number.isFinite(value) && value !== 0, {
    message: "days must be a non-zero finite number",
  }),
  category: workerHolidayCategorySchema,
  description: z.string().trim().min(1).max(200),
  expiresAt: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD date")
    .nullable()
    .optional(),
  created: z.number().int(),
  updatedAt: z.number().int().optional(),
  createdBy: z.string().optional(),
});
export type WorkerHolidayDoc = z.infer<typeof workerHolidayDocSchema>;

/** Document schema for the `worktime` collection. */
export const worktimeDocSchema = z.object({
  _id: mongoIdSchema,
  status: z.enum(["pending", "worked", "not-worked"]),
  created: z.number(),
  from: z.number(),
  to: z.number(),
  workerIndex: z.number(),
  centerIndex: z.number(),
});
export type WorktimeDoc = z.infer<typeof worktimeDocSchema>;

/** Input schema for querying public booking availability on a Spain calendar date (`YYYY-MM-DD`). */
export const bookingAvailabilityInputSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD date"),
  treatmentIds: z.array(z.string().trim().min(1)).min(1).max(12),
});
export type BookingAvailabilityInput = z.infer<typeof bookingAvailabilityInputSchema>;

/** Single bookable appointment start time slot at a beauty center. */
export const bookingSlotSchema = z.object({
  start: z.number(),
  end: z.number(),
  durationMinutes: z.number().int().positive(),
  timeLabel: z.string(),
  endTimeLabel: z.string(),
  availableCount: z.number().int().positive(),
});
export type BookingSlot = z.infer<typeof bookingSlotSchema>;

/** Availability summary for one active physical beauty center on the requested date. */
export const bookingCenterAvailabilitySchema = z.object({
  centerId: z.string().min(1),
  centerIndex: z.number().int(),
  closed: z.boolean(),
  slots: z.array(bookingSlotSchema),
});
export type BookingCenterAvailability = z.infer<typeof bookingCenterAvailabilitySchema>;

/** Public availability response returned for the online booking wizard. */
export const bookingAvailabilityResponseSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  bookingOnlineEnabled: z.boolean(),
  totalDurationMinutes: z.number().int().nonnegative(),
  centers: z.array(bookingCenterAvailabilitySchema),
});
export type BookingAvailabilityResponse = z.infer<typeof bookingAvailabilityResponseSchema>;

/** Input schema for confirming a customer appointment via online booking. */
export const createBookingInputSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD date"),
  start: z.number().int().positive(),
  centerId: z.string().trim().min(1),
  treatmentIds: z.array(z.string().trim().min(1)).min(1).max(12),
});
export type CreateBookingInput = z.infer<typeof createBookingInputSchema>;

/** Confirmed booking summary returned after creating an appointment. */
export const createdBookingResponseSchema = z.object({
  id: z.string().min(1),
  start: z.number(),
  end: z.number(),
  durationMinutes: z.number().int().positive(),
  timeLabel: z.string(),
  endTimeLabel: z.string(),
  centerId: z.string().min(1),
  centerLabel: z.string().min(1),
  centerAddress: z.string(),
  treatments: z.array(z.string()),
  summary: z.string(),
  workerName: z.string().nullable(),
});
export type CreatedBookingResponse = z.infer<typeof createdBookingResponseSchema>;

export const cancelBookingInputSchema = z.object({
  bookingId: z.string().trim().min(1),
  motivation: z.string().trim().max(500).optional(),
});
export type CancelBookingInput = z.infer<typeof cancelBookingInputSchema>;

export const cancelBookingResponseSchema = z.object({
  id: z.string().min(1),
  cancelled: z.literal(true),
});
export type CancelBookingResponse = z.infer<typeof cancelBookingResponseSchema>;
