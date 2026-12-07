import { z } from "zod";

export const desktopPermissionsSchema = z.object({
  pages: z.array(z.string()),
  centers: z.array(z.string()),
});
export type DesktopPermissions = z.infer<typeof desktopPermissionsSchema>;

/** Legacy-compatible admin levels: 0 = center terminal, 1 = worker, 2 = super admin. */
export const desktopAdminLevelSchema = z.union([z.literal(0), z.literal(1), z.literal(2)]);
export type DesktopAdminLevel = z.infer<typeof desktopAdminLevelSchema>;

export const DESKTOP_ACTOR_KINDS = ["center", "worker", "admin"] as const;
export const desktopActorKindSchema = z.enum(DESKTOP_ACTOR_KINDS);
export type DesktopActorKind = z.infer<typeof desktopActorKindSchema>;

/** Maps legacy numeric `adminLevel` to a semantic desktop actor kind. */
export function resolveDesktopActorKind(adminLevel: DesktopAdminLevel): DesktopActorKind {
  if (adminLevel === 2) return "admin";
  if (adminLevel === 0) return "center";
  return "worker";
}

/** Builds the canonical unique actor identifier embedded in desktop session tokens. */
export function formatDesktopSubject(kind: DesktopActorKind, id: string): string {
  return `${kind}:${id.trim()}`;
}

export const desktopUserSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  kind: desktopActorKindSchema,
  subject: z.string().min(1),
  adminLevel: desktopAdminLevelSchema,
  permissions: desktopPermissionsSchema,
  otp: z.array(z.string().email()).min(1),
});
export type DesktopUser = z.infer<typeof desktopUserSchema>;

export const desktopAuthMeResponseSchema = z.object({
  authenticated: z.boolean(),
  user: desktopUserSchema.nullable(),
});
export type DesktopAuthMeResponse = z.infer<typeof desktopAuthMeResponseSchema>;

export const desktopRequestOtpInputSchema = z.object({
  userId: z.string().trim().min(1),
});
export type DesktopRequestOtpInput = z.infer<typeof desktopRequestOtpInputSchema>;

export const desktopRequestOtpResponseSchema = z.object({
  sent: z.literal(true),
  userId: z.string().min(1),
});
export type DesktopRequestOtpResponse = z.infer<typeof desktopRequestOtpResponseSchema>;

export const desktopVerifyOtpInputSchema = z.object({
  userId: z.string().trim().min(1),
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Expected 6-digit OTP code"),
});
export type DesktopVerifyOtpInput = z.infer<typeof desktopVerifyOtpInputSchema>;

export const desktopVerifyOtpResponseSchema = z.object({
  token: z.string().min(1),
  user: desktopUserSchema,
});
export type DesktopVerifyOtpResponse = z.infer<typeof desktopVerifyOtpResponseSchema>;

export const desktopLogoutResponseSchema = z.object({
  loggedOut: z.literal(true),
});
export type DesktopLogoutResponse = z.infer<typeof desktopLogoutResponseSchema>;
