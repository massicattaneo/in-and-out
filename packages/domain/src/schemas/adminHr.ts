import { z } from "zod";
import { workerHolidayCategorySchema } from "./scheduling.js";

const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Formato esperado YYYY-MM-DD");

export const adminHolidayEntryStatusSchema = z.enum([
  "active",
  "expiring_soon",
  "expired",
  "consumed",
]);
export type AdminHolidayEntryStatus = z.infer<typeof adminHolidayEntryStatusSchema>;

export const adminHolidayEntryBalanceSchema = z.object({
  id: z.string().min(1),
  year: z.number().int(),
  days: z.number(),
  category: workerHolidayCategorySchema,
  description: z.string(),
  expiresAt: isoDateSchema.nullable(),
  consumedDays: z.number(),
  remainingDays: z.number(),
  expiredDays: z.number(),
  status: adminHolidayEntryStatusSchema,
  created: z.number().int(),
});
export type AdminHolidayEntryBalance = z.infer<typeof adminHolidayEntryBalanceSchema>;

export const adminWorkerHolidaySummaryItemSchema = z.object({
  workerId: z.string().min(1),
  workerIndex: z.number().int(),
  workerLabel: z.string(),
  workerFullName: z.string(),
  allocatedDays: z.number(),
  usedDays: z.number(),
  pendingDays: z.number(),
  expiredDays: z.number(),
  availableDays: z.number(),
  expiringSoonDays: z.number(),
  nextExpiryDate: isoDateSchema.nullable(),
  entries: z.array(adminHolidayEntryBalanceSchema),
});
export type AdminWorkerHolidaySummaryItem = z.infer<typeof adminWorkerHolidaySummaryItemSchema>;

export const adminHolidaySummaryInputSchema = z.object({
  year: z.number().int().min(2000).max(2100),
  asOfDate: isoDateSchema.optional(),
});
export type AdminHolidaySummaryInput = z.infer<typeof adminHolidaySummaryInputSchema>;

export const adminHolidaySummaryOutputSchema = z.object({
  year: z.number().int(),
  asOfDate: isoDateSchema,
  hasLegacyImportCandidates: z.boolean(),
  workers: z.array(adminWorkerHolidaySummaryItemSchema),
});
export type AdminHolidaySummaryOutput = z.infer<typeof adminHolidaySummaryOutputSchema>;

export const adminWorktimeSummaryInputSchema = z
  .object({
    fromDate: isoDateSchema,
    toDate: isoDateSchema,
  })
  .refine((data) => data.toDate >= data.fromDate, {
    message: "La fecha final debe ser igual o posterior a la fecha inicial",
    path: ["toDate"],
  });
export type AdminWorktimeSummaryInput = z.infer<typeof adminWorktimeSummaryInputSchema>;

export const adminWorktimeWorkerContributionSchema = z.object({
  workerIndex: z.number().int(),
  workerLabel: z.string(),
  deleted: z.boolean(),
  hours: z.number(),
  percentage: z.number(),
});
export type AdminWorktimeWorkerContribution = z.infer<typeof adminWorktimeWorkerContributionSchema>;

export const adminWorktimeCenterPerformanceSchema = z.object({
  centerIndex: z.number().int(),
  centerLabel: z.string(),
  revenueEur: z.number(),
  openHours: z.number(),
  workerHours: z.number(),
  eurPerOpenHour: z.number(),
  eurPerWorkerHour: z.number(),
});
export type AdminWorktimeCenterPerformance = z.infer<typeof adminWorktimeCenterPerformanceSchema>;

export const adminWorktimeSummaryOutputSchema = z.object({
  fromDate: isoDateSchema,
  toDate: isoDateSchema,
  totalWorkerHours: z.number(),
  workers: z.array(adminWorktimeWorkerContributionSchema),
  centers: z.array(adminWorktimeCenterPerformanceSchema),
});
export type AdminWorktimeSummaryOutput = z.infer<typeof adminWorktimeSummaryOutputSchema>;

export const adminHourBookInputSchema = z
  .object({
    fromDate: isoDateSchema,
    toDate: isoDateSchema,
    centerIndex: z.number().int().optional(),
    workerIndex: z.number().int().optional(),
  })
  .refine((data) => data.toDate >= data.fromDate, {
    message: "La fecha final debe ser igual o posterior a la fecha inicial",
    path: ["toDate"],
  });
export type AdminHourBookInput = z.infer<typeof adminHourBookInputSchema>;

export const adminHourBookEntrySchema = z.object({
  date: isoDateSchema,
  workerIndex: z.number().int(),
  centerIndex: z.number().int().nullable(),
  centerLabel: z.string().nullable(),
  fromLabel: z.string().nullable(),
  toLabel: z.string().nullable(),
  hours: z.number(),
  status: z.enum(["worked", "pending", "holiday", "exception", "bankHoliday", "closure"]),
  overtime: z.boolean(),
  note: z.string().nullable(),
});
export type AdminHourBookEntry = z.infer<typeof adminHourBookEntrySchema>;

export const adminHourBookWorkerSchema = z.object({
  workerIndex: z.number().int(),
  workerLabel: z.string(),
  workerFullName: z.string(),
  totalHours: z.number(),
  pendingDays: z.number().int(),
  entries: z.array(adminHourBookEntrySchema),
});
export type AdminHourBookWorker = z.infer<typeof adminHourBookWorkerSchema>;

export const adminHourBookOutputSchema = z.object({
  fromDate: isoDateSchema,
  toDate: isoDateSchema,
  workers: z.array(adminHourBookWorkerSchema),
});
export type AdminHourBookOutput = z.infer<typeof adminHourBookOutputSchema>;

export const workerDocumentMatchSchema = z.object({
  workerId: z.string().min(1),
  workerIndex: z.number().int(),
  workerLabel: z.string(),
  workerFullName: z.string(),
  email: z.string().nullable(),
  pages: z.array(z.number().int().positive()),
  selected: z.boolean(),
});
export type WorkerDocumentMatch = z.infer<typeof workerDocumentMatchSchema>;
