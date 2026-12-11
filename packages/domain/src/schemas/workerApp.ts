import { z } from "zod";
import { workerHolidayCategorySchema } from "./scheduling.js";

const madridDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD date");

/** Profile of the authenticated worker resolved server-side from `workers`. */
export const workerProfileSchema = z.object({
  _id: z.string().min(1),
  id: z.string().min(1),
  index: z.number().int(),
  label: z.string().min(1),
  fullName: z.string(),
  email: z.string(),
  photo: z.string(),
  autoAcceptHours: z.boolean(),
});
export type WorkerProfile = z.infer<typeof workerProfileSchema>;

/** Single shift interval on a day in Europe/Madrid local hours. */
export const workerShiftSlotSchema = z.object({
  from: z.number(),
  to: z.number(),
  fromLabel: z.string(),
  toLabel: z.string(),
});
export type WorkerShiftSlot = z.infer<typeof workerShiftSlotSchema>;

/** High-level status of a worker's day. */
export const workerDayStatusSchema = z.enum([
  "working",
  "day_off",
  "holiday",
  "exception",
  "center_closure",
]);
export type WorkerDayStatus = z.infer<typeof workerDayStatusSchema>;

/** Compact beauty center badge shown on shifts and agenda views. */
export const workerCenterBadgeSchema = z.object({
  index: z.number().int(),
  id: z.string(),
  label: z.string(),
  color: z.string(),
  address: z.string(),
});
export type WorkerCenterBadge = z.infer<typeof workerCenterBadgeSchema>;

/** Today's shift snapshot displayed on the worker Home screen. */
export const workerHomeTodayShiftSchema = z.object({
  date: madridDateSchema,
  dayStatus: workerDayStatusSchema,
  center: workerCenterBadgeSchema.nullable(),
  slots: z.array(workerShiftSlotSchema),
  appointmentsCount: z.number().int().nonnegative(),
  closureDescription: z.string().nullable(),
});
export type WorkerHomeTodayShift = z.infer<typeof workerHomeTodayShiftSchema>;

/** FEFO holiday balance summary for a given year. */
export const workerHolidaySummarySchema = z.object({
  year: z.number().int(),
  allocatedDays: z.number(),
  usedDays: z.number(),
  pendingDays: z.number(),
  expiredDays: z.number(),
  availableDays: z.number(),
  expiringSoonDays: z.number(),
  nextExpiryDate: madridDateSchema.nullable(),
});
export type WorkerHolidaySummary = z.infer<typeof workerHolidaySummarySchema>;

/** Payload returned by `worker.home.get`. */
export const workerHomeOutputSchema = z.object({
  profile: workerProfileSchema,
  todayShift: workerHomeTodayShiftSchema,
  holidaySummary: workerHolidaySummarySchema,
  pendingWorktimeCount: z.number().int().nonnegative(),
});
export type WorkerHomeOutput = z.infer<typeof workerHomeOutputSchema>;

/** Single worktime entry belonging to the authenticated worker. */
export const workerWorktimeItemSchema = z.object({
  id: z.string().min(1),
  date: madridDateSchema,
  from: z.number(),
  to: z.number(),
  fromLabel: z.string(),
  toLabel: z.string(),
  durationHours: z.number(),
  status: z.enum(["pending", "worked", "not-worked"]),
  centerIndex: z.number().int(),
  centerLabel: z.string(),
  centerColor: z.string(),
});
export type WorkerWorktimeItem = z.infer<typeof workerWorktimeItemSchema>;

export const workerWorktimeListInputSchema = z
  .object({
    status: z.enum(["pending", "recent"]).default("pending"),
    limit: z.number().int().min(1).max(100).optional(),
  })
  .optional();
export type WorkerWorktimeListInput = z.infer<typeof workerWorktimeListInputSchema>;

export const workerWorktimeListOutputSchema = z.object({
  items: z.array(workerWorktimeItemSchema),
});
export type WorkerWorktimeListOutput = z.infer<typeof workerWorktimeListOutputSchema>;

export const workerConfirmWorktimeInputSchema = z.object({
  id: z.string().trim().min(1),
  status: z.enum(["worked", "not-worked"]),
});
export type WorkerConfirmWorktimeInput = z.infer<typeof workerConfirmWorktimeInputSchema>;

export const workerConfirmWorktimeOutputSchema = z.object({
  item: workerWorktimeItemSchema,
});
export type WorkerConfirmWorktimeOutput = z.infer<typeof workerConfirmWorktimeOutputSchema>;

/** Read-only FEFO ledger movement entry shown to the worker. */
export const workerHolidayLedgerEntryOutputSchema = z.object({
  id: z.string(),
  year: z.number().int(),
  days: z.number(),
  category: workerHolidayCategorySchema,
  description: z.string(),
  expiresAt: madridDateSchema.nullable(),
  consumedDays: z.number(),
  remainingDays: z.number(),
  expiredDays: z.number(),
  status: z.enum(["active", "expiring_soon", "expired", "consumed"]),
  created: z.number(),
});
export type WorkerHolidayLedgerEntryOutput = z.infer<typeof workerHolidayLedgerEntryOutputSchema>;

/** Worker holiday or medical absence closure entry. */
export const workerHolidayClosureItemSchema = z.object({
  id: z.string(),
  type: z.enum(["holiday", "exception"]),
  status: z.enum(["pending", "accepted", "rejected"]).nullable(),
  fromDate: madridDateSchema,
  toDate: madridDateSchema,
  from: z.number(),
  to: z.number(),
  workingDays: z.number(),
  description: z.string(),
  created: z.number(),
  canCancel: z.boolean(),
});
export type WorkerHolidayClosureItem = z.infer<typeof workerHolidayClosureItemSchema>;

export const workerHolidaysInputSchema = z.object({
  year: z.number().int().min(2000).max(2100),
});
export type WorkerHolidaysInput = z.infer<typeof workerHolidaysInputSchema>;

export const workerHolidaysOutputSchema = z.object({
  year: z.number().int(),
  asOfDate: madridDateSchema,
  minDaysHolidayRequest: z.number().int().nonnegative(),
  earliestAllowedDate: madridDateSchema,
  balance: workerHolidaySummarySchema,
  ledgerEntries: z.array(workerHolidayLedgerEntryOutputSchema),
  closures: z.array(workerHolidayClosureItemSchema),
});
export type WorkerHolidaysOutput = z.infer<typeof workerHolidaysOutputSchema>;

export const workerHolidayPreviewInputSchema = z.object({
  fromDate: madridDateSchema,
  toDate: madridDateSchema,
});
export type WorkerHolidayPreviewInput = z.infer<typeof workerHolidayPreviewInputSchema>;

export const workerHolidayPreviewOutputSchema = z.object({
  year: z.number().int(),
  workingDays: z.number(),
  availableBefore: z.number(),
  remainingAfter: z.number(),
  earliestAllowedDate: madridDateSchema,
  canSubmit: z.boolean(),
  reason: z.string().nullable(),
});
export type WorkerHolidayPreviewOutput = z.infer<typeof workerHolidayPreviewOutputSchema>;

export const workerRequestHolidayInputSchema = z.object({
  fromDate: madridDateSchema,
  toDate: madridDateSchema,
});
export type WorkerRequestHolidayInput = z.infer<typeof workerRequestHolidayInputSchema>;

export const workerRequestHolidayOutputSchema = z.object({
  closure: workerHolidayClosureItemSchema,
});
export type WorkerRequestHolidayOutput = z.infer<typeof workerRequestHolidayOutputSchema>;

export const workerCancelHolidayInputSchema = z.object({
  id: z.string().trim().min(1),
});
export type WorkerCancelHolidayInput = z.infer<typeof workerCancelHolidayInputSchema>;

export const workerCancelHolidayOutputSchema = z.object({
  id: z.string(),
  deleted: z.literal(true),
});
export type WorkerCancelHolidayOutput = z.infer<typeof workerCancelHolidayOutputSchema>;

/** Read-only appointment entry shown on the worker's daily Agenda. */
export const workerAgendaAppointmentSchema = z.object({
  id: z.string(),
  start: z.number(),
  end: z.number(),
  startLabel: z.string(),
  endLabel: z.string(),
  durationMinutes: z.number().int().nonnegative(),
  clientDisplayName: z.string(),
  label: z.string(),
  treatments: z.array(z.string()),
  isBlock: z.boolean(),
  source: z.enum(["client", "admin"]),
});
export type WorkerAgendaAppointment = z.infer<typeof workerAgendaAppointmentSchema>;

export const workerAgendaInputSchema = z.object({
  date: madridDateSchema,
});
export type WorkerAgendaInput = z.infer<typeof workerAgendaInputSchema>;

export const workerAgendaOutputSchema = z.object({
  date: madridDateSchema,
  dayStatus: workerDayStatusSchema,
  center: workerCenterBadgeSchema.nullable(),
  slots: z.array(workerShiftSlotSchema),
  closureDescription: z.string().nullable(),
  appointments: z.array(workerAgendaAppointmentSchema),
});
export type WorkerAgendaOutput = z.infer<typeof workerAgendaOutputSchema>;
