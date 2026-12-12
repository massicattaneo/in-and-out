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

export const BBVA_VAT_PROFILES = [
  "standard_21",
  "reduced_10",
  "super_reduced_4",
  "rent_21_irpf_19",
  "professional_21_irpf_15",
  "intra_eu_isp",
  "exempt_0",
  "non_deductible",
] as const;

export const bbvaVatProfileSchema = z.enum(BBVA_VAT_PROFILES);
export type BbvaVatProfile = z.infer<typeof bbvaVatProfileSchema>;

export const BBVA_VAT_SOURCES = ["invoice", "manual", "rule", "default"] as const;
export const bbvaVatSourceSchema = z.enum(BBVA_VAT_SOURCES);
export type BbvaVatSource = z.infer<typeof bbvaVatSourceSchema>;

export const BBVA_EXPENSE_CATEGORIES = [
  "personal",
  "alquiler",
  "suministros",
  "proveedores_estetica",
  "marketing",
  "software_it",
  "asesoria_servicios",
  "seguros_banca",
  "prestamos",
  "impuestos",
  "equipamiento",
  "viajes_personal",
  "otros",
] as const;

export const bbvaExpenseCategorySchema = z.enum(BBVA_EXPENSE_CATEGORIES);
export type BbvaExpenseCategory = z.infer<typeof bbvaExpenseCategorySchema>;

export const BBVA_EXPENSE_CATEGORY_SOURCES = ["manual", "rule", "default"] as const;
export const bbvaExpenseCategorySourceSchema = z.enum(BBVA_EXPENSE_CATEGORY_SOURCES);
export type BbvaExpenseCategorySource = z.infer<typeof bbvaExpenseCategorySourceSchema>;

export const quarterKeySchema = z.string().regex(/^\d{4}-Q[1-4]$/, "Invalid quarter key (YYYY-Q1..Q4)");
export type QuarterKey = z.infer<typeof quarterKeySchema>;

export const adminFinancePeriodInputSchema = z
  .object({
    fromMs: z.number().int(),
    toMs: z.number().int(),
  })
  .refine((val) => val.fromMs <= val.toMs, {
    message: "fromMs must be less than or equal to toMs",
  });
export type AdminFinancePeriodInput = z.infer<typeof adminFinancePeriodInputSchema>;

export const adminQuarterPreviewInputSchema = z
  .object({
    fromMs: z.number().int(),
    toMs: z.number().int(),
    quarterKey: quarterKeySchema.optional(),
  })
  .refine((val) => val.fromMs <= val.toMs, {
    message: "fromMs must be less than or equal to toMs",
  });
export type AdminQuarterPreviewInput = z.infer<typeof adminQuarterPreviewInputSchema>;

export const adminBbvaEntrySchema = z.object({
  id: z.string().min(1),
  date: z.number(),
  description: z.string(),
  amount: z.number(),
  type: bbvaEntryTypeSchema,
  user: legacyCenterIdSchema.nullable(),
  reconciled: z.boolean().default(false),
  vatProfile: bbvaVatProfileSchema.default("exempt_0"),
  vatSource: bbvaVatSourceSchema.default("default"),
  vatBaseEur: z.number().default(0),
  vatAmountEur: z.number().default(0),
  irpfAmountEur: z.number().default(0),
  customBaseEur: z.number().nullable().default(null),
  customVatEur: z.number().nullable().default(null),
  supplierNote: z.string().nullable().default(null),
  matchedRuleId: z.string().nullable().default(null),
  linkedInvoiceId: z.string().nullable().default(null),
  expenseCategory: bbvaExpenseCategorySchema.default("otros"),
  expenseCategorySource: bbvaExpenseCategorySourceSchema.default("default"),
  supplierName: z.string().default(""),
});
export type AdminBbvaEntry = z.infer<typeof adminBbvaEntrySchema>;

export const adminUpdateBbvaEntryTaxInputSchema = z.object({
  id: z.string().min(1),
  type: bbvaEntryTypeSchema.optional(),
  reconciled: z.boolean().optional(),
  vatProfile: bbvaVatProfileSchema.optional(),
  customBaseEur: z.number().nonnegative().nullable().optional(),
  customVatEur: z.number().nonnegative().nullable().optional(),
  supplierNote: z.string().trim().max(240).nullable().optional(),
  expenseCategory: bbvaExpenseCategorySchema.nullable().optional(),
  supplierName: z.string().trim().max(120).nullable().optional(),
  resetToAuto: z.boolean().optional(),
});
export type AdminUpdateBbvaEntryTaxInput = z.infer<typeof adminUpdateBbvaEntryTaxInputSchema>;

export const adminReclassifyBbvaResponseSchema = z.object({
  scanned: z.number().int().nonnegative(),
  updated: z.number().int().nonnegative(),
  detectedSalaries: z.number().int().nonnegative(),
});
export type AdminReclassifyBbvaResponse = z.infer<typeof adminReclassifyBbvaResponseSchema>;

export const adminVatRuleSchema = z.object({
  id: z.string().min(1),
  pattern: z.string().trim().min(2).max(500),
  vatProfile: bbvaVatProfileSchema,
  expenseCategory: bbvaExpenseCategorySchema.nullable().default(null),
  label: z.string().trim().max(120).default(""),
  isBuiltin: z.boolean().default(false),
  priority: z.number().int().default(100),
});
export type AdminVatRule = z.infer<typeof adminVatRuleSchema>;

export const adminVatRulesListResponseSchema = z.object({
  rules: z.array(adminVatRuleSchema),
});
export type AdminVatRulesListResponse = z.infer<typeof adminVatRulesListResponseSchema>;

export const adminUpsertVatRuleInputSchema = z.object({
  id: z.string().min(1).optional(),
  pattern: z.string().trim().min(2).max(500),
  vatProfile: bbvaVatProfileSchema,
  expenseCategory: bbvaExpenseCategorySchema.nullable().optional(),
  label: z.string().trim().max(120).optional(),
  priority: z.number().int().min(1).max(1000).optional(),
});
export type AdminUpsertVatRuleInput = z.infer<typeof adminUpsertVatRuleInputSchema>;

export const adminDeleteVatRuleInputSchema = z.object({
  id: z.string().min(1),
});
export type AdminDeleteVatRuleInput = z.infer<typeof adminDeleteVatRuleInputSchema>;

export const adminQuarterTaxSettingsSchema = z.object({
  quarterKey: quarterKeySchema,
  carryOverVatCreditEur: z.number().min(0).default(0),
  notes: z.string().max(500).default(""),
});
export type AdminQuarterTaxSettings = z.infer<typeof adminQuarterTaxSettingsSchema>;

export const adminUpdateQuarterTaxSettingsInputSchema = z.object({
  quarterKey: quarterKeySchema,
  carryOverVatCreditEur: z.number().min(0),
  notes: z.string().trim().max(500).optional(),
});
export type AdminUpdateQuarterTaxSettingsInput = z.infer<
  typeof adminUpdateQuarterTaxSettingsInputSchema
>;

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


