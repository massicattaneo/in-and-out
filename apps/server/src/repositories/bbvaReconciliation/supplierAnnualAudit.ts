import {
  adminSupplierAnnualAuditResponseSchema,
  roundCurrency,
  type AdminBbvaEntry,
  type AdminSupplierAnnualAuditInput,
  type AdminSupplierAnnualAuditResponse,
  type ApiError,
  type SupplierAuditItem,
  type SupplierAuditStatus,
  type SupplierInvoice,
} from "@in-and-out/domain";
import type { Db } from "mongodb";
import { ResultAsync } from "neverthrow";
import type { EmailInvoicesEnvConfig } from "../../config/env.js";
import { fromMongoPromise } from "../../trpc/helpers.js";
import { listAdminBbvaEntries } from "../adminFinance.js";
import { listSupplierInvoices } from "../emailInvoiceSync.js";
import { normalizeNifKey } from "../emailInvoiceSync/invoiceDeduplication.js";
import {
  loadLearnedReconciliationPatterns,
  normalizeBbvaPatternKey,
  normalizeSupplierNameKey,
  type LearnedReconciliationPattern,
} from "./learnedPatterns.js";
import { runSupplierAnnualAuditAi } from "./supplierAuditAiClient.js";
import { hasSupplierOverlap } from "./supplierMatching.js";

interface SupplierBucket {
  supplierKey: string;
  supplierName: string;
  supplierNif: string | null;
  searchLabels: string[];
  bbvaEntries: AdminBbvaEntry[];
  invoices: SupplierInvoice[];
}

function resolveInvoiceBucketKey(invoice: SupplierInvoice): {
  key: string;
  name: string;
  nif: string | null;
} {
  const nif = normalizeNifKey(invoice.supplierNif);
  const displayName =
    invoice.supplierName?.trim() || invoice.fromName.trim() || invoice.fileName || "Sin proveedor";
  const nameKey = normalizeSupplierNameKey(displayName);
  const key = nif ? `nif:${nif}` : nameKey ? `name:${nameKey}` : `inv:${invoice.id}`;
  return { key, name: displayName, nif };
}

function seedBucketsFromInvoices(
  invoices: readonly SupplierInvoice[],
): { buckets: Map<string, SupplierBucket>; invoiceKeyById: Map<string, string> } {
  const buckets = new Map<string, SupplierBucket>();
  const invoiceKeyById = new Map<string, string>();

  for (const inv of invoices) {
    const resolved = resolveInvoiceBucketKey(inv);
    invoiceKeyById.set(inv.id, resolved.key);
    const existing = buckets.get(resolved.key);
    if (existing) {
      existing.invoices.push(inv);
      if (inv.supplierName && inv.supplierName.length > existing.supplierName.length) {
        existing.supplierName = inv.supplierName.trim();
      }
      continue;
    }
    buckets.set(resolved.key, {
      supplierKey: resolved.key,
      supplierName: resolved.name,
      supplierNif: resolved.nif,
      searchLabels: [resolved.name, inv.fromName, inv.fromEmail].filter(Boolean),
      bbvaEntries: [],
      invoices: [inv],
    });
  }

  return { buckets, invoiceKeyById };
}

function findBucketKeyFromLearnedPatterns(
  entry: AdminBbvaEntry,
  buckets: ReadonlyMap<string, SupplierBucket>,
  patterns: readonly LearnedReconciliationPattern[],
): string | null {
  const bbvaKey = normalizeBbvaPatternKey(entry.supplierName, entry.description);
  if (!bbvaKey) return null;

  for (const pattern of patterns) {
    if (pattern.bbvaKey !== bbvaKey) continue;
    if (pattern.supplierNifKey && buckets.has(`nif:${pattern.supplierNifKey}`)) {
      return `nif:${pattern.supplierNifKey}`;
    }
    if (pattern.supplierNameKey && buckets.has(`name:${pattern.supplierNameKey}`)) {
      return `name:${pattern.supplierNameKey}`;
    }
    for (const bucket of buckets.values()) {
      if (pattern.supplierNifKey && bucket.supplierNif === pattern.supplierNifKey) {
        return bucket.supplierKey;
      }
    }
  }
  return null;
}

function findBucketKeyForBbva(params: {
  entry: AdminBbvaEntry;
  buckets: ReadonlyMap<string, SupplierBucket>;
  invoiceKeyById: ReadonlyMap<string, string>;
  learnedPatterns: readonly LearnedReconciliationPattern[];
}): string {
  const { entry, buckets, invoiceKeyById, learnedPatterns } = params;
  for (const invId of entry.linkedInvoiceIds) {
    const linkedKey = invoiceKeyById.get(invId);
    if (linkedKey && buckets.has(linkedKey)) return linkedKey;
  }

  const learnedKey = findBucketKeyFromLearnedPatterns(entry, buckets, learnedPatterns);
  if (learnedKey) return learnedKey;

  const bbvaLabel = `${entry.supplierName} ${entry.description}`;
  for (const bucket of buckets.values()) {
    if (bucket.invoices.length === 0) continue;
    if (hasSupplierOverlap(bbvaLabel, bucket.searchLabels.join(" "), "")) {
      return bucket.supplierKey;
    }
  }

  const fallbackName = entry.supplierName.trim() || entry.description.slice(0, 48).trim();
  const normalized = normalizeBbvaPatternKey(entry.supplierName, entry.description);
  return normalized ? `bbva:${normalized}` : `bbva:${fallbackName.toLowerCase()}`;
}

function classifyBucketStatus(params: {
  deltaEur: number;
  bbvaCount: number;
  invoicesCount: number;
  unmatchedBbvaCount: number;
  unlinkedInvoicesCount: number;
  hasPartialOrAcceptedDiff: boolean;
}): SupplierAuditStatus {
  const {
    deltaEur,
    bbvaCount,
    invoicesCount,
    unmatchedBbvaCount,
    unlinkedInvoicesCount,
    hasPartialOrAcceptedDiff,
  } = params;
  if (deltaEur > 1.0 && (hasPartialOrAcceptedDiff || (invoicesCount > 0 && invoicesCount >= bbvaCount))) {
    return "possible_overpayment";
  }
  if (unmatchedBbvaCount > 0 || deltaEur > 1.0) {
    return "missing_invoices";
  }
  if (unlinkedInvoicesCount > 0 || deltaEur < -1.0) {
    return "invoices_without_payment";
  }
  return "balanced";
}

function buildAuditItem(bucket: SupplierBucket): SupplierAuditItem {
  const bbvaTotalEur = roundCurrency(
    bucket.bbvaEntries.reduce((acc, e) => acc + Math.abs(e.amount), 0),
  );
  const invoicesTotalEur = roundCurrency(
    bucket.invoices.reduce((acc, inv) => acc + (inv.totalEur ?? 0), 0),
  );
  const deltaEur = roundCurrency(bbvaTotalEur - invoicesTotalEur);

  const unmatchedBbva = bucket.bbvaEntries
    .filter((e) => e.invoiceMatchStatus === "unmatched" || e.invoiceMatchStatus === "partial")
    .map((e) => ({
      id: e.id,
      date: e.date,
      description: e.supplierName || e.description,
      amountEur: roundCurrency(Math.abs(e.amount)),
      partialMissingEur:
        e.invoiceMatchStatus === "partial"
          ? roundCurrency(Math.max(0, Math.abs(e.amount) - e.linkedInvoicesTotalEur))
          : null,
    }));

  const unlinkedInvoices = bucket.invoices
    .filter((inv) => inv.linkedBbvaIds.length === 0)
    .map((inv) => ({
      id: inv.id,
      date: inv.invoiceDateMs ?? inv.emailDateMs,
      invoiceNumber: inv.invoiceNumber,
      totalEur: roundCurrency(inv.totalEur ?? 0),
    }));

  const hasPartialOrAcceptedDiff = bucket.bbvaEntries.some(
    (e) => e.invoiceMatchStatus === "partial" || e.invoiceDifferenceAccepted,
  );
  const status = classifyBucketStatus({
    deltaEur,
    bbvaCount: bucket.bbvaEntries.length,
    invoicesCount: bucket.invoices.length,
    unmatchedBbvaCount: unmatchedBbva.length,
    unlinkedInvoicesCount: unlinkedInvoices.length,
    hasPartialOrAcceptedDiff,
  });

  return {
    supplierKey: bucket.supplierKey,
    supplierName: bucket.supplierName,
    supplierNif: bucket.supplierNif,
    status,
    bbvaCount: bucket.bbvaEntries.length,
    bbvaTotalEur,
    invoicesCount: bucket.invoices.length,
    invoicesTotalEur,
    deltaEur,
    unmatchedBbva,
    unlinkedInvoices,
    aiInsight: null,
  };
}

export function aggregateSupplierAnnualAudit(params: {
  bbvaOutflows: readonly AdminBbvaEntry[];
  activeInvoices: readonly SupplierInvoice[];
  learnedPatterns: readonly LearnedReconciliationPattern[];
}): SupplierAuditItem[] {
  const { buckets, invoiceKeyById } = seedBucketsFromInvoices(params.activeInvoices);

  for (const entry of params.bbvaOutflows) {
    if (entry.invoiceMatchStatus === "not_required") continue;
    const key = findBucketKeyForBbva({
      entry,
      buckets,
      invoiceKeyById,
      learnedPatterns: params.learnedPatterns,
    });
    const existing = buckets.get(key);
    if (existing) {
      existing.bbvaEntries.push(entry);
    } else {
      buckets.set(key, {
        supplierKey: key,
        supplierName: entry.supplierName.trim() || entry.description.slice(0, 48).trim(),
        supplierNif: null,
        searchLabels: [entry.supplierName, entry.description].filter(Boolean),
        bbvaEntries: [entry],
        invoices: [],
      });
    }
  }

  return Array.from(buckets.values())
    .map(buildAuditItem)
    .sort((a, b) => {
      const aIssue = a.status === "balanced" ? 1 : 0;
      const bIssue = b.status === "balanced" ? 1 : 0;
      if (aIssue !== bIssue) return aIssue - bIssue;
      return Math.abs(b.deltaEur) - Math.abs(a.deltaEur);
    });
}

function summarizeAuditSuppliers(suppliers: readonly SupplierAuditItem[]) {
  const missing = suppliers.filter((s) => s.status === "missing_invoices");
  const overpaid = suppliers.filter((s) => s.status === "possible_overpayment");
  const unlinkedOnly = suppliers.filter((s) => s.status === "invoices_without_payment");

  return {
    totalSuppliers: suppliers.length,
    suppliersWithIssues: suppliers.filter((s) => s.status !== "balanced").length,
    missingInvoicesSuppliers: missing.length,
    missingInvoicesEur: roundCurrency(missing.reduce((acc, s) => acc + Math.max(0, s.deltaEur), 0)),
    possibleOverpaymentSuppliers: overpaid.length,
    possibleOverpaymentEur: roundCurrency(
      overpaid.reduce((acc, s) => acc + Math.max(0, s.deltaEur), 0),
    ),
    invoicesWithoutPaymentSuppliers: unlinkedOnly.length,
    invoicesWithoutPaymentEur: roundCurrency(
      unlinkedOnly.reduce((acc, s) => acc + Math.abs(Math.min(0, s.deltaEur)), 0),
    ),
  };
}

/**
 * Generates an annual per-supplier reconciliation audit combining exact deterministic totals
 * (missing invoices, possible overpayments, invoices without bank payments) with Gemini AI insights.
 */
export function getSupplierAnnualAudit(
  db: Db,
  input: AdminSupplierAnnualAuditInput,
  aiConfig?: EmailInvoicesEnvConfig,
): ResultAsync<AdminSupplierAnnualAuditResponse, ApiError> {
  const fromMs = Date.UTC(input.year, 0, 1, 0, 0, 0);
  const toMs = Date.UTC(input.year, 11, 31, 23, 59, 59, 999);

  return ResultAsync.combine([
    listAdminBbvaEntries(db, { fromMs, toMs }),
    listSupplierInvoices(db, { fromMs, toMs }),
    fromMongoPromise(
      loadLearnedReconciliationPatterns(db),
      "Failed to load learned patterns for annual audit",
    ),
  ]).andThen(([bbvaRes, invoicesRes, learnedPatterns]) => {
    const bbvaOutflows = bbvaRes.items.filter((e) => e.amount < 0);
    const activeInvoices = invoicesRes.items.filter(
      (i) => i.status !== "discarded" && i.status !== "missing_attachment" && Boolean(i.fileId),
    );
    const baseSuppliers = aggregateSupplierAnnualAudit({
      bbvaOutflows,
      activeInvoices,
      learnedPatterns,
    });

    return fromMongoPromise(
      runSupplierAnnualAuditAi({ year: input.year, suppliers: baseSuppliers, config: aiConfig }),
      "Failed to run AI annual supplier audit",
    ).map((aiResult) => {
      const suppliers = baseSuppliers.map((s) => ({
        ...s,
        aiInsight: aiResult.insightsByKey.get(s.supplierKey) ?? null,
      }));
      return adminSupplierAnnualAuditResponseSchema.parse({
        year: input.year,
        summary: summarizeAuditSuppliers(suppliers),
        aiAvailable: Boolean(aiConfig?.geminiApiKey),
        aiSummary: aiResult.summary,
        aiPriorityActions: aiResult.priorityActions,
        aiError: aiResult.error,
        suppliers,
      });
    });
  });
}
