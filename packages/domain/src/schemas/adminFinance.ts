import { z } from "zod";
import { legacyCenterIdSchema } from "./primitives.js";

export const BBVA_ENTRY_TYPES = [
  "pos-deposit",
  "cash-deposit",
  "stripe-deposit",
  "social-security-payment",
  "tax-payment",
  "salary-payment",
  "wire-payment",
  "credit-card-payment",
  "direct-bank-payment",
  "generic-payment",
  "generic-deposit",
] as const;

export const bbvaEntryTypeSchema = z.enum(BBVA_ENTRY_TYPES);
export type BbvaEntryType = z.infer<typeof bbvaEntryTypeSchema>;

export const BBVA_DEFAULT_EXPENSE_TYPES: readonly BbvaEntryType[] = [
  "credit-card-payment",
  "direct-bank-payment",
  "wire-payment",
  "generic-payment",
];

export const adminFinancePeriodInputSchema = z
  .object({
    fromMs: z.number().int(),
    toMs: z.number().int(),
  })
  .refine((val) => val.fromMs <= val.toMs, {
    message: "fromMs must be less than or equal to toMs",
  });
export type AdminFinancePeriodInput = z.infer<typeof adminFinancePeriodInputSchema>;

export const adminBbvaEntrySchema = z.object({
  id: z.string().min(1),
  date: z.number(),
  description: z.string(),
  amount: z.number(),
  type: bbvaEntryTypeSchema,
  user: legacyCenterIdSchema.nullable(),
});
export type AdminBbvaEntry = z.infer<typeof adminBbvaEntrySchema>;

export const adminBbvaListResponseSchema = z.object({
  items: z.array(adminBbvaEntrySchema),
});
export type AdminBbvaListResponse = z.infer<typeof adminBbvaListResponseSchema>;

export const adminBbvaUploadResponseSchema = z.object({
  total: z.number().int().nonnegative(),
  inserted: z.number().int().nonnegative(),
  skipped: z.number().int().nonnegative(),
});
export type AdminBbvaUploadResponse = z.infer<typeof adminBbvaUploadResponseSchema>;

export const adminBbvaExportInputSchema = z
  .object({
    fromMs: z.number().int(),
    toMs: z.number().int(),
    checkedIds: z.array(z.string()).default([]),
    periodLabel: z.string().trim().max(120).optional(),
  })
  .refine((val) => val.fromMs <= val.toMs, {
    message: "fromMs must be less than or equal to toMs",
  });
export type AdminBbvaExportInput = z.infer<typeof adminBbvaExportInputSchema>;

export const adminQuarterCenterBreakdownSchema = z.object({
  centerId: legacyCenterIdSchema,
  label: z.string(),
  cardEur: z.number(),
  cashEur: z.number(),
  newClientsCount: z.number().int().nonnegative(),
});
export type AdminQuarterCenterBreakdown = z.infer<typeof adminQuarterCenterBreakdownSchema>;

export const adminQuarterPreviewResponseSchema = z.object({
  canPreview: z.boolean(),
  preemittedCount: z.number().int().nonnegative(),
  relatedToUpdateIds: z.array(z.string()),
  relatedToUpdateCount: z.number().int().nonnegative(),
  toEmitCount: z.number().int().nonnegative(),
  toEmitIds: z.array(z.string()),
  allBillsCount: z.number().int().nonnegative(),
  allBillNumbers: z.array(z.string()),
  centersBreakdown: z.array(adminQuarterCenterBreakdownSchema),
  totals: z.object({
    cardEur: z.number(),
    cashEur: z.number(),
    inputsEur: z.number(),
    newClientsCount: z.number().int().nonnegative(),
  }),
  expensesByType: z.object({
    socialSecurityEur: z.number(),
    salariesEur: z.number(),
    taxesEur: z.number(),
    deductibleOutputsEur: z.number(),
  }),
  vatSubjectEur: z.number(),
  vatPayableEur: z.number(),
});
export type AdminQuarterPreviewResponse = z.infer<typeof adminQuarterPreviewResponseSchema>;

export const adminGenerateBillsInputSchema = z.object({
  ids: z.array(z.string().min(1)).min(1),
});
export type AdminGenerateBillsInput = z.infer<typeof adminGenerateBillsInputSchema>;

export const adminGenerateBillsResponseSchema = z.object({
  updatedEntries: z.number().int().nonnegative(),
  generatedBills: z.number().int().nonnegative(),
});
export type AdminGenerateBillsResponse = z.infer<typeof adminGenerateBillsResponseSchema>;

export const adminQuarterBillsPdfInputSchema = z.object({
  billNumbers: z.array(z.string().min(1)).min(1),
  periodLabel: z.string().trim().max(120).optional(),
});
export type AdminQuarterBillsPdfInput = z.infer<typeof adminQuarterBillsPdfInputSchema>;

export const adminBenefitsInputSchema = z
  .object({
    fromMs: z.number().int(),
    toMs: z.number().int(),
    onlyEmitted: z.boolean().default(false),
  })
  .refine((val) => val.fromMs <= val.toMs, {
    message: "fromMs must be less than or equal to toMs",
  });
export type AdminBenefitsInput = z.infer<typeof adminBenefitsInputSchema>;

export const adminBenefitsCenterRowSchema = z.object({
  centerId: legacyCenterIdSchema,
  label: z.string(),
  directRevenueEur: z.number(),
  sharePct: z.number(),
  allocatedOnlineEur: z.number(),
  allocatedExpensesEur: z.number(),
  netProfitEur: z.number(),
});
export type AdminBenefitsCenterRow = z.infer<typeof adminBenefitsCenterRowSchema>;

export const adminBenefitsResponseSchema = z.object({
  centers: z.array(adminBenefitsCenterRowSchema),
  totalPhysicalRevenueEur: z.number(),
  totalOnlineRevenueEur: z.number(),
  totalExpensesEur: z.number(),
  totalNetProfitEur: z.number(),
});
export type AdminBenefitsResponse = z.infer<typeof adminBenefitsResponseSchema>;

export const adminQuarterComparisonInputSchema = z.object({
  year: z.number().int().min(2015).max(2100),
  quarter: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
});
export type AdminQuarterComparisonInput = z.infer<typeof adminQuarterComparisonInputSchema>;

export const adminComparisonCenterRowSchema = z.object({
  centerId: legacyCenterIdSchema,
  label: z.string(),
  currentEur: z.number(),
  previousEur: z.number(),
  deltaEur: z.number(),
  deltaPct: z.number().nullable(),
});
export type AdminComparisonCenterRow = z.infer<typeof adminComparisonCenterRowSchema>;

export const adminComparisonPeriodSchema = z.object({
  title: z.string(),
  rows: z.array(adminComparisonCenterRowSchema),
  totalCurrentEur: z.number(),
  totalPreviousEur: z.number(),
  totalDeltaEur: z.number(),
  totalDeltaPct: z.number().nullable(),
});
export type AdminComparisonPeriod = z.infer<typeof adminComparisonPeriodSchema>;

export const adminQuarterComparisonResponseSchema = z.object({
  year: z.number().int(),
  previousYear: z.number().int(),
  quarter: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  months: z.array(adminComparisonPeriodSchema),
  quarterTotal: adminComparisonPeriodSchema,
});
export type AdminQuarterComparisonResponse = z.infer<typeof adminQuarterComparisonResponseSchema>;


