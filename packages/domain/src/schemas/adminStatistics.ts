import { z } from "zod";
import { legacyCenterIdSchema } from "./primitives.js";

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const adminStatisticsOverviewInputSchema = z
  .object({
    fromDate: z.string().regex(isoDateRegex, "Formato de fecha inválido (YYYY-MM-DD)"),
    toDate: z.string().regex(isoDateRegex, "Formato de fecha inválido (YYYY-MM-DD)"),
    centerId: legacyCenterIdSchema.optional(),
    workerId: z.string().trim().min(1).optional(),
  })
  .refine((value) => value.fromDate <= value.toDate, {
    message: "La fecha inicial no puede ser posterior a la final",
    path: ["toDate"],
  });
export type AdminStatisticsOverviewInput = z.infer<typeof adminStatisticsOverviewInputSchema>;

export const adminDemandHeatmapInputSchema = z
  .object({
    fromDate: z.string().regex(isoDateRegex, "Formato de fecha inválido (YYYY-MM-DD)"),
    toDate: z.string().regex(isoDateRegex, "Formato de fecha inválido (YYYY-MM-DD)"),
    centerId: legacyCenterIdSchema.optional(),
    workerIds: z.array(z.string().trim().min(1)).max(50).optional(),
    treatmentIds: z.array(z.string().trim().min(1)).max(100).optional(),
  })
  .refine((value) => value.fromDate <= value.toDate, {
    message: "La fecha inicial no puede ser posterior a la final",
    path: ["toDate"],
  });
export type AdminDemandHeatmapInput = z.infer<typeof adminDemandHeatmapInputSchema>;

export const adminStatisticsFilterOptionCenterSchema = z.object({
  id: legacyCenterIdSchema,
  index: z.number(),
  label: z.string(),
  isPhysical: z.boolean(),
});

export const adminStatisticsFilterOptionWorkerSchema = z.object({
  id: z.string(),
  index: z.number(),
  label: z.string(),
  fullName: z.string(),
});

export const adminStatisticsFilterOptionTreatmentSchema = z.object({
  id: z.string(),
  title: z.string(),
  type: z.string(),
});

export const adminStatisticsKpisSchema = z.object({
  revenueEur: z.number(),
  previousRevenueEur: z.number(),
  revenueDeltaPct: z.number().nullable(),
  physicalRevenueEur: z.number(),
  previousPhysicalRevenueEur: z.number(),
  previousNormalizedPhysicalRevenueEur: z.number().nullable(),
  normalizedRevenueDiffEur: z.number().nullable(),
  avgTicketEur: z.number(),
  previousAvgTicketEur: z.number(),
  avgTicketDeltaPct: z.number().nullable(),
  appointmentsCount: z.number().int(),
  previousAppointmentsCount: z.number().int(),
  appointmentsDeltaPct: z.number().nullable(),
  bookedHours: z.number(),
  previousBookedHours: z.number(),
  teamShiftHours: z.number(),
  previousTeamShiftHours: z.number(),
  teamShiftHoursDeltaPct: z.number().nullable(),
  revenuePerShiftHourEur: z.number().nullable(),
  previousRevenuePerShiftHourEur: z.number().nullable(),
  revenuePerShiftHourDeltaPct: z.number().nullable(),
  appointmentsPerShiftHour: z.number().nullable(),
  previousAppointmentsPerShiftHour: z.number().nullable(),
  appointmentsPerShiftHourDeltaPct: z.number().nullable(),
  occupancyRatePct: z.number().nullable(),
  previousOccupancyRatePct: z.number().nullable(),
  occupancyDeltaPts: z.number().nullable(),
  onlineBookingRatePct: z.number(),
  previousOnlineBookingRatePct: z.number().nullable(),
  uniqueClients: z.number().int(),
  previousUniqueClients: z.number().int(),
  uniqueClientsDeltaPct: z.number().nullable(),
  newClientsCount: z.number().int(),
  returningClientRatePct: z.number(),
  avgLeadTimeDays: z.number().nullable(),
  salesCount: z.number().int(),
});
export type AdminStatisticsKpis = z.infer<typeof adminStatisticsKpisSchema>;

export const adminStatisticsTimelinePointSchema = z.object({
  key: z.string(),
  label: z.string(),
  revenueEur: z.number(),
  appointmentsCount: z.number().int(),
  salesCount: z.number().int(),
  avgTicketEur: z.number(),
});
export type AdminStatisticsTimelinePoint = z.infer<typeof adminStatisticsTimelinePointSchema>;

export const adminStatisticsPaymentMixItemSchema = z.object({
  method: z.enum(["tarjeta", "efectivo", "online"]),
  label: z.string(),
  amountEur: z.number(),
  sharePct: z.number(),
  count: z.number().int(),
});
export type AdminStatisticsPaymentMixItem = z.infer<typeof adminStatisticsPaymentMixItemSchema>;

export const adminStatisticsCenterBreakdownSchema = z.object({
  centerId: z.string(),
  label: z.string(),
  isPhysical: z.boolean(),
  revenueEur: z.number(),
  sharePct: z.number(),
  appointmentsCount: z.number().int(),
  salesCount: z.number().int(),
  avgTicketEur: z.number(),
  shiftHours: z.number(),
  occupancyRatePct: z.number().nullable(),
  eurPerShiftHour: z.number().nullable(),
});
export type AdminStatisticsCenterBreakdown = z.infer<typeof adminStatisticsCenterBreakdownSchema>;

export const adminStatisticsWorkerRankingRowSchema = z.object({
  workerId: z.string(),
  label: z.string(),
  fullName: z.string(),
  appointmentsCount: z.number().int(),
  bookedHours: z.number(),
  shiftHours: z.number(),
  occupancyRatePct: z.number().nullable(),
  uniqueClients: z.number().int(),
  onlineBookingsCount: z.number().int(),
  onlineBookingRatePct: z.number(),
  estimatedRevenueEur: z.number(),
  avgTicketEur: z.number(),
  eurPerHour: z.number(),
  eurPerShiftHour: z.number().nullable(),
  sharePct: z.number(),
});
export type AdminStatisticsWorkerRankingRow = z.infer<typeof adminStatisticsWorkerRankingRowSchema>;

export const adminStatisticsCategoryItemSchema = z.object({
  type: z.string(),
  appointmentsCount: z.number().int(),
  estimatedRevenueEur: z.number(),
  totalHours: z.number(),
  eurPerHour: z.number(),
  sharePct: z.number(),
});
export type AdminStatisticsCategoryItem = z.infer<typeof adminStatisticsCategoryItemSchema>;

export const adminStatisticsTreatmentRowSchema = z.object({
  id: z.string(),
  title: z.string(),
  type: z.string(),
  price: z.number(),
  durationMin: z.number(),
  count: z.number().int(),
  estimatedRevenueEur: z.number(),
  eurPerHour: z.number(),
  sharePct: z.number(),
});
export type AdminStatisticsTreatmentRow = z.infer<typeof adminStatisticsTreatmentRowSchema>;

export const adminStatisticsCatalogSaleRowSchema = z.object({
  id: z.string(),
  title: z.string(),
  category: z.string(),
  count: z.number().int(),
  estimatedRevenueEur: z.number(),
});
export type AdminStatisticsCatalogSaleRow = z.infer<typeof adminStatisticsCatalogSaleRowSchema>;

export const adminStatisticsClientSegmentSchema = z.object({
  id: z.enum(["vip", "recurrent", "new", "at_risk"]),
  label: z.string(),
  count: z.number().int(),
  sharePct: z.number(),
});

export const adminStatisticsTopClientSchema = z.object({
  clientId: z.string(),
  name: z.string(),
  email: z.string(),
  tel: z.string(),
  visits: z.number().int(),
  spentEur: z.number(),
  avgTicketEur: z.number(),
  lastVisitMs: z.number(),
});
export type AdminStatisticsTopClient = z.infer<typeof adminStatisticsTopClientSchema>;

export const adminStatisticsAtRiskClientSchema = z.object({
  clientId: z.string(),
  name: z.string(),
  email: z.string(),
  tel: z.string(),
  historicalVisits: z.number().int(),
  lastVisitMs: z.number(),
  daysSinceLastVisit: z.number().int(),
});
export type AdminStatisticsAtRiskClient = z.infer<typeof adminStatisticsAtRiskClientSchema>;

export const adminStatisticsOverviewResponseSchema = z.object({
  period: z.object({
    fromDate: z.string(),
    toDate: z.string(),
    previousFromDate: z.string(),
    previousToDate: z.string(),
    granularity: z.enum(["day", "week", "month"]),
  }),
  filters: z.object({
    centers: z.array(adminStatisticsFilterOptionCenterSchema),
    workers: z.array(adminStatisticsFilterOptionWorkerSchema),
    treatments: z.array(adminStatisticsFilterOptionTreatmentSchema),
  }),
  kpis: adminStatisticsKpisSchema,
  timeline: z.array(adminStatisticsTimelinePointSchema),
  paymentMix: z.array(adminStatisticsPaymentMixItemSchema),
  centersBreakdown: z.array(adminStatisticsCenterBreakdownSchema),
  workersRanking: z.array(adminStatisticsWorkerRankingRowSchema),
  categories: z.array(adminStatisticsCategoryItemSchema),
  topTreatments: z.array(adminStatisticsTreatmentRowSchema),
  topProducts: z.array(adminStatisticsCatalogSaleRowSchema),
  topBonuses: z.array(adminStatisticsCatalogSaleRowSchema),
  clients: z.object({
    activeCount: z.number().int(),
    newCount: z.number().int(),
    returningCount: z.number().int(),
    returningRatePct: z.number(),
    avgVisitsPerClient: z.number(),
    segments: z.array(adminStatisticsClientSegmentSchema),
    topClients: z.array(adminStatisticsTopClientSchema),
    atRiskClients: z.array(adminStatisticsAtRiskClientSchema),
  }),
});
export type AdminStatisticsOverviewResponse = z.infer<typeof adminStatisticsOverviewResponseSchema>;

export const adminDemandHeatmapCellSchema = z.object({
  dayOfWeek: z.number().int().min(1).max(7),
  hour: z.number().int().min(0).max(23),
  count: z.number().int(),
  hours: z.number(),
  estimatedRevenueEur: z.number(),
  sharePct: z.number(),
});
export type AdminDemandHeatmapCell = z.infer<typeof adminDemandHeatmapCellSchema>;

export const adminDemandHeatmapSlotInsightSchema = z.object({
  dayOfWeek: z.number().int().min(1).max(7),
  dayLabel: z.string(),
  hour: z.number().int().min(0).max(23),
  count: z.number().int(),
  sharePct: z.number(),
});

export const adminDemandHeatmapDaySummarySchema = z.object({
  dayOfWeek: z.number().int().min(1).max(7),
  dayLabel: z.string(),
  count: z.number().int(),
  hours: z.number(),
  sharePct: z.number(),
});

export const adminDemandHeatmapHourSummarySchema = z.object({
  hour: z.number().int().min(0).max(23),
  count: z.number().int(),
  hours: z.number(),
  sharePct: z.number(),
});

export const adminDemandHeatmapResponseSchema = z.object({
  totalBookings: z.number().int(),
  totalHours: z.number(),
  hours: z.array(z.number().int()),
  cells: z.array(adminDemandHeatmapCellSchema),
  byDay: z.array(adminDemandHeatmapDaySummarySchema),
  byHour: z.array(adminDemandHeatmapHourSummarySchema),
  insights: z.object({
    peakSlot: adminDemandHeatmapSlotInsightSchema.nullable(),
    quietestActiveSlot: adminDemandHeatmapSlotInsightSchema.nullable(),
    busiestDay: adminDemandHeatmapDaySummarySchema.nullable(),
  }),
});
export type AdminDemandHeatmapResponse = z.infer<typeof adminDemandHeatmapResponseSchema>;
