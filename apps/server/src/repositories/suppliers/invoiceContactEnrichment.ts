import {
  adminEnrichSupplierFromInvoicesResponseSchema,
  apiError,
  isOwnCompanyEmail,
  normalizeHttpUrl,
  normalizeSupplierEmail,
  normalizeSupplierPhone,
  normalizeWhatsappNumber,
  type AdminEnrichSupplierFromInvoicesInput,
  type AdminEnrichSupplierFromInvoicesResponse,
  type ApiError,
  type SupplierInvoice,
} from "@in-and-out/domain";
import { ObjectId, type Db } from "mongodb";
import { errAsync, okAsync, ResultAsync } from "neverthrow";
import type { EmailInvoicesEnvConfig } from "../../config/env.js";
import { fromMongoPromise } from "../../trpc/helpers.js";
import { hasSupplierOverlap } from "../bbvaReconciliation/supplierMatching.js";
import { normalizeNifKey } from "../emailInvoiceSync/invoiceDeduplication.js";
import { normalizeSupplierInvoiceDoc } from "../emailInvoiceSync/invoiceNormalization.js";
import {
  buildInvoiceAiConfig,
  readPdfFromGridFs,
  SUPPLIER_INVOICES_COLLECTION,
} from "../emailInvoiceSync/invoiceStorage.js";
import {
  extractInvoiceWithGemini,
  isInvoiceAiConfigured,
  type InvoiceAiConfig,
} from "../supplierInvoiceParser.js";
import {
  normalizeSupplierDoc,
  SUPPLIERS_COLLECTION,
  upsertSupplierContactFromSource,
} from "./supplierStorage.js";

const MAX_PDFS_TO_SCAN = 2;

interface SupplierSearchContext {
  existingId?: string;
  supplierKey?: string;
  supplierName: string;
  supplierNif: string | null;
  aliases: string[];
}

export interface InvoiceContactEnrichmentOptions {
  readPdf?: (db: Db, fileId: string) => Promise<Buffer | null>;
  extractPdf?: typeof extractInvoiceWithGemini;
  nowMs?: number;
}

interface ExtractedContactBundle {
  billingEmail: string | null;
  phone: string | null;
  whatsapp: string | null;
  website: string | null;
  source: "invoice_ai" | "email_header";
}

function invoiceMatchesSupplier(invoice: SupplierInvoice, ctx: SupplierSearchContext): boolean {
  const ctxNif = normalizeNifKey(ctx.supplierNif);
  const invNif = normalizeNifKey(invoice.supplierNif);
  if (ctxNif && invNif) return ctxNif === invNif;

  const supplierLabels = [ctx.supplierName, ...ctx.aliases].join(" ");
  const externalFrom = isOwnCompanyEmail(invoice.fromEmail) ? "" : invoice.fromName;
  const externalEmail = isOwnCompanyEmail(invoice.fromEmail) ? "" : invoice.fromEmail;
  const invoiceLabels = [invoice.supplierName ?? "", externalFrom].join(" ");
  return hasSupplierOverlap(supplierLabels, invoiceLabels, externalEmail);
}

function applyContactFieldsToBundle(
  bundle: ExtractedContactBundle,
  data: {
    supplierEmail?: string | null;
    supplierPhone?: string | null;
    supplierWhatsapp?: string | null;
    supplierWebsite?: string | null;
  },
): void {
  const candidates: Array<["billingEmail" | "phone" | "whatsapp" | "website", string | null]> = [
    ["billingEmail", normalizeSupplierEmail(data.supplierEmail)],
    ["phone", normalizeSupplierPhone(data.supplierPhone)],
    ["whatsapp", normalizeWhatsappNumber(data.supplierWhatsapp)],
    ["website", normalizeHttpUrl(data.supplierWebsite)],
  ];
  for (const [field, value] of candidates) {
    if (!bundle[field] && value) {
      bundle[field] = value;
      bundle.source = "invoice_ai";
    }
  }
}

function mergeContactsFromInvoices(invoices: readonly SupplierInvoice[]): ExtractedContactBundle {
  const bundle: ExtractedContactBundle = {
    billingEmail: null,
    phone: null,
    whatsapp: null,
    website: null,
    source: "email_header",
  };
  for (const inv of invoices) {
    applyContactFieldsToBundle(bundle, inv);
  }
  if (!bundle.billingEmail) {
    const headerEmail = invoices
      .map((inv) => normalizeSupplierEmail(inv.fromEmail))
      .find((email): email is string => Boolean(email));
    if (headerEmail) bundle.billingEmail = headerEmail;
  }
  return bundle;
}

async function scanSingleInvoicePdf(params: {
  db: Db;
  invoice: SupplierInvoice;
  bundle: ExtractedContactBundle;
  aiConfig: InvoiceAiConfig;
  options: InvoiceContactEnrichmentOptions;
}): Promise<boolean> {
  const { db, invoice, bundle, aiConfig, options } = params;
  if (!invoice.fileId) return false;
  const readPdf = options.readPdf ?? readPdfFromGridFs;
  const buffer = await readPdf(db, invoice.fileId);
  if (!buffer) return false;

  const extractPdf = options.extractPdf ?? extractInvoiceWithGemini;
  const extracted = await extractPdf(buffer, "application/pdf", aiConfig);
  if (!extracted.ok) return true;

  applyContactFieldsToBundle(bundle, extracted.data);
  if (ObjectId.isValid(invoice.id)) {
    await db.collection(SUPPLIER_INVOICES_COLLECTION).updateOne(
      { _id: new ObjectId(invoice.id) },
      {
        $set: {
          supplierEmail: extracted.data.supplierEmail ?? null,
          supplierPhone: extracted.data.supplierPhone ?? null,
          supplierWhatsapp: extracted.data.supplierWhatsapp ?? null,
          supplierWebsite: extracted.data.supplierWebsite ?? null,
          updatedAt: options.nowMs ?? Date.now(),
        },
      },
    );
  }
  return true;
}

async function scanInvoicePdfsForMissingContacts(params: {
  db: Db;
  invoices: readonly SupplierInvoice[];
  bundle: ExtractedContactBundle;
  aiConfig: InvoiceAiConfig;
  options: InvoiceContactEnrichmentOptions;
}): Promise<number> {
  const { db, invoices, bundle, aiConfig, options } = params;
  const missingAny = !bundle.billingEmail || !bundle.phone || !bundle.whatsapp;
  if (!missingAny || !isInvoiceAiConfigured(aiConfig)) return 0;

  const candidates = invoices
    .filter((inv) => Boolean(inv.fileId) && !inv.supplierEmail && !inv.supplierPhone)
    .slice(0, MAX_PDFS_TO_SCAN);

  let scannedPdfsCount = 0;
  for (const invoice of candidates) {
    const didScan = await scanSingleInvoicePdf({ db, invoice, bundle, aiConfig, options });
    if (didScan) scannedPdfsCount += 1;
    if (bundle.billingEmail && bundle.phone && bundle.whatsapp) break;
  }
  return scannedPdfsCount;
}

async function resolveSupplierContext(
  db: Db,
  input: AdminEnrichSupplierFromInvoicesInput,
): Promise<SupplierSearchContext | null> {
  if (input.id && ObjectId.isValid(input.id)) {
    const doc = await db
      .collection<Record<string, unknown>>(SUPPLIERS_COLLECTION)
      .findOne({ _id: new ObjectId(input.id) });
    const existing = doc ? normalizeSupplierDoc(doc) : null;
    if (existing) {
      return {
        existingId: existing.id,
        supplierKey: existing.supplierKey,
        supplierName: existing.name,
        supplierNif: existing.nif,
        aliases: existing.aliases,
      };
    }
  }
  const name = input.supplierName?.trim();
  if (!name) return null;
  return {
    supplierKey: input.supplierKey,
    supplierName: name,
    supplierNif: input.supplierNif ?? null,
    aliases: input.aliases ?? [],
  };
}

async function executeInvoiceEnrichment(params: {
  db: Db;
  ctx: SupplierSearchContext;
  config?: EmailInvoicesEnvConfig;
  options: InvoiceContactEnrichmentOptions;
}): Promise<AdminEnrichSupplierFromInvoicesResponse> {
  const { db, ctx, config, options } = params;
  const docs = await db
    .collection<Record<string, unknown>>(SUPPLIER_INVOICES_COLLECTION)
    .find({ status: { $ne: "discarded" } })
    .sort({ invoiceDateMs: -1, emailDateMs: -1 })
    .toArray();
  const matchingInvoices = docs
    .map((d) => normalizeSupplierInvoiceDoc(d))
    .filter((inv): inv is SupplierInvoice => inv !== null && invoiceMatchesSupplier(inv, ctx));

  const bundle = mergeContactsFromInvoices(matchingInvoices);
  const scannedPdfsCount = await scanInvoicePdfsForMissingContacts({
    db,
    invoices: matchingInvoices,
    bundle,
    aiConfig: buildInvoiceAiConfig(config),
    options,
  });

  const saved = await upsertSupplierContactFromSource(
    db,
    {
      supplierKey: ctx.supplierKey,
      name: ctx.supplierName,
      nif: ctx.supplierNif,
      aliases: ctx.aliases,
      billingEmail: bundle.billingEmail,
      phone: bundle.phone,
      whatsapp: bundle.whatsapp,
      website: bundle.website,
      source: bundle.source,
    },
    ctx.existingId,
    options.nowMs ?? Date.now(),
  );

  const foundFields = [
    bundle.billingEmail && "billingEmail",
    bundle.phone && "phone",
    bundle.whatsapp && "whatsapp",
    bundle.website && "website",
  ].filter((f): f is string => Boolean(f));

  return adminEnrichSupplierFromInvoicesResponseSchema.parse({
    supplier: saved.supplier,
    foundFields,
    scannedInvoicesCount: matchingInvoices.length,
    scannedPdfsCount,
  });
}

/**
 * Extracts billing email, phone, WhatsApp, and website exclusively from the supplier's own
 * received invoices (headers + already-extracted metadata + up to 2 recent PDFs via Gemini OCR),
 * merging non-destructively into `suppliers`.
 */
export function enrichSupplierFromInvoices(
  db: Db,
  input: AdminEnrichSupplierFromInvoicesInput,
  config?: EmailInvoicesEnvConfig,
  options: InvoiceContactEnrichmentOptions = {},
): ResultAsync<AdminEnrichSupplierFromInvoicesResponse, ApiError> {
  return fromMongoPromise(
    resolveSupplierContext(db, input),
    "Failed to resolve supplier for invoice contact extraction",
  ).andThen((ctx) => {
    if (!ctx) {
      return errAsync(
        apiError({
          code: "BAD_REQUEST",
          service: "adminFinance",
          message: "Indica un proveedor válido para buscar en sus facturas.",
        }),
      );
    }
    return fromMongoPromise(
      executeInvoiceEnrichment({ db, ctx, config, options }),
      "Failed to extract supplier contacts from invoices",
    ).andThen((res) => okAsync(res));
  });
}
