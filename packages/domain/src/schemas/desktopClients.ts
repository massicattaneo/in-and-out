import { z } from "zod";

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
