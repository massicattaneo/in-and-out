import { z } from "zod";

export const adminClientPortfolioSortSchema = z.enum([
  "totalSpentYear",
  "totalSpent",
  "visitsCountYear",
  "visitsCount",
  "lastVisited",
  "avgDaysBetweenVisits",
]);
export type AdminClientPortfolioSort = z.infer<typeof adminClientPortfolioSortSchema>;

export const adminClientPortfolioInputSchema = z
  .object({
    search: z.string().trim().max(120).optional(),
    sortBy: adminClientPortfolioSortSchema.optional().default("totalSpentYear"),
    centerIndex: z.number().int().min(0).optional(),
    limit: z.number().int().min(10).max(200).optional().default(80),
  })
  .optional();
export type AdminClientPortfolioInput = z.infer<typeof adminClientPortfolioInputSchema>;

export const adminClientPortfolioRowSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  surname: z.string(),
  email: z.string(),
  tel: z.string(),
  wantsNewsletter: z.boolean(),
  firstVisited: z.number().nullable(),
  lastVisited: z.number().nullable(),
  visitsCount: z.number().int().nonnegative(),
  visitsCountYear: z.number().int().nonnegative(),
  avgDaysBetweenVisits: z.number().nullable(),
  totalSpent: z.number(),
  totalSpentYear: z.number(),
  favoriteCenterLabel: z.string().nullable(),
  favoriteWorkerName: z.string().nullable(),
  lastWorkerName: z.string().nullable(),
  favoriteTreatmentTitle: z.string().nullable(),
  statsUpdatedAt: z.number().nullable(),
});
export type AdminClientPortfolioRow = z.infer<typeof adminClientPortfolioRowSchema>;

export const adminClientPortfolioOutputSchema = z.object({
  summary: z.object({
    totalClients: z.number().int().nonnegative(),
    withStatsCount: z.number().int().nonnegative(),
    newsletterSubscribedCount: z.number().int().nonnegative(),
    avgTotalSpent: z.number(),
    avgYearlySpent: z.number(),
    avgDaysBetweenVisits: z.number().nullable(),
    avgVisitsYear: z.number(),
  }),
  rows: z.array(adminClientPortfolioRowSchema),
});
export type AdminClientPortfolioOutput = z.infer<typeof adminClientPortfolioOutputSchema>;
