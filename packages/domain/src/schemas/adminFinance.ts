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
  invoiceMatchStatus: bbvaInvoiceMatchStatusSchema.default("unmatched"),
  linkedInvoicesTotalEur: z.number().default(0),
  vatLines: z.array(supplierInvoiceVatLineSchema).default([]),
  expenseCategory: bbvaExpenseCategorySchema.default("otros"),
  expenseCategorySource: bbvaExpenseCategorySourceSchema.default("default"),
  supplierName: z.string().default(""),
});
export type AdminBbvaEntry = z.infer<typeof adminBbvaEntrySchema>;

export const adminUpdateBbvaEntryTaxInputSchema = z.object({
  id: z.string().min(1),
  type: bbvaEntryTypeSchema.optional(),
  reconciled: z.boolean().optional(),
  invoiceNotRequired: z.boolean().optional(),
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

// ---------------------------------------------------------------------------
// Plan 2 — Supplier Invoices (Email IMAP extraction, GridFS, BBVA matching, Gestoría ZIP)
// ---------------------------------------------------------------------------

export const SUPPLIER_INVOICE_MAILBOXES = ["facturas", "info", "manual"] as const;
export const supplierInvoiceMailboxSchema = z.enum(SUPPLIER_INVOICE_MAILBOXES);
export type SupplierInvoiceMailbox = z.infer<typeof supplierInvoiceMailboxSchema>;

export const IMAP_MAILBOX_NAMES = ["facturas", "info"] as const;
export const imapMailboxNameSchema = z.enum(IMAP_MAILBOX_NAMES);
export type ImapMailboxName = z.infer<typeof imapMailboxNameSchema>;

export const SUPPLIER_INVOICE_STATUSES = [
  "pending_review",
  "confirmed",
  "discarded",
  "missing_attachment",
] as const;
export const supplierInvoiceStatusSchema = z.enum(SUPPLIER_INVOICE_STATUSES);
export type SupplierInvoiceStatus = z.infer<typeof supplierInvoiceStatusSchema>;

export const SUPPLIER_INVOICE_EXTRACTION_STATUSES = [
  "parsed",
  "partial",
  "needs_manual_data",
] as const;
export const supplierInvoiceExtractionStatusSchema = z.enum(SUPPLIER_INVOICE_EXTRACTION_STATUSES);
export type SupplierInvoiceExtractionStatus = z.infer<typeof supplierInvoiceExtractionStatusSchema>;

export const supplierInvoiceSuggestedBbvaSchema = z.object({
  bbvaId: z.string().min(1),
  date: z.number(),
  description: z.string(),
  amount: z.number(),
  score: z.number(),
  reason: z.string(),
});
export type SupplierInvoiceSuggestedBbva = z.infer<typeof supplierInvoiceSuggestedBbvaSchema>;

export const supplierInvoiceSchema = z.object({
  id: z.string().min(1),
  mailbox: supplierInvoiceMailboxSchema,
  imapUid: z.number().int().nullable().default(null),
  messageId: z.string().nullable().default(null),
  emailDateMs: z.number(),
  fromName: z.string().default(""),
  fromEmail: z.string().default(""),
  subject: z.string().default(""),
  fileId: z.string().nullable().default(null),
  fileName: z.string().nullable().default(null),
  mimeType: z.string().nullable().default(null),
  sha256: z.string().nullable().default(null),
  pageCount: z.number().int().nonnegative().nullable().default(null),
  status: supplierInvoiceStatusSchema.default("pending_review"),
  extractionStatus: supplierInvoiceExtractionStatusSchema.default("needs_manual_data"),
  invoiceDateMs: z.number().nullable().default(null),
  invoiceNumber: z.string().nullable().default(null),
  supplierName: z.string().nullable().default(null),
  supplierNif: z.string().nullable().default(null),
  baseEur: z.number().nullable().default(null),
  vatRate: z.number().nullable().default(null),
  vatEur: z.number().nullable().default(null),
  irpfEur: z.number().nullable().default(null),
  totalEur: z.number().nullable().default(null),
  vatProfile: bbvaVatProfileSchema.default("standard_21"),
  vatLines: z.array(supplierInvoiceVatLineSchema).default([]),
  linkedBbvaId: z.string().nullable().default(null),
  linkedBbvaIds: z.array(z.string()).default([]),
  suggestedBbvaMatches: z.array(supplierInvoiceSuggestedBbvaSchema).default([]),
  quarterKey: quarterKeySchema.nullable().default(null),
  notes: z.string().nullable().default(null),
  filterScore: z.number().nullable().default(null),
  createdAt: z.number(),
  updatedAt: z.number(),
});
export type SupplierInvoice = z.infer<typeof supplierInvoiceSchema>;

export const emailSyncRunSchema = z.object({
  id: z.string().min(1),
  mailbox: imapMailboxNameSchema,
  startedAt: z.number(),
  finishedAt: z.number(),
  fromMs: z.number(),
  toMs: z.number(),
  scannedCount: z.number().int().nonnegative(),
  importedCount: z.number().int().nonnegative(),
  skippedDuplicateCount: z.number().int().nonnegative(),
  discardedNoiseCount: z.number().int().nonnegative(),
  missingAttachmentCount: z.number().int().nonnegative(),
  error: z.string().nullable().default(null),
});
export type EmailSyncRun = z.infer<typeof emailSyncRunSchema>;

export const emailMailboxStatusSchema = z.object({
  mailbox: imapMailboxNameSchema,
  configured: z.boolean(),
  userEmail: z.string().nullable(),
  lastRun: emailSyncRunSchema.nullable(),
});
export type EmailMailboxStatus = z.infer<typeof emailMailboxStatusSchema>;

export const adminEmailSyncStatusResponseSchema = z.object({
  mailboxes: z.array(emailMailboxStatusSchema),
  aiFallbackEnabled: z.boolean(),
  aiAvailable: z.boolean().default(false),
});
export type AdminEmailSyncStatusResponse = z.infer<typeof adminEmailSyncStatusResponseSchema>;

export const adminSyncEmailInvoicesInputSchema = z
  .object({
    fromMs: z.number().int(),
    toMs: z.number().int(),
    mailboxes: z.array(imapMailboxNameSchema).min(1).optional(),
  })
  .refine((val) => val.fromMs <= val.toMs, {
    message: "fromMs must be less than or equal to toMs",
  });
export type AdminSyncEmailInvoicesInput = z.infer<typeof adminSyncEmailInvoicesInputSchema>;

export const adminSyncEmailInvoicesResponseSchema = z.object({
  runs: z.array(emailSyncRunSchema),
  totalScanned: z.number().int().nonnegative(),
  totalImported: z.number().int().nonnegative(),
  totalSkippedDuplicate: z.number().int().nonnegative(),
  totalDiscardedNoise: z.number().int().nonnegative(),
  totalMissingAttachment: z.number().int().nonnegative(),
});
export type AdminSyncEmailInvoicesResponse = z.infer<typeof adminSyncEmailInvoicesResponseSchema>;

export const adminListSupplierInvoicesInputSchema = z
  .object({
    fromMs: z.number().int(),
    toMs: z.number().int(),
    mailbox: supplierInvoiceMailboxSchema.optional(),
    status: supplierInvoiceStatusSchema.optional(),
    unlinkedOnly: z.boolean().optional(),
  })
  .refine((val) => val.fromMs <= val.toMs, {
    message: "fromMs must be less than or equal to toMs",
  });
export type AdminListSupplierInvoicesInput = z.infer<typeof adminListSupplierInvoicesInputSchema>;

export const adminListSupplierInvoicesResponseSchema = z.object({
  items: z.array(supplierInvoiceSchema),
  counts: z.object({
    all: z.number().int().nonnegative(),
    pendingReview: z.number().int().nonnegative(),
    confirmed: z.number().int().nonnegative(),
    unlinked: z.number().int().nonnegative(),
    missingAttachment: z.number().int().nonnegative(),
    discarded: z.number().int().nonnegative(),
  }),
});
export type AdminListSupplierInvoicesResponse = z.infer<
  typeof adminListSupplierInvoicesResponseSchema
>;

export const adminUpdateSupplierInvoiceInputSchema = z.object({
  id: z.string().min(1),
  status: supplierInvoiceStatusSchema.optional(),
  invoiceDateMs: z.number().int().nullable().optional(),
  invoiceNumber: z.string().trim().max(120).nullable().optional(),
  supplierName: z.string().trim().max(160).nullable().optional(),
  supplierNif: z.string().trim().max(32).nullable().optional(),
  baseEur: z.number().nonnegative().nullable().optional(),
  vatRate: z.number().min(0).max(100).nullable().optional(),
  vatEur: z.number().nonnegative().nullable().optional(),
  irpfEur: z.number().nonnegative().nullable().optional(),
  totalEur: z.number().nonnegative().nullable().optional(),
  vatProfile: bbvaVatProfileSchema.optional(),
  vatLines: z.array(supplierInvoiceVatLineSchema).optional(),
  linkedBbvaId: z.string().min(1).nullable().optional(),
  linkedBbvaIds: z.array(z.string().min(1)).optional(),
  notes: z.string().trim().max(500).nullable().optional(),
});
export type AdminUpdateSupplierInvoiceInput = z.infer<typeof adminUpdateSupplierInvoiceInputSchema>;

export const adminExtractSupplierInvoiceAiInputSchema = z.object({
  id: z.string().min(1),
});
export type AdminExtractSupplierInvoiceAiInput = z.infer<
  typeof adminExtractSupplierInvoiceAiInputSchema
>;

export const adminGestoriaExportInputSchema = z
  .object({
    fromMs: z.number().int(),
    toMs: z.number().int(),
    quarterKey: quarterKeySchema.optional(),
    periodLabel: z.string().trim().max(120).optional(),
    billNumbers: z.array(z.string().min(1)).optional(),
  })
  .refine((val) => val.fromMs <= val.toMs, {
    message: "fromMs must be less than or equal to toMs",
  });
export type AdminGestoriaExportInput = z.infer<typeof adminGestoriaExportInputSchema>;

// ---------------------------------------------------------------------------
// M:N BBVA <-> Supplier Invoice Reconciliation
// ---------------------------------------------------------------------------

export const RECONCILIATION_SUGGESTION_KINDS = ["1_to_1", "1_to_n", "n_to_1"] as const;
export const reconciliationSuggestionKindSchema = z.enum(RECONCILIATION_SUGGESTION_KINDS);
export type ReconciliationSuggestionKind = z.infer<typeof reconciliationSuggestionKindSchema>;

export const reconciliationSuggestionSchema = z.object({
  kind: reconciliationSuggestionKindSchema,
  bbvaIds: z.array(z.string().min(1)).min(1),
  invoiceIds: z.array(z.string().min(1)).min(1),
  bbvaTotalEur: z.number(),
  invoicesTotalEur: z.number(),
  diffEur: z.number(),
  score: z.number(),
  reason: z.string(),
});
export type ReconciliationSuggestion = z.infer<typeof reconciliationSuggestionSchema>;

export const adminReconciliationSummarySchema = z.object({
  totalOperationalExpenses: z.number().int().nonnegative(),
  matchedCount: z.number().int().nonnegative(),
  partialCount: z.number().int().nonnegative(),
  unmatchedCount: z.number().int().nonnegative(),
  notRequiredCount: z.number().int().nonnegative(),
  unmatchedTotalEur: z.number(),
  partialMissingTotalEur: z.number(),
  coveragePct: z.number(),
  unlinkedInvoicesCount: z.number().int().nonnegative(),
  unlinkedInvoicesTotalEur: z.number(),
});
export type AdminReconciliationSummary = z.infer<typeof adminReconciliationSummarySchema>;

export const adminReconciliationOverviewResponseSchema = z.object({
  bbvaEntries: z.array(adminBbvaEntrySchema),
  invoices: z.array(supplierInvoiceSchema),
  suggestions: z.array(reconciliationSuggestionSchema),
  summary: adminReconciliationSummarySchema,
});
export type AdminReconciliationOverviewResponse = z.infer<
  typeof adminReconciliationOverviewResponseSchema
>;

export const adminReconcileGroupInputSchema = z.object({
  bbvaIds: z.array(z.string().min(1)).min(1),
  invoiceIds: z.array(z.string().min(1)).min(1),
});
export type AdminReconcileGroupInput = z.infer<typeof adminReconcileGroupInputSchema>;

export const adminUnlinkReconciliationPairInputSchema = z.object({
  bbvaId: z.string().min(1),
  invoiceId: z.string().min(1),
});
export type AdminUnlinkReconciliationPairInput = z.infer<
  typeof adminUnlinkReconciliationPairInputSchema
>;

export const adminReconcileMutationResponseSchema = z.object({
  linkedPairs: z.number().int().nonnegative(),
});
export type AdminReconcileMutationResponse = z.infer<typeof adminReconcileMutationResponseSchema>;
