import { z } from "zod";

export const SUPPLIER_CONTACT_SOURCES = ["manual", "invoice_ai", "email_header"] as const;
export const supplierContactSourceSchema = z.enum(SUPPLIER_CONTACT_SOURCES);
export type SupplierContactSource = z.infer<typeof supplierContactSourceSchema>;

export const SUPPLIER_PREFERRED_CHANNELS = ["email", "whatsapp", "manual"] as const;
export const supplierPreferredChannelSchema = z.enum(SUPPLIER_PREFERRED_CHANNELS);
export type SupplierPreferredChannel = z.infer<typeof supplierPreferredChannelSchema>;

export const INVOICE_REQUEST_CHANNELS = ["email", "whatsapp", "copied"] as const;
export const invoiceRequestChannelSchema = z.enum(INVOICE_REQUEST_CHANNELS);
export type InvoiceRequestChannel = z.infer<typeof invoiceRequestChannelSchema>;

export const SUPPLIER_MANUAL_LOCKABLE_FIELDS = [
  "name",
  "nif",
  "billingEmail",
  "phone",
  "whatsapp",
  "website",
  "preferredChannel",
  "notes",
] as const;
export const supplierManualLockableFieldSchema = z.enum(SUPPLIER_MANUAL_LOCKABLE_FIELDS);
export type SupplierManualLockableField = z.infer<typeof supplierManualLockableFieldSchema>;

export const adminSupplierSchema = z.object({
  id: z.string().min(1),
  supplierKey: z.string().min(1),
  name: z.string().min(1),
  nif: z.string().nullable().default(null),
  aliases: z.array(z.string()).default([]),
  billingEmail: z.string().nullable().default(null),
  phone: z.string().nullable().default(null),
  whatsapp: z.string().nullable().default(null),
  website: z.string().nullable().default(null),
  preferredChannel: supplierPreferredChannelSchema.default("email"),
  notes: z.string().nullable().default(null),
  contactSource: supplierContactSourceSchema.default("manual"),
  manualLockedFields: z.array(supplierManualLockableFieldSchema).default([]),
  createdAt: z.number(),
  updatedAt: z.number(),
});
export type AdminSupplier = z.infer<typeof adminSupplierSchema>;

export const adminSupplierListItemSchema = adminSupplierSchema.extend({
  periodBbvaCount: z.number().int().nonnegative().default(0),
  pendingBbvaCount: z.number().int().nonnegative().default(0),
  pendingMissingEur: z.number().nonnegative().default(0),
  totalInvoicesCount: z.number().int().nonnegative().default(0),
  lastRequestedAt: z.number().nullable().default(null),
  requestCount: z.number().int().nonnegative().default(0),
});
export type AdminSupplierListItem = z.infer<typeof adminSupplierListItemSchema>;

export const adminListSuppliersInputSchema = z
  .object({
    fromMs: z.number().int().optional(),
    toMs: z.number().int().optional(),
  })
  .optional();
export type AdminListSuppliersInput = z.infer<typeof adminListSuppliersInputSchema>;

export const adminListSuppliersResponseSchema = z.object({
  items: z.array(adminSupplierListItemSchema),
  aiAvailable: z.boolean().default(false),
  replyToEmail: z.string().nullable().default(null),
});
export type AdminListSuppliersResponse = z.infer<typeof adminListSuppliersResponseSchema>;

export const adminUpsertSupplierInputSchema = z.object({
  id: z.string().min(1).optional(),
  supplierKey: z.string().trim().min(1).max(160).optional(),
  name: z.string().trim().min(1).max(160),
  nif: z.string().trim().max(32).nullable().optional(),
  aliases: z.array(z.string().trim().min(1).max(160)).max(30).optional(),
  billingEmail: z.string().trim().max(180).nullable().optional(),
  phone: z.string().trim().max(40).nullable().optional(),
  whatsapp: z.string().trim().max(40).nullable().optional(),
  website: z.string().trim().max(300).nullable().optional(),
  preferredChannel: supplierPreferredChannelSchema.optional(),
  notes: z.string().trim().max(500).nullable().optional(),
});
export type AdminUpsertSupplierInput = z.infer<typeof adminUpsertSupplierInputSchema>;

export const adminDeleteSupplierInputSchema = z.object({
  id: z.string().min(1),
});
export type AdminDeleteSupplierInput = z.infer<typeof adminDeleteSupplierInputSchema>;

export const adminSyncSuppliersResponseSchema = z.object({
  createdCount: z.number().int().nonnegative(),
  updatedCount: z.number().int().nonnegative(),
  mergedCount: z.number().int().nonnegative().default(0),
  totalSuppliers: z.number().int().nonnegative(),
});
export type AdminSyncSuppliersResponse = z.infer<typeof adminSyncSuppliersResponseSchema>;

export const adminMergeSuppliersInputSchema = z.object({
  targetId: z.string().min(1),
  sourceIds: z.array(z.string().min(1)).min(1).max(200),
});
export type AdminMergeSuppliersInput = z.infer<typeof adminMergeSuppliersInputSchema>;

export const adminMergeSuppliersResponseSchema = z.object({
  supplier: adminSupplierSchema,
  mergedCount: z.number().int().nonnegative(),
  reassignedRequestsCount: z.number().int().nonnegative(),
});
export type AdminMergeSuppliersResponse = z.infer<typeof adminMergeSuppliersResponseSchema>;

export const adminDeduplicateSuppliersResponseSchema = z.object({
  mergedGroupsCount: z.number().int().nonnegative(),
  removedSuppliersCount: z.number().int().nonnegative(),
  reassignedRequestsCount: z.number().int().nonnegative(),
  totalSuppliers: z.number().int().nonnegative(),
});
export type AdminDeduplicateSuppliersResponse = z.infer<
  typeof adminDeduplicateSuppliersResponseSchema
>;

export const adminEnrichSupplierFromInvoicesInputSchema = z.object({
  id: z.string().min(1).optional(),
  supplierKey: z.string().trim().min(1).max(160).optional(),
  supplierName: z.string().trim().min(1).max(160).optional(),
  supplierNif: z.string().trim().max(32).nullable().optional(),
  aliases: z.array(z.string().trim().min(1).max(160)).max(10).optional(),
});
export type AdminEnrichSupplierFromInvoicesInput = z.infer<
  typeof adminEnrichSupplierFromInvoicesInputSchema
>;

export const adminEnrichSupplierFromInvoicesResponseSchema = z.object({
  supplier: adminSupplierSchema,
  foundFields: z.array(z.string()),
  scannedInvoicesCount: z.number().int().nonnegative(),
  scannedPdfsCount: z.number().int().nonnegative(),
});
export type AdminEnrichSupplierFromInvoicesResponse = z.infer<
  typeof adminEnrichSupplierFromInvoicesResponseSchema
>;

export const missingInvoiceBbvaItemSchema = z.object({
  id: z.string().min(1),
  date: z.number(),
  description: z.string(),
  amountEur: z.number(),
  missingEur: z.number(),
  isPartial: z.boolean(),
  invoiceRequestCount: z.number().int().nonnegative().default(0),
  lastInvoiceRequestedAt: z.number().nullable().default(null),
  lastInvoiceRequestedTo: z.string().nullable().default(null),
  lastInvoiceRequestChannel: invoiceRequestChannelSchema.nullable().default(null),
});
export type MissingInvoiceBbvaItem = z.infer<typeof missingInvoiceBbvaItemSchema>;

export const missingInvoiceSupplierGroupSchema = z.object({
  supplierKey: z.string().min(1),
  supplierId: z.string().nullable(),
  supplierName: z.string().min(1),
  supplierNif: z.string().nullable(),
  billingEmail: z.string().nullable(),
  phone: z.string().nullable(),
  whatsapp: z.string().nullable(),
  website: z.string().nullable(),
  preferredChannel: supplierPreferredChannelSchema,
  notes: z.string().nullable(),
  contactSource: supplierContactSourceSchema.nullable(),
  bbvaItems: z.array(missingInvoiceBbvaItemSchema),
  totalMissingEur: z.number(),
  requestCount: z.number().int().nonnegative(),
  lastRequestedAt: z.number().nullable(),
  lastRequestedTo: z.string().nullable(),
  lastRequestChannel: invoiceRequestChannelSchema.nullable(),
});
export type MissingInvoiceSupplierGroup = z.infer<typeof missingInvoiceSupplierGroupSchema>;

export const adminMissingInvoiceGroupsResponseSchema = z.object({
  groups: z.array(missingInvoiceSupplierGroupSchema),
  replyToEmail: z.string(),
  smtpConfigured: z.boolean(),
  aiAvailable: z.boolean(),
});
export type AdminMissingInvoiceGroupsResponse = z.infer<
  typeof adminMissingInvoiceGroupsResponseSchema
>;

export const invoiceRequestRecordSchema = z.object({
  id: z.string().min(1),
  supplierKey: z.string().min(1),
  supplierId: z.string().nullable().default(null),
  supplierName: z.string().min(1),
  channel: invoiceRequestChannelSchema,
  recipient: z.string(),
  subject: z.string().nullable().default(null),
  bodyText: z.string(),
  bbvaEntryIds: z.array(z.string()),
  totalMissingEur: z.number(),
  reminderNumber: z.number().int().positive(),
  sentAt: z.number(),
  sentByEmail: z.string().nullable().default(null),
});
export type InvoiceRequestRecord = z.infer<typeof invoiceRequestRecordSchema>;

export const adminSendInvoiceRequestInputSchema = z.object({
  supplierKey: z.string().trim().min(1).max(160),
  supplierId: z.string().min(1).nullable().optional(),
  supplierName: z.string().trim().min(1).max(160),
  supplierNif: z.string().trim().max(32).nullable().optional(),
  channel: invoiceRequestChannelSchema,
  recipient: z.string().trim().max(180).default(""),
  subject: z.string().trim().max(240).optional(),
  bodyText: z.string().trim().min(10).max(6000),
  bbvaEntryIds: z.array(z.string().min(1)).min(1),
  saveContactToSupplier: z.boolean().default(true),
});
export type AdminSendInvoiceRequestInput = z.infer<typeof adminSendInvoiceRequestInputSchema>;

export const adminSendInvoiceRequestResponseSchema = z.object({
  request: invoiceRequestRecordSchema,
  supplier: adminSupplierSchema,
});
export type AdminSendInvoiceRequestResponse = z.infer<typeof adminSendInvoiceRequestResponseSchema>;

export const adminSendInvoiceRequestsBatchInputSchema = z.object({
  items: z
    .array(
      z.object({
        supplierKey: z.string().trim().min(1).max(160),
        supplierId: z.string().min(1).nullable().optional(),
        supplierName: z.string().trim().min(1).max(160),
        supplierNif: z.string().trim().max(32).nullable().optional(),
        recipientEmail: z.string().trim().email(),
        bbvaEntryIds: z.array(z.string().min(1)).min(1),
        isReminder: z.boolean().default(false),
      }),
    )
    .min(1)
    .max(50),
});
export type AdminSendInvoiceRequestsBatchInput = z.infer<
  typeof adminSendInvoiceRequestsBatchInputSchema
>;

export const adminSendInvoiceRequestsBatchResponseSchema = z.object({
  sentCount: z.number().int().nonnegative(),
  failedCount: z.number().int().nonnegative(),
  results: z.array(
    z.object({
      supplierKey: z.string(),
      supplierName: z.string(),
      recipientEmail: z.string(),
      ok: z.boolean(),
      error: z.string().nullable().default(null),
    }),
  ),
});
export type AdminSendInvoiceRequestsBatchResponse = z.infer<
  typeof adminSendInvoiceRequestsBatchResponseSchema
>;

export const adminInvoiceRequestHistoryInputSchema = z.object({
  supplierKey: z.string().trim().min(1).max(160),
});
export type AdminInvoiceRequestHistoryInput = z.infer<typeof adminInvoiceRequestHistoryInputSchema>;

export const adminInvoiceRequestHistoryResponseSchema = z.object({
  items: z.array(invoiceRequestRecordSchema),
});
export type AdminInvoiceRequestHistoryResponse = z.infer<
  typeof adminInvoiceRequestHistoryResponseSchema
>;
