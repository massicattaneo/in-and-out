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
