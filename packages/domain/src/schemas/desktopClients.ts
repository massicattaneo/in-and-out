import { z } from "zod";
import { mongoIdSchema } from "./primitives.js";

export const DESKTOP_BUY_EXPIRATION_MS = 365 * 24 * 60 * 60 * 1000;
export const DESKTOP_BUY_EXPIRATION_LABEL = "1 año";
export const DESKTOP_REACTIVATE_EXPIRED_CODE = "carmenmaxi";
export const DESKTOP_REACTIVATE_SESSION_CODE = "carmen";

export const desktopClientSummarySchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  surname: z.string(),
  tel: z.string(),
  email: z.string(),
  emailBounced: z.boolean().optional(),
  emailBounceReason: z.string().nullable().optional(),
  user: z.string(),
});
export type DesktopClientSummary = z.infer<typeof desktopClientSummarySchema>;

export const desktopClientsPageInputSchema = z.object({
  offset: z.number().int().nonnegative().default(0),
  limit: z.number().int().min(1).max(200).default(50),
  search: z.string().trim().max(120).optional(),
});
export type DesktopClientsPageInput = z.infer<typeof desktopClientsPageInputSchema>;

export const desktopClientsPageSchema = z.object({
  items: z.array(desktopClientSummarySchema),
  total: z.number().int().nonnegative(),
  nextOffset: z.number().int().positive().nullable(),
});
export type DesktopClientsPage = z.infer<typeof desktopClientsPageSchema>;

export const desktopClientDetailInputSchema = z.object({
  id: z.string().trim().min(1),
});
export type DesktopClientDetailInput = z.infer<typeof desktopClientDetailInputSchema>;

const desktopClientProfileFieldsShape = {
  name: z.string().trim().min(1).max(120),
  surname: z.string().trim().max(120).default(""),
  tel: z.string().trim().max(40).default(""),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(160)
    .refine((value) => value === "" || z.string().email().safeParse(value).success, {
      message: "Email inválido",
    })
    .default(""),
  notes: z.string().trim().max(4000).default(""),
  wantsNewsletter: z.boolean(),
};

export const desktopClientCreateInputSchema = z.object({
  ...desktopClientProfileFieldsShape,
  wantsNewsletter: z.boolean().default(true),
});
export type DesktopClientCreateInput = z.infer<typeof desktopClientCreateInputSchema>;

export const desktopClientUpdateInputSchema = z.object({
  id: z.string().trim().min(1),
  ...desktopClientProfileFieldsShape,
});
export type DesktopClientUpdateInput = z.infer<typeof desktopClientUpdateInputSchema>;

export const desktopClientDeleteInputSchema = z.object({
  id: mongoIdSchema,
});
export type DesktopClientDeleteInput = z.infer<typeof desktopClientDeleteInputSchema>;

export const desktopClientLoyaltyTierSchema = z.enum(["vip", "frequent", "regular", "new"]);
export type DesktopClientLoyaltyTier = z.infer<typeof desktopClientLoyaltyTierSchema>;

/** Non-monetary client statistics summary safe to display in center reception UI. */
export const desktopClientStatsSummarySchema = z.object({
  tier: desktopClientLoyaltyTierSchema.nullable(),
  atRisk: z.boolean(),
  firstVisited: z.number().nullable(),
  visitsCount: z.number().int().nonnegative(),
  visitsCountYear: z.number().int().nonnegative(),
  avgDaysBetweenVisits: z.number().nullable(),
  favoriteCenterLabel: z.string().nullable(),
  favoriteWorkerName: z.string().nullable(),
  lastWorkerName: z.string().nullable(),
  favoriteTreatmentTitle: z.string().nullable(),
});
export type DesktopClientStatsSummary = z.infer<typeof desktopClientStatsSummarySchema>;

export const desktopClientDetailSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  surname: z.string(),
  tel: z.string(),
  email: z.string(),
  emailBounced: z.boolean().optional(),
  emailBounceReason: z.string().nullable().optional(),
  user: z.string(),
  notes: z.string(),
  wantsNewsletter: z.boolean(),
  inactive: z.boolean(),
  created: z.number().nullable(),
  lastVisited: z.number().nullable(),
  lastVisitedCenterLabel: z.string().nullable(),
  lastActionOnline: z.number().nullable(),
  canRequestReview: z.boolean().optional(),
  reviewCenterId: z.string().nullable().optional(),
  stats: desktopClientStatsSummarySchema.optional(),
});
export type DesktopClientDetail = z.infer<typeof desktopClientDetailSchema>;

export const DESKTOP_AT_RISK_RANGES = ["all", "60-90", "90-120", "120-150", "150-180"] as const;
export const desktopAtRiskRangeSchema = z.enum(DESKTOP_AT_RISK_RANGES);
export type DesktopAtRiskRange = z.infer<typeof desktopAtRiskRangeSchema>;

export const desktopAtRiskClientsInputSchema = z.object({
  range: desktopAtRiskRangeSchema.optional().default("all"),
});
export type DesktopAtRiskClientsInput = z.infer<typeof desktopAtRiskClientsInputSchema>;

export const desktopAtRiskRangeCountsSchema = z.object({
  all: z.number().int().nonnegative(),
  "60-90": z.number().int().nonnegative(),
  "90-120": z.number().int().nonnegative(),
  "120-150": z.number().int().nonnegative(),
  "150-180": z.number().int().nonnegative(),
});
export type DesktopAtRiskRangeCounts = z.infer<typeof desktopAtRiskRangeCountsSchema>;

export const desktopAtRiskClientSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  surname: z.string(),
  tel: z.string(),
  email: z.string(),
  emailBounced: z.boolean().optional(),
  wantsNewsletter: z.boolean().optional(),
  visitsCountYear: z.number().int().nonnegative(),
  lastVisitMs: z.number(),
  daysSinceLastVisit: z.number().int().nonnegative(),
  centerLabel: z.string().nullable(),
});
export type DesktopAtRiskClient = z.infer<typeof desktopAtRiskClientSchema>;

export const desktopAtRiskClientsResponseSchema = z.object({
  total: z.number().int().nonnegative(),
  counts: desktopAtRiskRangeCountsSchema,
  items: z.array(desktopAtRiskClientSchema),
});
export type DesktopAtRiskClientsResponse = z.infer<typeof desktopAtRiskClientsResponseSchema>;

export const desktopTodayCenterBadgeSchema = z.object({
  id: z.string().min(1),
  index: z.number(),
  label: z.string().min(1),
  color: z.string(),
  totalRooms: z.number().int().nonnegative().optional(),
});
export type DesktopTodayCenterBadge = z.infer<typeof desktopTodayCenterBadgeSchema>;

export const desktopTodayBookingSchema = z.object({
  id: z.string().min(1),
  start: z.number(),
  end: z.number(),
  timeLabel: z.string(),
  endTimeLabel: z.string(),
  processId: z.number(),
  workerId: z.string(),
  workerLabel: z.string(),
  centerId: z.string(),
  centerLabel: z.string(),
  centerColor: z.string(),
  clientId: z.string().nullable(),
  clientName: z.string(),
  clientSurname: z.string(),
  clientTel: z.string(),
  description: z.string(),
  hasBlockedWith: z.boolean(),
  usesRoom: z.boolean().optional(),
  treatments: z.array(z.string()).optional(),
  isPaid: z.boolean().optional(),
  paidVia: z.enum(["cash", "bonus", "clientCash"]).nullable().optional(),
  paidHint: z.string().nullable().optional(),
});
export type DesktopTodayBooking = z.infer<typeof desktopTodayBookingSchema>;

export const desktopTodayBookingsResponseSchema = z.object({
  centers: z.array(desktopTodayCenterBadgeSchema),
  bookings: z.array(desktopTodayBookingSchema),
});
export type DesktopTodayBookingsResponse = z.infer<typeof desktopTodayBookingsResponseSchema>;

export * from "./desktopClientWorkspace.js";
export * from "./desktopClientSales.js";
