import { z } from "zod";
import { mongoIdSchema } from "./primitives.js";

export const newsletterStatusSchema = z.enum(["pending", "subscribed", "unsubscribed"]);
export type NewsletterStatus = z.infer<typeof newsletterStatusSchema>;

export const newsletterSourceSchema = z.enum(["footer", "newsletter-page", "account-profile"]);
export type NewsletterSource = z.infer<typeof newsletterSourceSchema>;

export const newsletterLocaleSchema = z.enum(["es", "en"]);
export type NewsletterLocale = z.infer<typeof newsletterLocaleSchema>;

/** Document schema for the `newsletter_subscribers` collection. */
export const newsletterSubscriberDocSchema = z.object({
  _id: mongoIdSchema,
  email: z.string().email(),
  status: newsletterStatusSchema,
  locale: newsletterLocaleSchema,
  source: newsletterSourceSchema,
  legacyUserId: mongoIdSchema.nullable().optional(),
  consentedAt: z.number().nullable().optional(),
  unsubscribedAt: z.number().nullable().optional(),
  createdAt: z.number(),
  updatedAt: z.number(),
});
export type NewsletterSubscriberDoc = z.infer<typeof newsletterSubscriberDocSchema>;

export const newsletterSubscribeInputSchema = z.object({
  email: z.string().trim().email().max(160),
  locale: newsletterLocaleSchema.default("es"),
  source: z.enum(["footer", "newsletter-page"]).default("footer"),
});
export type NewsletterSubscribeInput = z.infer<typeof newsletterSubscribeInputSchema>;

export const newsletterSubscribeResponseSchema = z.object({
  status: z.enum(["subscribed", "pending_confirmation"]),
});
export type NewsletterSubscribeResponse = z.infer<typeof newsletterSubscribeResponseSchema>;

export const newsletterTokenInputSchema = z.object({
  token: z.string().trim().min(10).max(1024),
});
export type NewsletterTokenInput = z.infer<typeof newsletterTokenInputSchema>;

export const newsletterConfirmResponseSchema = z.object({
  status: z.literal("subscribed"),
  email: z.string().email(),
});
export type NewsletterConfirmResponse = z.infer<typeof newsletterConfirmResponseSchema>;

export const newsletterRequestUnsubscribeInputSchema = z.object({
  email: z.string().trim().email().max(160),
  locale: newsletterLocaleSchema.default("es"),
});
export type NewsletterRequestUnsubscribeInput = z.infer<
  typeof newsletterRequestUnsubscribeInputSchema
>;

export const newsletterRequestUnsubscribeResponseSchema = z.object({
  status: z.enum(["unsubscribed", "confirmation_sent"]),
});
export type NewsletterRequestUnsubscribeResponse = z.infer<
  typeof newsletterRequestUnsubscribeResponseSchema
>;

export const newsletterUnsubscribeTokenResponseSchema = z.object({
  status: z.literal("unsubscribed"),
  email: z.string().email(),
});
export type NewsletterUnsubscribeTokenResponse = z.infer<
  typeof newsletterUnsubscribeTokenResponseSchema
>;

export const newsletterMyStatusResponseSchema = z.object({
  subscribed: z.boolean(),
  email: z.string().email(),
});
export type NewsletterMyStatusResponse = z.infer<typeof newsletterMyStatusResponseSchema>;

// ── Admin Newsletter Campaigns & Queue ───────────────────────────────────────

export const newsletterAudienceSegmentSchema = z.enum(["all", "center", "vip", "at_risk"]);
export type NewsletterAudienceSegment = z.infer<typeof newsletterAudienceSegmentSchema>;

export const newsletterCampaignStatusSchema = z.enum([
  "scheduled",
  "sending",
  "sent",
  "cancelled",
  "failed",
]);
export type NewsletterCampaignStatus = z.infer<typeof newsletterCampaignStatusSchema>;

export const newsletterAudienceFilterSchema = z.object({
  segment: newsletterAudienceSegmentSchema.default("all"),
  centerIndex: z.number().int().min(0).optional(),
});
export type NewsletterAudienceFilter = z.infer<typeof newsletterAudienceFilterSchema>;

export const newsletterAudienceEstimateOutputSchema = z.object({
  totalRecipients: z.number().int().nonnegative(),
  dailyLimit: z.number().int().positive(),
  estimatedDays: z.number().int().nonnegative(),
  provider: z.enum(["brevo", "smtp"]),
});
export type NewsletterAudienceEstimateOutput = z.infer<
  typeof newsletterAudienceEstimateOutputSchema
>;

export const createNewsletterCampaignInputSchema = z.object({
  subject: z.string().trim().min(2, "El asunto es obligatorio").max(160),
  headline: z.string().trim().min(2, "El titular es obligatorio").max(200),
  body: z.string().trim().min(5, "El contenido es obligatorio").max(12_000),
  imageUrl: z
    .string()
    .trim()
    .url("URL de imagen no válida")
    .or(z.literal(""))
    .optional()
    .default(""),
  ctaLabel: z.string().trim().max(80).optional().default(""),
  ctaUrl: z.string().trim().url("URL de botón no válida").or(z.literal("")).optional().default(""),
  audience: newsletterAudienceFilterSchema.default({ segment: "all" }),
  /** ISO date YYYY-MM-DD (Europe/Madrid) from which the daily 08:00 queue may send. */
  sendFromDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida (YYYY-MM-DD)"),
});
export type CreateNewsletterCampaignInput = z.infer<typeof createNewsletterCampaignInputSchema>;

export const sendTestNewsletterInputSchema = z.object({
  toEmail: z.string().trim().email("Email de prueba no válido"),
  subject: z.string().trim().min(2).max(160),
  headline: z.string().trim().min(2).max(200),
  body: z.string().trim().min(5).max(12_000),
  imageUrl: z.string().trim().url().or(z.literal("")).optional().default(""),
  ctaLabel: z.string().trim().max(80).optional().default(""),
  ctaUrl: z.string().trim().url().or(z.literal("")).optional().default(""),
});
export type SendTestNewsletterInput = z.infer<typeof sendTestNewsletterInputSchema>;

export const adminNewsletterCampaignItemSchema = z.object({
  id: z.string().min(1),
  subject: z.string(),
  headline: z.string(),
  body: z.string(),
  imageUrl: z.string(),
  ctaLabel: z.string(),
  ctaUrl: z.string(),
  audience: newsletterAudienceFilterSchema,
  status: newsletterCampaignStatusSchema,
  sendFromDate: z.string(),
  totalRecipients: z.number().int().nonnegative(),
  sentCount: z.number().int().nonnegative(),
  failedCount: z.number().int().nonnegative(),
  provider: z.enum(["brevo", "smtp"]).nullable(),
  createdBy: z.string(),
  createdAtMs: z.number(),
  lastBatchAtMs: z.number().nullable(),
  completedAtMs: z.number().nullable(),
  lastError: z.string().nullable(),
});
export type AdminNewsletterCampaignItem = z.infer<typeof adminNewsletterCampaignItemSchema>;

export const listAdminNewsletterCampaignsOutputSchema = z.object({
  campaigns: z.array(adminNewsletterCampaignItemSchema),
  dailyLimit: z.number().int().positive(),
  provider: z.enum(["brevo", "smtp"]),
});
export type ListAdminNewsletterCampaignsOutput = z.infer<
  typeof listAdminNewsletterCampaignsOutputSchema
>;

export const cancelNewsletterCampaignInputSchema = z.object({
  id: z.string().trim().min(1),
});
export type CancelNewsletterCampaignInput = z.infer<typeof cancelNewsletterCampaignInputSchema>;
