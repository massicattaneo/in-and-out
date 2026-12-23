import { z } from "zod";
import { mongoIdSchema } from "./primitives.js";

/** Document schema for the `reviews` collection. */
export const reviewDocSchema = z.object({
  _id: mongoIdSchema,
  created: z.number(),
  description: z.string(),
  lang: z.string().min(1),
  name: z.string(),
  rate: z.number(),
  userId: z.string().min(1),
  bookingId: z.string().optional(),
});
export type ReviewDoc = z.infer<typeof reviewDocSchema>;

/** Public-facing customer comment/review DTO (omits internal `userId`). */
export const publicReviewSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  rate: z.number().int().min(0).max(5),
  description: z.string(),
  created: z.number(),
  lang: z.string().min(1),
});
export type PublicReview = z.infer<typeof publicReviewSchema>;

/** Pagination input for public comments/reviews listing. */
export const reviewsPageInputSchema = z.object({
  offset: z.number().int().min(0).default(0),
  limit: z.number().int().min(1).max(50).default(12),
});
export type ReviewsPageInput = z.infer<typeof reviewsPageInputSchema>;

/** Paginated public comments/reviews response with aggregate rating stats. */
export const reviewsPageSchema = z.object({
  items: z.array(publicReviewSchema),
  total: z.number().int().nonnegative(),
  ratedCount: z.number().int().nonnegative(),
  averageRating: z.number(),
  nextOffset: z.number().int().nonnegative().nullable(),
});
export type ReviewsPage = z.infer<typeof reviewsPageSchema>;

/** Completed past appointment awaiting optional customer review feedback. */
export const pendingAppointmentFeedbackSchema = z.object({
  bookingId: z.string().min(1),
  summary: z.string(),
  start: z.number(),
  end: z.number(),
  centerLabel: z.string().nullable(),
  workerName: z.string().nullable(),
});
export type PendingAppointmentFeedback = z.infer<typeof pendingAppointmentFeedbackSchema>;

/** Input payload for submitting a customer review (voluntary or linked to a completed appointment). */
export const submitReviewInputSchema = z.object({
  bookingId: z.string().trim().min(1).optional(),
  rate: z.number().int().min(1).max(5),
  description: z.string().trim().min(3).max(2000),
  lang: z.enum(["es", "en"]).optional(),
});
export type SubmitReviewInput = z.infer<typeof submitReviewInputSchema>;

/** Input payload for dismissing a post-appointment feedback prompt. */
export const dismissFeedbackInputSchema = z.object({
  bookingId: z.string().trim().min(1),
});
export type DismissFeedbackInput = z.infer<typeof dismissFeedbackInputSchema>;
