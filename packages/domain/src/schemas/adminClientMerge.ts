import { z } from "zod";

/** Lightweight client summary shown in the client merge picker and duplicate finder. */
export const adminMergeClientCandidateSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  surname: z.string(),
  email: z.string(),
  tel: z.string(),
  active: z.boolean(),
  created: z.number().nullable(),
  lastVisited: z.number().nullable(),
  notes: z.string(),
  visitsCount: z.number().int().nonnegative(),
  activeOnlineSessionsCount: z.number().int().nonnegative().default(0),
  lastOnlineSessionAt: z.number().nullable().default(null),
});
export type AdminMergeClientCandidate = z.infer<typeof adminMergeClientCandidateSchema>;

/** Input for searching active clients by name, email, phone, or ID. */
export const adminSearchMergeClientsInputSchema = z.object({
  query: z.string().trim().min(1).max(120),
  limit: z.number().int().min(1).max(50).default(20),
});
export type AdminSearchMergeClientsInput = z.infer<typeof adminSearchMergeClientsInputSchema>;

/** Group of potentially duplicate active clients detected by email, phone, or full name. */
export const adminDuplicateClientGroupSchema = z.object({
  reason: z.enum(["email", "phone", "name"]),
  matchKey: z.string(),
  clients: z.array(adminMergeClientCandidateSchema),
});
export type AdminDuplicateClientGroup = z.infer<typeof adminDuplicateClientGroupSchema>;

/** Mode for scanning duplicate clients (`email_only` matches active email => email excluding `_email`). */
export const adminDuplicateScanModeSchema = z.enum(["all", "email_only"]);
export type AdminDuplicateScanMode = z.infer<typeof adminDuplicateScanModeSchema>;

/** Input for the on-demand duplicate client scanner (`settings.findDuplicateClients`). */
export const adminFindDuplicateClientsInputSchema = z.object({
  mode: adminDuplicateScanModeSchema.default("all"),
  maxGroups: z.number().int().min(1).max(500).optional(),
});
export type AdminFindDuplicateClientsInput = z.infer<typeof adminFindDuplicateClientsInputSchema>;

/** Output of the on-demand duplicate client scanner (`settings.findDuplicateClients`). */
export const adminFindDuplicateClientsOutputSchema = z.object({
  mode: adminDuplicateScanModeSchema,
  groups: z.array(adminDuplicateClientGroupSchema),
  totalGroups: z.number().int().nonnegative(),
});
export type AdminFindDuplicateClientsOutput = z.infer<typeof adminFindDuplicateClientsOutputSchema>;

/** Target primary client ID and one or more duplicate client IDs to merge into it (N -> 1). */
export const adminClientMergeIdsInputSchema = z.object({
  maintainId: z.string().trim().min(1),
  mergeIds: z.array(z.string().trim().min(1)).min(1).max(100),
});
export type AdminClientMergeIdsInput = z.infer<typeof adminClientMergeIdsInputSchema>;

/** Counts of related documents transferred and online sessions consolidated during a merge. */
export const adminClientMergeImpactCountsSchema = z.object({
  bookings: z.number().int().nonnegative(),
  cash: z.number().int().nonnegative(),
  bonus: z.number().int().nonnegative(),
  orders: z.number().int().nonnegative(),
  communications: z.number().int().nonnegative(),
  reviews: z.number().int().nonnegative(),
  authUsers: z.number().int().nonnegative(),
  activeSessionsKept: z.number().int().nonnegative(),
  activeSessionsRevoked: z.number().int().nonnegative(),
  totalRecords: z.number().int().nonnegative(),
});
export type AdminClientMergeImpactCounts = z.infer<typeof adminClientMergeImpactCountsSchema>;

/** Resulting merged client profile summary shown in preview and completion feedback. */
export const adminMergedClientProfileSchema = z.object({
  name: z.string(),
  surname: z.string(),
  email: z.string(),
  tel: z.string(),
  notes: z.string(),
  active: z.boolean(),
  created: z.number().nullable(),
  lastVisited: z.number().nullable(),
});
export type AdminMergedClientProfile = z.infer<typeof adminMergedClientProfileSchema>;

/** Dry-run preview output before executing a 2-client or multi-client merge (`N -> 1`). */
export const adminClientMergePreviewOutputSchema = z.object({
  maintain: adminMergeClientCandidateSchema,
  merges: z.array(adminMergeClientCandidateSchema),
  resultingProfile: adminMergedClientProfileSchema,
  impact: adminClientMergeImpactCountsSchema,
  warnings: z.array(z.string()),
});
export type AdminClientMergePreviewOutput = z.infer<typeof adminClientMergePreviewOutputSchema>;

/** Execution result returned after merging one or more duplicate clients into a primary client. */
export const adminClientMergeExecuteOutputSchema = z.object({
  maintainedId: z.string().min(1),
  mergedIds: z.array(z.string().min(1)),
  transferred: adminClientMergeImpactCountsSchema,
  statsRecomputed: z.boolean(),
  resultingProfile: adminMergedClientProfileSchema,
});
export type AdminClientMergeExecuteOutput = z.infer<typeof adminClientMergeExecuteOutputSchema>;
