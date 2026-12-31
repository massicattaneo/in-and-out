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
    centerIndex: z.number().int().optional(),
  })
  .refine((data) => data.toDate >= data.fromDate, {
    message: "La fecha final debe ser igual o posterior a la fecha inicial",
    path: ["toDate"],
  });
export type AdminWorktimeSummaryInput = z.infer<typeof adminWorktimeSummaryInputSchema>;

export const adminWorktimeCenterOptionSchema = z.object({
  id: z.string().min(1),
  index: z.number().int(),
  label: z.string(),
});
export type AdminWorktimeCenterOption = z.infer<typeof adminWorktimeCenterOptionSchema>;

export const adminWorktimeKpisSchema = z.object({
  occupancyRate: z.number(),
  occupancyDeltaPts: z.number().nullable(),
  revenueEur: z.number(),
  eurPerWorkerHour: z.number(),
  eurPerWorkerHourDeltaPct: z.number().nullable(),
  totalWorkedHours: z.number(),
  totalPlannedHours: z.number(),
  pendingDays: z.number().int(),
  overtimeDays: z.number().int(),
  totalAppointments: z.number().int(),
  uniqueClients: z.number().int(),
  avgAppointmentMinutes: z.number(),
  appointmentsDeltaPct: z.number().nullable(),
});
export type AdminWorktimeKpis = z.infer<typeof adminWorktimeKpisSchema>;

export const adminWorktimeWorkerContributionSchema = z.object({
  workerId: z.string(),
  workerIndex: z.number().int(),
  workerLabel: z.string(),
  workerFullName: z.string(),
  workerEmail: z.string().nullable().optional(),
  deleted: z.boolean(),
  hours: z.number(),
  plannedHours: z.number(),
  hoursDelta: z.number(),
  percentage: z.number(),
  bookedHours: z.number(),
  occupancyRate: z.number(),
  appointmentsCount: z.number().int(),
  uniqueClientsCount: z.number().int(),
  avgAppointmentMinutes: z.number(),
  overtimeDays: z.number().int(),
  overtimeHours: z.number(),
  pendingDays: z.number().int(),
  pendingDateList: z.array(isoDateSchema).optional(),
  sickLeaveDays: z.number().int(),
});
export type AdminWorktimeWorkerContribution = z.infer<typeof adminWorktimeWorkerContributionSchema>;

export const adminSendWorktimeReminderInputSchema = z.object({
  workerId: z.string().min(1),
  recipientEmail: z.string().trim().email("Introduce un email válido"),
  subject: z.string().trim().min(3, "Introduce un asunto válido").max(200),
  bodyText: z.string().trim().min(10, "El mensaje es demasiado corto").max(4000),
});
export type AdminSendWorktimeReminderInput = z.infer<typeof adminSendWorktimeReminderInputSchema>;

export const adminSendWorktimeReminderOutputSchema = z.object({
  sentTo: z.string().email(),
  sentAt: z.number(),
});
export type AdminSendWorktimeReminderOutput = z.infer<typeof adminSendWorktimeReminderOutputSchema>;

export const adminSendWorkerAppGuideInputSchema = z.object({
  workerIds: z.array(z.string().min(1)).min(1, "Selecciona al menos una empleada").max(100),
  appUrl: z.string().trim().url("Introduce un enlace válido").max(300).optional(),
  subject: z.string().trim().min(3, "Introduce un asunto válido").max(200),
  bodyText: z.string().trim().min(10, "El mensaje es demasiado corto").max(6000),
});
export type AdminSendWorkerAppGuideInput = z.infer<typeof adminSendWorkerAppGuideInputSchema>;

export const adminSendWorkerAppGuideOutputSchema = z.object({
  sentCount: z.number().int().nonnegative(),
  failedCount: z.number().int().nonnegative(),
  results: z.array(
    z.object({
      workerId: z.string(),
      workerLabel: z.string(),
      email: z.string().nullable(),
      ok: z.boolean(),
      error: z.string().nullable().default(null),
    }),
  ),
});
export type AdminSendWorkerAppGuideOutput = z.infer<typeof adminSendWorkerAppGuideOutputSchema>;

export const adminWorktimeCenterPerformanceSchema = z.object({
  centerId: z.string(),
  centerIndex: z.number().int(),
  centerLabel: z.string(),
  revenueEur: z.number(),
  openHours: z.number(),
  workerHours: z.number(),
  bookedHours: z.number(),
  occupancyRate: z.number(),
  eurPerOpenHour: z.number(),
  eurPerWorkerHour: z.number(),
  appointmentsCount: z.number().int(),
});
export type AdminWorktimeCenterPerformance = z.infer<typeof adminWorktimeCenterPerformanceSchema>;

export const adminWorktimeSummaryOutputSchema = z.object({
  fromDate: isoDateSchema,
  toDate: isoDateSchema,
  previousFromDate: isoDateSchema,
  previousToDate: isoDateSchema,
  totalWorkerHours: z.number(),
  kpis: adminWorktimeKpisSchema,
  centersList: z.array(adminWorktimeCenterOptionSchema),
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
