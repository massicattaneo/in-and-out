import { z } from "zod";

export const BEAUTY_CENTER_SLUGS = ["center-1", "center-2", "center-3"] as const;
export const beautyCenterSlugSchema = z.enum(BEAUTY_CENTER_SLUGS);
export type BeautyCenterSlug = z.infer<typeof beautyCenterSlugSchema>;

export const USER_ROLES = ["customer", "worker", "admin"] as const;
export const userRoleSchema = z.enum(USER_ROLES);
export type UserRole = z.infer<typeof userRoleSchema>;

export const CENTER_STAFF_ROLES = ["worker", "admin"] as const;
export const centerStaffRoleSchema = z.enum(CENTER_STAFF_ROLES);
export type CenterStaffRole = z.infer<typeof centerStaffRoleSchema>;

export const beautyCenterSchema = z.object({
  id: z.string().min(1),
  slug: beautyCenterSlugSchema,
  name: z.string().min(1),
  active: z.boolean().default(true),
});
export type BeautyCenter = z.infer<typeof beautyCenterSchema>;

export const centerMembershipSchema = z.object({
  userId: z.string().min(1),
  centerId: z.string().min(1),
  role: centerStaffRoleSchema,
});
export type CenterMembership = z.infer<typeof centerMembershipSchema>;

export function canOperateInCenter(
  memberships: readonly CenterMembership[],
  centerId: string,
): boolean {
  return memberships.some((membership) => membership.centerId === centerId);
}

export * from "./assertNever.js";
export * from "./catalogPaths.js";
export * from "./formatting/numbers.js";
export * from "./formatting/strings.js";
export * from "./formatting/supplierContacts.js";
export * from "./formatting/supplierMatching.js";
export * from "./locale.js";
export * from "./schemas/auth.js";
export * from "./schemas/adminCatalog.js";
export * from "./schemas/adminClientMerge.js";
export * from "./schemas/adminClients.js";
export * from "./schemas/adminClosures.js";
export * from "./schemas/adminDashboard.js";
export * from "./schemas/adminFinance.js";
export * from "./schemas/adminHr.js";
export * from "./schemas/adminMaintenance.js";
export * from "./schemas/adminStatistics.js";
export * from "./schemas/adminStudio.js";
export * from "./schemas/adminWorkerHolidays.js";
export * from "./schemas/adminWorkers.js";
export * from "./schemas/desktopAuth.js";
export * from "./schemas/desktopBills.js";
export * from "./schemas/desktopBookings.js";
export * from "./schemas/desktopCash.js";
export * from "./schemas/desktopClients.js";
export * from "./schemas/desktopCommunications.js";
export * from "./schemas/desktopOrders.js";
export * from "./schemas/careers.js";
export * from "./schemas/catalog.js";
export * from "./schemas/collections.js";
export * from "./schemas/commerce.js";
export * from "./schemas/gallery.js";
export * from "./schemas/newsletter.js";
export * from "./schemas/primitives.js";
export * from "./schemas/scheduling.js";
export * from "./schemas/studio.js";
export * from "./schemas/workerApp.js";
export * from "./orchestrator/getPinoLogger.js";
export * from "./orchestrator/getTrpcLoggerMiddleware.js";
export * from "./orchestrator/unwrapOrThrowTRPC.js";
export * from "./pricing/bonusPricing.js";
export * from "./pricing/cartPricing.js";
export * from "./pricing/clientLoyalty.js";
export * from "./pricing/productVisibility.js";
export * from "./pricing/vatMath.js";
export * from "./scheduling/adminAvailability.js";
export * from "./scheduling/holidays.js";
export * from "./scheduling/shiftSchedule.js";
export * from "./seasonalAnimations.js";
export * from "./security/waf.js";
