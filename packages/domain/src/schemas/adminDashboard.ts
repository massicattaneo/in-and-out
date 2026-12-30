import { z } from "zod";
import { adminClosureItemSchema } from "./adminClosures.js";
import { legacyCenterIdSchema } from "./primitives.js";

export const adminDashboardTodayCenterSchema = z.object({
  centerId: legacyCenterIdSchema,
  centerIndex: z.number().int(),
  label: z.string(),
  color: z.string(),
  revenueEur: z.number(),
  cardEur: z.number(),
  cashEur: z.number(),
  appointmentsCount: z.number().int().nonnegative(),
  bookedHours: z.number().nonnegative(),
  scheduledHours: z.number().nonnegative(),
  occupancyPct: z.number().nullable(),
});
export type AdminDashboardTodayCenter = z.infer<typeof adminDashboardTodayCenterSchema>;

export const adminDashboardTodaySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  revenueTotalEur: z.number(),
  revenueCardEur: z.number(),
  revenueCashEur: z.number(),
  revenueOnlineEur: z.number(),
  revenueLastWeekSameDayEur: z.number(),
  revenueDeltaPct: z.number().nullable(),
  appointmentsCount: z.number().int().nonnegative(),
  bookedHours: z.number().nonnegative(),
  scheduledHours: z.number().nonnegative(),
  occupancyPct: z.number().nullable(),
  centers: z.array(adminDashboardTodayCenterSchema),
});
export type AdminDashboardToday = z.infer<typeof adminDashboardTodaySchema>;

export const adminDashboardAbsenceItemSchema = z.object({
  id: z.string(),
  type: z.enum(["holiday", "exception", "bankHoliday", "closure"]),
  label: z.string(),
  description: z.string(),
  fromDate: z.string(),
  toDate: z.string(),
  daysCount: z.number().int().positive(),
  isToday: z.boolean(),
});
export type AdminDashboardAbsenceItem = z.infer<typeof adminDashboardAbsenceItemSchema>;

export const adminDashboardCashDrawerCenterSchema = z.object({
  centerId: legacyCenterIdSchema,
  label: z.string(),
  color: z.string(),
  drawerCashEur: z.number(),
  adjustmentEur: z.number(),
  isHighCash: z.boolean(),
});
export type AdminDashboardCashDrawerCenter = z.infer<typeof adminDashboardCashDrawerCenterSchema>;

export const adminDashboardQuarterVatSchema = z.object({
  quarter: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  label: z.string(),
  isCurrent: z.boolean(),
  isFuture: z.boolean(),
  inputsEur: z.number(),
  deductibleOutputsEur: z.number(),
  vatPayableEur: z.number(),
});
export type AdminDashboardQuarterVat = z.infer<typeof adminDashboardQuarterVatSchema>;

export const adminDashboardLiabilitiesSchema = z.object({
  giftsValidCount: z.number().int().nonnegative(),
  giftsValidEur: z.number().nonnegative(),
  giftsExpiredCount: z.number().int().nonnegative(),
  giftsExpiredEur: z.number().nonnegative(),
  bonusesValidCount: z.number().int().nonnegative(),
  bonusesValidEur: z.number().nonnegative(),
  bonusesExpiredCount: z.number().int().nonnegative(),
  bonusesExpiredEur: z.number().nonnegative(),
  totalActiveLiabilityEur: z.number().nonnegative(),
});
export type AdminDashboardLiabilities = z.infer<typeof adminDashboardLiabilitiesSchema>;

export const adminDashboardPeriodComparisonSchema = z.object({
  label: z.string(),
  currentEur: z.number(),
  previousEur: z.number(),
  deltaPct: z.number().nullable(),
  currentPhysicalEur: z.number(),
  previousNormalizedEur: z.number().nullable(),
  normalizedDiffEur: z.number().nullable(),
  currentShiftHours: z.number(),
  previousShiftHours: z.number(),
  shiftHoursDeltaPct: z.number().nullable(),
  currentEurPerHour: z.number().nullable(),
  previousEurPerHour: z.number().nullable(),
  eurPerHourDeltaPct: z.number().nullable(),
  projectedEur: z.number().nullable(),
  elapsedDays: z.number().int().positive(),
  totalDays: z.number().int().positive(),
});
export type AdminDashboardPeriodComparison = z.infer<typeof adminDashboardPeriodComparisonSchema>;

export const adminDashboardAlertsSchema = z.object({
  bookingOnlineEnabled: z.boolean(),
  pendingHolidaysCount: z.number().int().nonnegative(),
  pendingProductOrdersCount: z.number().int().nonnegative(),
  highCashThresholdEur: z.number().positive(),
  highCashCentersCount: z.number().int().nonnegative(),
});
export type AdminDashboardAlerts = z.infer<typeof adminDashboardAlertsSchema>;

export const adminDashboardOverviewResponseSchema = z.object({
  generatedAt: z.number(),
  todayDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  currentYear: z.number().int(),
  currentQuarter: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  alerts: adminDashboardAlertsSchema,
  pendingHolidays: z.array(adminClosureItemSchema),
  today: adminDashboardTodaySchema,
  upcomingAbsences: z.array(adminDashboardAbsenceItemSchema),
  cashDrawers: z.object({
    totalDrawerCashEur: z.number(),
    centers: z.array(adminDashboardCashDrawerCenterSchema),
  }),
  quarterlyVat: z.object({
    year: z.number().int(),
    totalVatPayableEur: z.number(),
    quarters: z.array(adminDashboardQuarterVatSchema),
  }),
  liabilities: adminDashboardLiabilitiesSchema,
  comparisons: z.object({
    month: adminDashboardPeriodComparisonSchema,
    quarter: adminDashboardPeriodComparisonSchema,
    year: adminDashboardPeriodComparisonSchema,
  }),
});
export type AdminDashboardOverviewResponse = z.infer<typeof adminDashboardOverviewResponseSchema>;
