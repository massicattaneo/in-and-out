import { z } from "zod";
import { bbvaVatProfileSchema } from "./adminFinanceBbva.js";
import { legacyCenterIdSchema } from "./primitives.js";

export * from "./adminFinanceBbva.js";
export * from "./adminSupplierInvoices.js";
export * from "./adminSuppliers.js";

export const adminQuarterCenterBreakdownSchema = z.object({
  centerId: legacyCenterIdSchema,
  label: z.string(),
  cardEur: z.number(),
  cashEur: z.number(),
  newClientsCount: z.number().int().nonnegative(),
});
export type AdminQuarterCenterBreakdown = z.infer<typeof adminQuarterCenterBreakdownSchema>;

export const adminVatProfileBreakdownSchema = z.object({
  profile: bbvaVatProfileSchema,
  count: z.number().int().nonnegative(),
  grossEur: z.number(),
  baseEur: z.number(),
  vatEur: z.number(),
  irpfEur: z.number(),
});
export type AdminVatProfileBreakdown = z.infer<typeof adminVatProfileBreakdownSchema>;

export const adminQuarterVatSummarySchema = z.object({
  repercutido: z.object({
    grossEur: z.number(),
    baseEur: z.number(),
    vatEur: z.number(),
    refundsEur: z.number(),
  }),
  soportado: z.object({
    totalGrossEur: z.number(),
    totalBaseEur: z.number(),
    totalVatEur: z.number(),
    verifiedVatEur: z.number(),
    estimatedVatEur: z.number(),
    byProfile: z.array(adminVatProfileBreakdownSchema),
  }),
  intraEuIsp: z.object({
    count: z.number().int().nonnegative(),
    baseEur: z.number(),
    vatEur: z.number(),
  }),
  carryOverCreditEur: z.number(),
  netVatPayableEur: z.number(),
  isCredit: z.boolean(),
  coverage: z.object({
    totalExpensesCount: z.number().int().nonnegative(),
    verifiedCount: z.number().int().nonnegative(),
    invoiceLinkedCount: z.number().int().nonnegative(),
    ruleMatchedCount: z.number().int().nonnegative(),
    estimatedCount: z.number().int().nonnegative(),
    coveragePct: z.number(),
  }),
  withholdingsInfo: z.object({
    rentIrpf115Eur: z.number(),
    professionalIrpf111Eur: z.number(),
  }),
  reconciliationCheck: z.object({
    cashCardEur: z.number(),
    bbvaPosAndStripeEur: z.number(),
    diffEur: z.number(),
  }),
});
export type AdminQuarterVatSummary = z.infer<typeof adminQuarterVatSummarySchema>;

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
  vatSummary: adminQuarterVatSummarySchema,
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

export const adminAnnualReportInputSchema = z.object({
  year: z.number().int().min(2015).max(2100),
});
export type AdminAnnualReportInput = z.infer<typeof adminAnnualReportInputSchema>;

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
