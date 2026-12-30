import { normalizeSupplierEmail } from "./supplierContacts.js";

export type SupplierDuplicateReason = "nif" | "email" | "phone" | "name";

export interface SupplierMatchCandidate {
  id: string;
  name: string;
  nif?: string | null;
  aliases?: readonly string[];
  billingEmail?: string | null;
  phone?: string | null;
  whatsapp?: string | null;
  website?: string | null;
  contactSource?: string | null;
  manualLockedFields?: readonly string[];
  createdAt?: number;
}

export interface DuplicateSupplierCluster<T extends SupplierMatchCandidate = SupplierMatchCandidate> {
  primary: T;
  duplicates: T[];
  reasons: SupplierDuplicateReason[];
}

const TRAILING_LEGAL_SUFFIX_RE =
  /(?:\s+(?:sociedad\s+limitada(?:\s+unipersonal)?|sociedad\s+anonima(?:\s+unipersonal)?|s\s+l\s+u|s\s+l\s+l|s\s+l\s+p|s\s+l\s+n\s+e|s\s+a\s+u|s\s+a\s+r\s+l|s\s+r\s+l|s\s+c\s+p|s\s+a|s\s+l|s\s+c|slu|sll|slp|slne|sau|sarl|srl|scp|sl|sa|sc|ltd|limited|llc|inc|gmbh|sas|bv|nv|spa))+$/;

const PAYMENT_AGGREGATOR_PREFIXES = new Set([
  "paypal",
  "sumup",
  "sq",
  "iz",
  "izettle",
  "zettle",
  "stripe",
  "mypos",
  "sp",
  "crv",
  "wl",
  "fs",
  "ls",
  "tst",
  "bizum",
]);

const AMAZON_BRAND_RE =
  /^(?:www\s+)?(?:amazon(?:\s+(?:eu|es|com|prime|business|marketplace|mktp|payments|retail|servicios))?|amzn(?:\s+mktp(?:\s+es)?)?)$/;
const META_BRAND_RE = /^(?:facebk|facebook|meta\s+platforms(?:\s+ireland)?)$/;
const TEMU_BRAND_RE = /^(?:www\s+)?temu(?:\s+com)?$/;

function stripAccentsAndPunctuation(raw: string): string {
  return raw
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function isCardReferenceToken(token: string): boolean {
  const cleaned = token.replace(/^[#*]+|[.,;]+$/g, "");
  if (!cleaned || !/\d/.test(cleaned)) return false;
  if (/^\d{4,}$/.test(cleaned)) return true;
  if (/^\d{2,}(?:-\d{2,})+$/.test(cleaned)) return true;
  const digitCount = cleaned.replace(/\D/g, "").length;
  return cleaned.length >= 6 && digitCount >= 2 && /^[A-Za-z0-9._/-]+$/.test(cleaned);
}

function stripStarTransactionSuffix(value: string): string {
  const starIdx = value.indexOf("*");
  if (starIdx < 3) return value;
  const prefix = value.slice(0, starIdx).trim();
  const suffix = value.slice(starIdx + 1).trim();
  const firstToken = suffix.split(/\s+/)[0] ?? "";
  const normPrefix = stripAccentsAndPunctuation(prefix);
  if (normPrefix.length < 3 || PAYMENT_AGGREGATOR_PREFIXES.has(normPrefix)) return value;
  if (!firstToken || !/\d/.test(firstToken) || !/^[A-Za-z0-9._/-]+$/.test(firstToken)) return value;
  return prefix;
}

/**
 * Strips per-transaction card reference codes such as `AMAZON* 404-2621950-42`,
 * `AMAZON* 4M3IG7MO5`, or `Amazon Prime*KL86L34I5` while preserving payment-aggregator
 * descriptors like `PAYPAL *MERCHANT`.
 */
export function stripCardTransactionReference(raw: string): string {
  let value = stripStarTransactionSuffix(raw.trim().replace(/\s+/g, " "));
  if (!value) return "";

  for (let i = 0; i < 2; i += 1) {
    const lastSpace = value.lastIndexOf(" ");
    if (lastSpace < 4) break;
    const head = value.slice(0, lastSpace).trim();
    const tail = value.slice(lastSpace + 1).trim();
    if (
      head.length < 4 ||
      PAYMENT_AGGREGATOR_PREFIXES.has(stripAccentsAndPunctuation(head)) ||
      !isCardReferenceToken(tail)
    ) {
      break;
    }
    value = head;
  }

  return value;
}

export function canonicalizeKnownSupplierBrand(normalized: string): string {
  if (AMAZON_BRAND_RE.test(normalized)) return "amazon";
  if (META_BRAND_RE.test(normalized)) return "meta platforms";
  if (TEMU_BRAND_RE.test(normalized)) return "temu";
  return normalized;
}

export function normalizeNifMatchKey(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  return cleaned.length >= 6 ? cleaned : null;
}

export function normalizeSupplierLegalNameKey(name: string | null | undefined): string | null {
  if (!name) return null;
  const cleaned = stripAccentsAndPunctuation(stripCardTransactionReference(name));
  if (cleaned.length < 4) return null;
  const stripped = cleaned.replace(TRAILING_LEGAL_SUFFIX_RE, "").trim();
  const base = stripped.length >= 4 ? stripped : cleaned;
  return canonicalizeKnownSupplierBrand(base);
}

export function normalizePhoneMatchKey(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let digits = raw.replace(/\D/g, "");
  if (digits.startsWith("00") && digits.length >= 11) {
    digits = digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith("34") && /^[6789]/.test(digits[2] ?? "")) {
    digits = digits.slice(2);
  }
  return digits.length >= 9 ? digits : null;
}

export function extractSupplierPhoneMatchKeys(supplier: {
  phone?: string | null;
  whatsapp?: string | null;
}): string[] {
  const keys = new Set<string>();
  const phoneKey = normalizePhoneMatchKey(supplier.phone);
  if (phoneKey) keys.add(phoneKey);
  const waKey = normalizePhoneMatchKey(supplier.whatsapp);
  if (waKey) keys.add(waKey);
  return Array.from(keys);
}

export function haveConflictingNifs(
  a: string | null | undefined,
  b: string | null | undefined,
): boolean {
  const nifA = normalizeNifMatchKey(a);
  const nifB = normalizeNifMatchKey(b);
  return Boolean(nifA && nifB && nifA !== nifB);
}

function sharesSupplierPhone(
  a: Omit<SupplierMatchCandidate, "id">,
  b: Omit<SupplierMatchCandidate, "id">,
): boolean {
  const phonesA = extractSupplierPhoneMatchKeys(a);
  if (phonesA.length === 0) return false;
  const phonesB = new Set(extractSupplierPhoneMatchKeys(b));
  return phonesA.some((key) => phonesB.has(key));
}

export function findDuplicateSupplierReason(
  a: Omit<SupplierMatchCandidate, "id">,
  b: Omit<SupplierMatchCandidate, "id">,
): SupplierDuplicateReason | null {
  if (haveConflictingNifs(a.nif, b.nif)) return null;

  const nifA = normalizeNifMatchKey(a.nif);
  if (nifA && nifA === normalizeNifMatchKey(b.nif)) return "nif";

  const emailA = normalizeSupplierEmail(a.billingEmail);
  if (emailA && emailA === normalizeSupplierEmail(b.billingEmail)) return "email";

  if (sharesSupplierPhone(a, b)) return "phone";

  const nameA = normalizeSupplierLegalNameKey(a.name);
  if (nameA && nameA === normalizeSupplierLegalNameKey(b.name)) return "name";

  return null;
}

function scorePrimaryCandidate(candidate: SupplierMatchCandidate): number {
  let score = 0;
  if (candidate.contactSource === "manual") score += 40;
  else if (candidate.contactSource === "invoice_ai") score += 10;
  if ((candidate.manualLockedFields?.length ?? 0) > 0) score += 20;
  if (normalizeNifMatchKey(candidate.nif)) score += 15;
  if (normalizeSupplierEmail(candidate.billingEmail)) score += 8;
  if (normalizePhoneMatchKey(candidate.whatsapp)) score += 5;
  if (normalizePhoneMatchKey(candidate.phone)) score += 4;
  if (candidate.website) score += 2;
  if (stripCardTransactionReference(candidate.name) === candidate.name.trim()) score += 3;
  return score;
}

function sortClusterByPriority<T extends SupplierMatchCandidate>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => {
    const scoreDiff = scorePrimaryCandidate(b) - scorePrimaryCandidate(a);
    if (scoreDiff !== 0) return scoreDiff;
    return (a.createdAt ?? 0) - (b.createdAt ?? 0) || a.name.localeCompare(b.name, "es");
  });
}

interface MutableCluster<T extends SupplierMatchCandidate> {
  members: T[];
  reasons: Set<SupplierDuplicateReason>;
}

function collectMatchingClusters<T extends SupplierMatchCandidate>(
  clusters: readonly MutableCluster<T>[],
  item: T,
): Array<{ index: number; reasons: SupplierDuplicateReason[] }> {
  const hits: Array<{ index: number; reasons: SupplierDuplicateReason[] }> = [];
  for (let i = 0; i < clusters.length; i += 1) {
    const cluster = clusters[i]!;
    if (cluster.members.some((m) => haveConflictingNifs(m.nif, item.nif))) continue;
    const matchedReasons: SupplierDuplicateReason[] = [];
    for (const member of cluster.members) {
      const reason = findDuplicateSupplierReason(member, item);
      if (reason && !matchedReasons.includes(reason)) matchedReasons.push(reason);
    }
    if (matchedReasons.length > 0) hits.push({ index: i, reasons: matchedReasons });
  }
  return hits;
}

function canMergeClusterInto<T extends SupplierMatchCandidate>(
  base: MutableCluster<T>,
  extra: MutableCluster<T>,
): boolean {
  return !base.members.some((a) => extra.members.some((b) => haveConflictingNifs(a.nif, b.nif)));
}

export function findDuplicateSupplierClusters<T extends SupplierMatchCandidate>(
  suppliers: readonly T[],
): DuplicateSupplierCluster<T>[] {
  const clusters: MutableCluster<T>[] = [];

  for (const supplier of suppliers) {
    const hits = collectMatchingClusters(clusters, supplier);
    if (hits.length === 0) {
      clusters.push({ members: [supplier], reasons: new Set() });
      continue;
    }
    const base = clusters[hits[0]!.index]!;
    base.members.push(supplier);
    for (const r of hits[0]!.reasons) base.reasons.add(r);

    for (let h = hits.length - 1; h >= 1; h -= 1) {
      const hit = hits[h]!;
      const extra = clusters[hit.index]!;
      if (!canMergeClusterInto(base, extra)) continue;
      base.members.push(...extra.members);
      for (const r of extra.reasons) base.reasons.add(r);
      for (const r of hit.reasons) base.reasons.add(r);
      clusters.splice(hit.index, 1);
    }
  }

  return clusters
    .filter((cluster) => cluster.members.length > 1)
    .map((cluster) => {
      const ordered = sortClusterByPriority(cluster.members);
      return {
        primary: ordered[0]!,
        duplicates: ordered.slice(1),
        reasons: Array.from(cluster.reasons),
      };
    });
}
