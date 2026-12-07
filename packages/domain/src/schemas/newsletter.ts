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
