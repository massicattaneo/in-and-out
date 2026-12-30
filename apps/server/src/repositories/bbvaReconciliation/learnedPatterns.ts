import {
  canonicalizeKnownSupplierBrand,
  normalizeSupplierLegalNameKey,
  roundCurrency,
  stripCardTransactionReference,
  type AdminBbvaEntry,
  type SupplierInvoice,
} from "@in-and-out/domain";
import { ObjectId, type Db } from "mongodb";
import { normalizeNifKey } from "../emailInvoiceSync/invoiceDeduplication.js";
import { SUPPLIER_INVOICES_COLLECTION } from "../emailInvoiceSync/invoiceStorage.js";
import { normalizeLinkedIdArray } from "../vatCalculator.js";

export interface LearnedReconciliationPattern {
  bbvaKey: string;
  supplierNifKey: string | null;
  supplierNameKey: string | null;
  supplierDisplayName?: string | null;
  acceptDifference: boolean;
  acceptedDiffEur: number | null;
}

const GENERIC_BBVA_KEYS = new Set([
  "transferencias",
  "transferencia",
  "adeudo a su cargo",
  "pago con tarjeta",
  "varios",
  "servicios varios",
  "compra",
]);

function stripAccentsAndPunctuation(raw: string): string {
  return raw
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeBbvaPatternKey(supplierName: string, description: string): string | null {
  const fromSupplier = stripAccentsAndPunctuation(stripCardTransactionReference(supplierName));
  if (fromSupplier.length >= 4 && !GENERIC_BBVA_KEYS.has(fromSupplier)) {
    const canonical = canonicalizeKnownSupplierBrand(fromSupplier);
    if (canonical.length >= 5 || canonical !== fromSupplier) return canonical;
  }

  const cleanedDesc = description
    .replace(/^transferencias?\s*,?\s*/i, "")
    .replace(/^adeudo\s+a\s+su\s+cargo\s*,?\s*(?:n\s*\d+\s*)?/i, "")
    .replace(/^pago\s+con\s+tarjeta[^,]*,?\s*\*+\d+\s*/i, "");
  const normalized = stripAccentsAndPunctuation(stripCardTransactionReference(cleanedDesc));
  if (normalized.length < 4 || GENERIC_BBVA_KEYS.has(normalized)) return null;
  const canonical = canonicalizeKnownSupplierBrand(normalized);
  return canonical.length >= 5 || canonical !== normalized ? canonical : null;
}

export function normalizeSupplierNameKey(name: string | null | undefined): string | null {
  return normalizeSupplierLegalNameKey(name);
}

function resolveDocInvoiceTotal(doc: Record<string, unknown>): number | null {
  if (typeof doc.totalEur === "number" && Number.isFinite(doc.totalEur) && doc.totalEur > 0) {
    return roundCurrency(doc.totalEur);
  }
  if (typeof doc.baseEur === "number" && typeof doc.vatEur === "number") {
    const irpf = typeof doc.irpfEur === "number" ? doc.irpfEur : 0;
    return roundCurrency(Math.max(0, doc.baseEur + doc.vatEur - irpf));
  }
  return null;
}

function readLinkedInvoiceIds(doc: Record<string, unknown>): string[] {
  const arr = Array.isArray(doc.linkedInvoiceIds)
    ? doc.linkedInvoiceIds.filter((v): v is string => typeof v === "string")
    : undefined;
  const single = typeof doc.linkedInvoiceId === "string" ? doc.linkedInvoiceId : null;
  return normalizeLinkedIdArray(arr, single);
}

function readTrimmedString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function buildPatternFromLinkedPair(
  bbvaDoc: Record<string, unknown>,
  invDoc: Record<string, unknown>,
): LearnedReconciliationPattern | null {
  const bbvaKey = normalizeBbvaPatternKey(
    readTrimmedString(bbvaDoc.supplierName) ?? "",
    readTrimmedString(bbvaDoc.description) ?? "",
  );
  if (!bbvaKey) return null;

  const supplierNifKey = normalizeNifKey(readTrimmedString(invDoc.supplierNif));
  const supplierDisplayName = readTrimmedString(invDoc.supplierName);
  const supplierNameKey = normalizeSupplierNameKey(supplierDisplayName);
  if (!supplierNifKey && !supplierNameKey) return null;

  const acceptDifference = bbvaDoc.invoiceDifferenceAccepted === true;
  const bbvaAmt = typeof bbvaDoc.amount === "number" ? Math.abs(bbvaDoc.amount) : null;
  const invTotal = resolveDocInvoiceTotal(invDoc);
  const acceptedDiffEur =
    acceptDifference && bbvaAmt !== null && invTotal !== null
      ? roundCurrency(bbvaAmt - invTotal)
      : null;

  return {
    bbvaKey,
    supplierNifKey,
    supplierNameKey,
    supplierDisplayName,
    acceptDifference,
    acceptedDiffEur,
  };
}

function buildDeduplicatedPatterns(
  bbvaDocs: readonly Record<string, unknown>[],
  invById: ReadonlyMap<string, Record<string, unknown>>,
): LearnedReconciliationPattern[] {
  const seen = new Set<string>();
  const patterns: LearnedReconciliationPattern[] = [];

  for (const bbvaDoc of bbvaDocs) {
    const linkedIds = readLinkedInvoiceIds(bbvaDoc);
    if (linkedIds.length !== 1) continue;
    const invDoc = invById.get(linkedIds[0]!);
    if (!invDoc) continue;

    const pattern = buildPatternFromLinkedPair(bbvaDoc, invDoc);
    if (!pattern) continue;

    const diffTag = pattern.acceptDifference ? String(pattern.acceptedDiffEur) : "exact";
    const key = `${pattern.bbvaKey}|${pattern.supplierNifKey ?? ""}|${pattern.supplierNameKey ?? ""}|${diffTag}`;
    if (seen.has(key)) continue;
    seen.add(key);
    patterns.push(pattern);
  }
  return patterns;
}

/**
 * Learns reusable BBVA -> Supplier pairing rules (including accepted amount differences)
 * directly from historically reconciled 1:1 pairs in MongoDB.
 */
export async function loadLearnedReconciliationPatterns(
  db: Db,
): Promise<LearnedReconciliationPattern[]> {
  const bbvaDocs = await db
    .collection<Record<string, unknown>>("bbva")
    .find(
      {
        amount: { $lt: 0 },
        $or: [{ "linkedInvoiceIds.0": { $exists: true } }, { linkedInvoiceId: { $ne: null } }],
      },
      {
        projection: {
          description: 1,
          supplierName: 1,
          amount: 1,
          linkedInvoiceIds: 1,
          linkedInvoiceId: 1,
          invoiceDifferenceAccepted: 1,
        },
      },
    )
    .sort({ date: -1 })
    .limit(500)
    .toArray();

  const validInvoiceIds = Array.from(
    new Set(bbvaDocs.flatMap(readLinkedInvoiceIds).filter((id) => ObjectId.isValid(id))),
  );
  if (validInvoiceIds.length === 0) return [];

  const invDocs = await db
    .collection<Record<string, unknown>>(SUPPLIER_INVOICES_COLLECTION)
    .find(
      { _id: { $in: validInvoiceIds.map((id) => new ObjectId(id)) }, status: { $ne: "discarded" } },
      { projection: { supplierNif: 1, supplierName: 1, totalEur: 1, baseEur: 1, vatEur: 1, irpfEur: 1 } },
    )
    .toArray();

  const invById = new Map<string, Record<string, unknown>>();
  for (const doc of invDocs) {
    if (doc._id) invById.set(String(doc._id), doc);
  }

  return buildDeduplicatedPatterns(bbvaDocs, invById);
}

function matchesPatternSupplier(
  pattern: LearnedReconciliationPattern,
  invNif: string | null,
  invName: string | null,
): boolean {
  const nifMatches = Boolean(invNif) && pattern.supplierNifKey === invNif;
  const nameMatches = Boolean(invName) && pattern.supplierNameKey === invName;
  return nifMatches || nameMatches;
}

function matchesAcceptedDifference(
  pattern: LearnedReconciliationPattern,
  signedDiff: number | null,
): boolean {
  if (!pattern.acceptDifference || pattern.acceptedDiffEur === null || signedDiff === null) {
    return false;
  }
  return Math.abs(signedDiff - pattern.acceptedDiffEur) <= 2.0;
}

/**
 * Matches a candidate (BBVA, Invoice) pair against historically learned manual pairings.
 */
export function findMatchingLearnedPattern(
  bbva: AdminBbvaEntry,
  inv: SupplierInvoice,
  patterns: readonly LearnedReconciliationPattern[],
): { matchedAlias: boolean; acceptedDiffMatch: boolean; acceptedDiffEur: number | null } {
  const bbvaKey =
    patterns.length > 0 ? normalizeBbvaPatternKey(bbva.supplierName, bbva.description) : null;
  if (!bbvaKey) {
    return { matchedAlias: false, acceptedDiffMatch: false, acceptedDiffEur: null };
  }

  const invNif = normalizeNifKey(inv.supplierNif);
  const invName = normalizeSupplierNameKey(inv.supplierName);
  const signedDiff =
    typeof inv.totalEur === "number" ? roundCurrency(Math.abs(bbva.amount) - inv.totalEur) : null;

  let matchedAlias = false;
  for (const pattern of patterns) {
    if (pattern.bbvaKey !== bbvaKey || !matchesPatternSupplier(pattern, invNif, invName)) continue;
    matchedAlias = true;
    if (matchesAcceptedDifference(pattern, signedDiff)) {
      return { matchedAlias: true, acceptedDiffMatch: true, acceptedDiffEur: pattern.acceptedDiffEur };
    }
  }

  return { matchedAlias, acceptedDiffMatch: false, acceptedDiffEur: null };
}
