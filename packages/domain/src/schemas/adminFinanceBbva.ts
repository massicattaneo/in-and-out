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

export const quarterKeySchema = z
  .string()
  .regex(/^\d{4}-Q[1-4]$/, "Invalid quarter key (YYYY-Q1..Q4)");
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

export const supplierInvoiceVatLineSchema = z.object({
  rate: z.number().min(0).max(100),
  baseEur: z.number().nonnegative(),
  vatEur: z.number().nonnegative(),
});
export type SupplierInvoiceVatLine = z.infer<typeof supplierInvoiceVatLineSchema>;

export const BBVA_INVOICE_MATCH_STATUSES = [
  "matched",
  "partial",
  "unmatched",
  "not_required",
] as const;
export const bbvaInvoiceMatchStatusSchema = z.enum(BBVA_INVOICE_MATCH_STATUSES);
export type BbvaInvoiceMatchStatus = z.infer<typeof bbvaInvoiceMatchStatusSchema>;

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
  linkedInvoiceIds: z.array(z.string()).default([]),
  invoiceNotRequired: z.boolean().default(false),
  invoiceDifferenceAccepted: z.boolean().default(false),
  invoiceMatchStatus: bbvaInvoiceMatchStatusSchema.default("unmatched"),
  linkedInvoicesTotalEur: z.number().default(0),
  vatLines: z.array(supplierInvoiceVatLineSchema).default([]),
  expenseCategory: bbvaExpenseCategorySchema.default("otros"),
  expenseCategorySource: bbvaExpenseCategorySourceSchema.default("default"),
  supplierName: z.string().default(""),
  invoiceRequestCount: z.number().int().nonnegative().optional(),
  lastInvoiceRequestedAt: z.number().nullable().optional(),
  lastInvoiceRequestedTo: z.string().nullable().optional(),
  lastInvoiceRequestChannel: z.enum(["email", "whatsapp", "copied"]).nullable().optional(),
});
export type AdminBbvaEntry = z.infer<typeof adminBbvaEntrySchema>;

export const adminUpdateBbvaEntryTaxInputSchema = z.object({
  id: z.string().min(1),
  type: bbvaEntryTypeSchema.optional(),
  reconciled: z.boolean().optional(),
  invoiceNotRequired: z.boolean().optional(),
  invoiceDifferenceAccepted: z.boolean().optional(),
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
