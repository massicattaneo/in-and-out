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
  user: z.string(),
  notes: z.string(),
  wantsNewsletter: z.boolean(),
  inactive: z.boolean(),
  created: z.number().nullable(),
  lastVisited: z.number().nullable(),
  lastVisitedCenterLabel: z.string().nullable(),
  lastActionOnline: z.number().nullable(),
  stats: desktopClientStatsSummarySchema.optional(),
});
export type DesktopClientDetail = z.infer<typeof desktopClientDetailSchema>;

export const desktopTodayCenterBadgeSchema = z.object({
  id: z.string().min(1),
  index: z.number(),
  label: z.string().min(1),
  color: z.string(),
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
});
export type DesktopTodayBooking = z.infer<typeof desktopTodayBookingSchema>;

export const desktopTodayBookingsResponseSchema = z.object({
  centers: z.array(desktopTodayCenterBadgeSchema),
  bookings: z.array(desktopTodayBookingSchema),
});
export type DesktopTodayBookingsResponse = z.infer<typeof desktopTodayBookingsResponseSchema>;

export * from "./desktopClientWorkspace.js";
export * from "./desktopClientSales.js";
