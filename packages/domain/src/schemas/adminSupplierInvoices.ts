import { z } from "zod";
import {
  adminBbvaEntrySchema,
  bbvaVatProfileSchema,
  quarterKeySchema,
  supplierInvoiceVatLineSchema,
} from "./adminFinanceBbva.js";

// Supplier Invoices (Email IMAP, GridFS storage, BBVA matching, Gestoría ZIP)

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
  supplierEmail: z.string().nullable().optional(),
  supplierPhone: z.string().nullable().optional(),
  supplierWhatsapp: z.string().nullable().optional(),
  supplierWebsite: z.string().nullable().optional(),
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
  skippedAlreadySyncedCount: z.number().int().nonnegative().default(0),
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
  syncedThroughMs: z.number().nullable().default(null),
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
    forceFullRescan: z.boolean().optional(),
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
  totalSkippedAlreadySynced: z.number().int().nonnegative().default(0),
  totalDiscardedNoise: z.number().int().nonnegative(),
  totalMissingAttachment: z.number().int().nonnegative(),
  importedInvoiceIds: z.array(z.string()).default([]),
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

// M:N BBVA <-> Supplier Invoice Reconciliation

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
  acceptDifference: z.boolean().default(false),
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
  acceptDifference: z.boolean().optional(),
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

export const adminAutoReconcileResponseSchema = z.object({
  removedDuplicates: z.number().int().nonnegative(),
  linkedGroups: z.number().int().nonnegative(),
  reclassifiedCount: z.number().int().nonnegative(),
});
export type AdminAutoReconcileResponse = z.infer<typeof adminAutoReconcileResponseSchema>;

// Annual Supplier Reconciliation Audit (Deterministic + Gemini AI)

export const adminSupplierAnnualAuditInputSchema = z.object({
  year: z.number().int().min(2020).max(2100),
});
export type AdminSupplierAnnualAuditInput = z.infer<typeof adminSupplierAnnualAuditInputSchema>;

export const SUPPLIER_AUDIT_STATUSES = [
  "missing_invoices",
  "possible_overpayment",
  "invoices_without_payment",
  "balanced",
] as const;
export const supplierAuditStatusSchema = z.enum(SUPPLIER_AUDIT_STATUSES);
export type SupplierAuditStatus = z.infer<typeof supplierAuditStatusSchema>;

export const supplierAuditItemSchema = z.object({
  supplierKey: z.string().min(1),
  supplierName: z.string().min(1),
  supplierNif: z.string().nullable(),
  status: supplierAuditStatusSchema,
  bbvaCount: z.number().int().nonnegative(),
  bbvaTotalEur: z.number(),
  invoicesCount: z.number().int().nonnegative(),
  invoicesTotalEur: z.number(),
  deltaEur: z.number(),
  unmatchedBbva: z.array(
    z.object({
      id: z.string().min(1),
      date: z.number(),
      description: z.string(),
      amountEur: z.number(),
      partialMissingEur: z.number().nullable(),
    }),
  ),
  unlinkedInvoices: z.array(
    z.object({
      id: z.string().min(1),
      date: z.number(),
      invoiceNumber: z.string().nullable(),
      totalEur: z.number(),
    }),
  ),
  aiInsight: z.string().nullable(),
});
export type SupplierAuditItem = z.infer<typeof supplierAuditItemSchema>;

export const adminSupplierAnnualAuditResponseSchema = z.object({
  year: z.number().int(),
  summary: z.object({
    totalSuppliers: z.number().int().nonnegative(),
    suppliersWithIssues: z.number().int().nonnegative(),
    missingInvoicesSuppliers: z.number().int().nonnegative(),
    missingInvoicesEur: z.number(),
    possibleOverpaymentSuppliers: z.number().int().nonnegative(),
    possibleOverpaymentEur: z.number(),
    invoicesWithoutPaymentSuppliers: z.number().int().nonnegative(),
    invoicesWithoutPaymentEur: z.number(),
  }),
  aiAvailable: z.boolean(),
  aiSummary: z.string().nullable(),
  aiPriorityActions: z.array(z.string()),
  aiError: z.string().nullable(),
  suppliers: z.array(supplierAuditItemSchema),
});
export type AdminSupplierAnnualAuditResponse = z.infer<
  typeof adminSupplierAnnualAuditResponseSchema
>;
