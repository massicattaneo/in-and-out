import {
  roundCurrency,
  sumCurrency,
  type AdminBbvaEntry,
  type ReconciliationSuggestion,
  type SupplierInvoice,
} from "@in-and-out/domain";
import type { LearnedReconciliationPattern } from "./learnedPatterns.js";
import { collectOneToOneSuggestions, type RankedSuggestion } from "./oneToOneSuggestions.js";
import {
  AMOUNT_TOLERANCE_EXACT,
  AMOUNT_TOLERANCE_GROUP,
  DAY_MS,
  findSubsetsMatchingTarget,
  MAX_GROUP_SIZE,
} from "./subsetSearch.js";
import { hasSupplierOverlap } from "./supplierMatching.js";

const MAX_GROUP_DATE_GAP_DAYS = 90;
const MAX_ONE_TO_MANY_FUTURE_INVOICE_DAYS = 3;
const MAX_MANY_TO_ONE_PREPAYMENT_DAYS = 30;

function isValidGroupSubsetSum(subsetLength: number, diffEur: number): boolean {
  if (subsetLength >= 3) return diffEur === 0;
  return diffEur <= AMOUNT_TOLERANCE_GROUP;
}

function buildOneToManySuggestion(
  bbva: AdminBbvaEntry,
  remainingTarget: number,
  subset: readonly SupplierInvoice[],
): RankedSuggestion {
  const sumInvoices = sumCurrency(subset.map((inv) => inv.totalEur ?? 0));
  const diffEur = roundCurrency(Math.abs(remainingTarget - sumInvoices));
  const avgDateDiffDays =
    subset.reduce(
      (acc, inv) => acc + Math.abs(bbva.date - (inv.invoiceDateMs ?? inv.emailDateMs)) / DAY_MS,
      0,
    ) / subset.length;
  const score = (diffEur <= AMOUNT_TOLERANCE_EXACT ? 92 : 82) + (avgDateDiffDays <= 10 ? 5 : 0);
  const reasons = [
    `1 pago BBVA = ${subset.length} facturas`,
    "Mismo proveedor",
    diffEur === 0 ? "Suma exacta" : `Dif. ${diffEur.toFixed(2)} €`,
  ];

  return {
    kind: "1_to_n",
    bbvaIds: [bbva.id],
    invoiceIds: subset.map((i) => i.id),
    bbvaTotalEur: remainingTarget,
    invoicesTotalEur: sumInvoices,
    diffEur,
    score,
    reason: reasons.join(" · "),
    acceptDifference: false,
    avgDateDiffDays,
  };
}

function collectOneToManySuggestions(
  openBbva: readonly AdminBbvaEntry[],
  openInvoices: readonly SupplierInvoice[],
  pushSuggestion: (suggestion: RankedSuggestion) => void,
): void {
  for (const bbva of openBbva) {
    const remainingTarget = roundCurrency(
      Math.max(0, Math.abs(bbva.amount) - bbva.linkedInvoicesTotalEur),
    );
    if (remainingTarget < 1) continue;

    const bbvaLabel = `${bbva.supplierName} ${bbva.description}`;
    const supplierMatchedInvoices = openInvoices.filter((inv) => {
      const invDate = inv.invoiceDateMs ?? inv.emailDateMs;
      const ageDays = (bbva.date - invDate) / DAY_MS;
      if (ageDays < -MAX_ONE_TO_MANY_FUTURE_INVOICE_DAYS || ageDays > MAX_GROUP_DATE_GAP_DAYS) {
        return false;
      }
      return hasSupplierOverlap(
        bbvaLabel,
        `${inv.supplierName ?? ""} ${inv.fromName}`,
        inv.fromEmail,
      );
    });

    if (supplierMatchedInvoices.length < 2) continue;

    const candidateSubsets = findSubsetsMatchingTarget({
      items: supplierMatchedInvoices,
      getAmount: (inv) => inv.totalEur!,
      targetEur: remainingTarget,
      maxSize: MAX_GROUP_SIZE,
      tolerance: AMOUNT_TOLERANCE_GROUP,
      maxResults: 3,
    }).filter((subset) => {
      const sumInvoices = sumCurrency(subset.map((inv) => inv.totalEur ?? 0));
      return isValidGroupSubsetSum(
        subset.length,
        roundCurrency(Math.abs(remainingTarget - sumInvoices)),
      );
    });

    if (candidateSubsets.length !== 1) continue;
    pushSuggestion(buildOneToManySuggestion(bbva, remainingTarget, candidateSubsets[0]!));
  }
}

function collectManyToOneSuggestions(
  openBbva: readonly AdminBbvaEntry[],
  openInvoices: readonly SupplierInvoice[],
  pushSuggestion: (suggestion: RankedSuggestion) => void,
): void {
  const unlinkedBbva = openBbva.filter((b) => b.linkedInvoiceIds.length === 0);
  for (const inv of openInvoices) {
    const target = roundCurrency(inv.totalEur!);
    if (target < 1) continue;
    const invDate = inv.invoiceDateMs ?? inv.emailDateMs;
    const invLabel = `${inv.supplierName ?? ""} ${inv.fromName}`;

    const supplierMatchedBbva = unlinkedBbva.filter((b) => {
      const paymentOffsetDays = (b.date - invDate) / DAY_MS;
      if (
        paymentOffsetDays < -MAX_MANY_TO_ONE_PREPAYMENT_DAYS ||
        paymentOffsetDays > MAX_GROUP_DATE_GAP_DAYS
      ) {
        return false;
      }
      return hasSupplierOverlap(`${b.supplierName} ${b.description}`, invLabel, inv.fromEmail);
    });

    if (supplierMatchedBbva.length < 2) continue;

    const candidateSubsets = findSubsetsMatchingTarget({
      items: supplierMatchedBbva,
      getAmount: (b) => Math.abs(b.amount),
      targetEur: target,
      maxSize: MAX_GROUP_SIZE,
      tolerance: AMOUNT_TOLERANCE_GROUP,
      maxResults: 3,
    }).filter((subset) => {
      const sumBbva = sumCurrency(subset.map((b) => Math.abs(b.amount)));
      return isValidGroupSubsetSum(subset.length, roundCurrency(Math.abs(target - sumBbva)));
    });

    if (candidateSubsets.length !== 1) continue;

    const subset = candidateSubsets[0]!;
    const sumBbva = sumCurrency(subset.map((b) => Math.abs(b.amount)));
    const diffEur = roundCurrency(Math.abs(target - sumBbva));
    const avgDateDiffDays =
      subset.reduce((acc, b) => acc + Math.abs(b.date - invDate) / DAY_MS, 0) / subset.length;

    const score = (diffEur <= AMOUNT_TOLERANCE_EXACT ? 90 : 80) + (avgDateDiffDays <= 10 ? 5 : 0);
    const reasons = [
      `${subset.length} pagos BBVA = 1 factura`,
      "Mismo proveedor",
      diffEur === 0 ? "Suma exacta" : `Dif. ${diffEur.toFixed(2)} €`,
    ];

    pushSuggestion({
      kind: "n_to_1",
      bbvaIds: subset.map((b) => b.id),
      invoiceIds: [inv.id],
      bbvaTotalEur: sumBbva,
      invoicesTotalEur: target,
      diffEur,
      score,
      reason: reasons.join(" · "),
      acceptDifference: false,
      avgDateDiffDays,
    });
  }
}

function selectNonConflictingSuggestions(
  rawSuggestions: RankedSuggestion[],
): ReconciliationSuggestion[] {
  rawSuggestions.sort(
    (a, b) => b.score - a.score || a.diffEur - b.diffEur || a.avgDateDiffDays - b.avgDateDiffDays,
  );

  const usedBbva = new Set<string>();
  const usedInvoices = new Set<string>();
  const finalSuggestions: ReconciliationSuggestion[] = [];

  for (const s of rawSuggestions) {
    if (s.bbvaIds.some((id) => usedBbva.has(id))) continue;
    if (s.invoiceIds.some((id) => usedInvoices.has(id))) continue;
    for (const id of s.bbvaIds) usedBbva.add(id);
    for (const id of s.invoiceIds) usedInvoices.add(id);
    finalSuggestions.push({
      kind: s.kind,
      bbvaIds: s.bbvaIds,
      invoiceIds: s.invoiceIds,
      bbvaTotalEur: s.bbvaTotalEur,
      invoicesTotalEur: s.invoicesTotalEur,
      diffEur: s.diffEur,
      score: s.score,
      reason: s.reason,
      acceptDifference: s.acceptDifference,
    });
    if (finalSuggestions.length >= 25) break;
  }

  return finalSuggestions;
}

/**
 * High-precision matching engine detecting 1:1 (including historically learned pairings and
 * accepted differences), 1:N, and N:1 reconciliation suggestions.
 */
export function computeReconciliationSuggestions(
  bbvaEntries: readonly AdminBbvaEntry[],
  invoices: readonly SupplierInvoice[],
  learnedPatterns: readonly LearnedReconciliationPattern[] = [],
): ReconciliationSuggestion[] {
  const rawSuggestions: RankedSuggestion[] = [];
  const seenKeys = new Set<string>();

  const pushSuggestion = (s: RankedSuggestion) => {
    const key = `${s.kind}|${[...s.bbvaIds].sort().join(",")}|${[...s.invoiceIds].sort().join(",")}`;
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    rawSuggestions.push(s);
  };

  const openBbva = bbvaEntries.filter(
    (b) =>
      b.amount < 0 && (b.invoiceMatchStatus === "unmatched" || b.invoiceMatchStatus === "partial"),
  );
  const openInvoices = invoices.filter(
    (inv) =>
      inv.status !== "discarded" &&
      inv.linkedBbvaIds.length === 0 &&
      typeof inv.totalEur === "number" &&
      inv.totalEur > 0,
  );

  collectOneToOneSuggestions({
    openBbva,
    openInvoices,
    allBbva: bbvaEntries,
    allInvoices: invoices,
    learnedPatterns,
    pushSuggestion,
  });
  collectOneToManySuggestions(openBbva, openInvoices, pushSuggestion);
  collectManyToOneSuggestions(openBbva, openInvoices, pushSuggestion);

  return selectNonConflictingSuggestions(rawSuggestions);
}
