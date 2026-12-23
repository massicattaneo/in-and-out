import {
  roundCurrency,
  sumCurrency,
  type AdminBbvaEntry,
  type ReconciliationSuggestion,
  type SupplierInvoice,
} from "@in-and-out/domain";
import {
  AMOUNT_TOLERANCE_CLOSE,
  AMOUNT_TOLERANCE_EXACT,
  AMOUNT_TOLERANCE_GROUP,
  DAY_MS,
  findSubsetsMatchingTarget,
  MAX_GROUP_SIZE,
} from "./subsetSearch.js";
import { hasInvoiceNumberInBbva, hasSupplierOverlap } from "./supplierMatching.js";

interface RankedSuggestion extends ReconciliationSuggestion {
  avgDateDiffDays: number;
}

interface ScoreContribution {
  points: number;
  reason: string;
}

interface OneToOneCandidateParams {
  bbva: AdminBbvaEntry;
  bbvaLabel: string;
  target: number;
  inv: SupplierInvoice;
  invoiceAmountFreq: ReadonlyMap<number, number>;
}

interface AnonymousMatchParams {
  target: number;
  invTotal: number;
  diffEur: number;
  diffDays: number;
  invoiceAmountFreq: ReadonlyMap<number, number>;
}

function scoreAmountMatch(diffEur: number, hasIdentityMatch: boolean): ScoreContribution | null {
  if (diffEur <= AMOUNT_TOLERANCE_EXACT) {
    return { points: 55, reason: "Importe exacto" };
  }
  if (diffEur <= AMOUNT_TOLERANCE_CLOSE) {
    return { points: 45, reason: "Importe exacto" };
  }
  if (hasIdentityMatch) {
    // Only allow fuzzy amount diff (0.06..1.00 €) when supplier or invoice number matches
    return { points: 25, reason: `Dif. ${diffEur.toFixed(2)} €` };
  }
  return null;
}

function scoreDateProximity(diffDays: number): ScoreContribution | null {
  if (diffDays <= 4) {
    return { points: 12, reason: "Fecha muy próxima" };
  }
  if (diffDays <= 12) {
    return { points: 6, reason: "Fecha próxima" };
  }
  return null;
}

function scoreIdentityMatches(
  bbva: AdminBbvaEntry,
  bbvaLabel: string,
  inv: SupplierInvoice,
): { hasIdentityMatch: boolean; points: number; reasons: string[] } {
  const invLabel = `${inv.supplierName ?? ""} ${inv.fromName}`;
  const supplierMatch = hasSupplierOverlap(bbvaLabel, invLabel, inv.fromEmail);
  const invoiceNumMatch = hasInvoiceNumberInBbva(bbva.description, inv.invoiceNumber);

  let points = 0;
  const reasons: string[] = [];
  if (invoiceNumMatch) {
    points += 45;
    reasons.push(`Nº ${inv.invoiceNumber}`);
  }
  if (supplierMatch) {
    points += 35;
    reasons.push("Proveedor coincide");
  }
  return { hasIdentityMatch: supplierMatch || invoiceNumMatch, points, reasons };
}

// Without supplier or invoice-number match, only accept unique, exact-cent matches very close in date
function passesStrictAnonymousMatch(params: AnonymousMatchParams): boolean {
  const { target, invTotal, diffEur, diffDays, invoiceAmountFreq } = params;
  if (diffEur > AMOUNT_TOLERANCE_EXACT || diffDays > 7) return false;
  if ((invoiceAmountFreq.get(invTotal) ?? 0) !== 1) return false;
  const isRoundMultipleOf10 = target % 10 === 0 && target <= 200;
  const hasDistinctCents = Math.round((target % 1) * 100) !== 0;
  if (diffDays > 3 && (isRoundMultipleOf10 || !hasDistinctCents)) return false;
  return true;
}

function evaluateOneToOneCandidate(params: OneToOneCandidateParams): RankedSuggestion | null {
  const { bbva, bbvaLabel, target, inv, invoiceAmountFreq } = params;
  const invTotal = roundCurrency(inv.totalEur!);
  const invDate = inv.invoiceDateMs ?? inv.emailDateMs;
  const diffDays = Math.abs(bbva.date - invDate) / DAY_MS;
  if (diffDays > 30) return null;

  const diffEur = roundCurrency(Math.abs(target - invTotal));
  if (diffEur > 1.0) return null;

  const identity = scoreIdentityMatches(bbva, bbvaLabel, inv);
  const amountScore = scoreAmountMatch(diffEur, identity.hasIdentityMatch);
  if (!amountScore) return null;

  if (
    !identity.hasIdentityMatch &&
    !passesStrictAnonymousMatch({ target, invTotal, diffEur, diffDays, invoiceAmountFreq })
  ) {
    return null;
  }

  const anonymousBonus = identity.hasIdentityMatch ? 0 : 10;
  const dateScore = scoreDateProximity(diffDays);
  const score = identity.points + amountScore.points + anonymousBonus + (dateScore?.points ?? 0);
  if (score < 70) return null;

  const reasons = [...identity.reasons, amountScore.reason];
  if (dateScore) reasons.push(dateScore.reason);

  return {
    kind: "1_to_1",
    bbvaIds: [bbva.id],
    invoiceIds: [inv.id],
    bbvaTotalEur: target,
    invoicesTotalEur: invTotal,
    diffEur,
    score,
    reason: reasons.join(" · "),
    avgDateDiffDays: diffDays,
  };
}

function collectOneToOneSuggestions(
  openBbva: readonly AdminBbvaEntry[],
  openInvoices: readonly SupplierInvoice[],
  invoiceAmountFreq: ReadonlyMap<number, number>,
  pushSuggestion: (suggestion: RankedSuggestion) => void,
): void {
  for (const bbva of openBbva) {
    if (bbva.linkedInvoiceIds.length > 0) continue;
    const target = roundCurrency(Math.abs(bbva.amount));
    const bbvaLabel = `${bbva.supplierName} ${bbva.description}`;

    for (const inv of openInvoices) {
      const suggestion = evaluateOneToOneCandidate({
        bbva,
        bbvaLabel,
        target,
        inv,
        invoiceAmountFreq,
      });
      if (suggestion) pushSuggestion(suggestion);
    }
  }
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
      if (Math.abs(bbva.date - invDate) > 30 * DAY_MS) return false;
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
      maxResults: 2,
    });

    for (const subset of candidateSubsets) {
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
        diffEur <= AMOUNT_TOLERANCE_EXACT ? "Suma exacta" : `Dif. ${diffEur.toFixed(2)} €`,
      ];

      pushSuggestion({
        kind: "1_to_n",
        bbvaIds: [bbva.id],
        invoiceIds: subset.map((i) => i.id),
        bbvaTotalEur: remainingTarget,
        invoicesTotalEur: sumInvoices,
        diffEur,
        score,
        reason: reasons.join(" · "),
        avgDateDiffDays,
      });
    }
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
      if (Math.abs(b.date - invDate) > 30 * DAY_MS) return false;
      return hasSupplierOverlap(`${b.supplierName} ${b.description}`, invLabel, inv.fromEmail);
    });

    if (supplierMatchedBbva.length < 2) continue;

    const candidateSubsets = findSubsetsMatchingTarget({
      items: supplierMatchedBbva,
      getAmount: (b) => Math.abs(b.amount),
      targetEur: target,
      maxSize: MAX_GROUP_SIZE,
      tolerance: AMOUNT_TOLERANCE_GROUP,
      maxResults: 2,
    });

    for (const subset of candidateSubsets) {
      const sumBbva = sumCurrency(subset.map((b) => Math.abs(b.amount)));
      const diffEur = roundCurrency(Math.abs(target - sumBbva));
      const avgDateDiffDays =
        subset.reduce((acc, b) => acc + Math.abs(b.date - invDate) / DAY_MS, 0) / subset.length;

      const score = (diffEur <= AMOUNT_TOLERANCE_EXACT ? 90 : 80) + (avgDateDiffDays <= 10 ? 5 : 0);
      const reasons = [
        `${subset.length} pagos BBVA = 1 factura`,
        "Mismo proveedor",
        diffEur <= AMOUNT_TOLERANCE_EXACT ? "Suma exacta" : `Dif. ${diffEur.toFixed(2)} €`,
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
        avgDateDiffDays,
      });
    }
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
    });
    if (finalSuggestions.length >= 25) break;
  }

  return finalSuggestions;
}

/**
 * High-precision matching engine detecting 1:1, 1:N (1 BBVA -> multiple invoices), and N:1
 * (multiple BBVA -> 1 invoice) reconciliation suggestions while avoiding random amount coincidences.
 */
export function computeReconciliationSuggestions(
  bbvaEntries: readonly AdminBbvaEntry[],
  invoices: readonly SupplierInvoice[],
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

  const invoiceAmountFreq = new Map<number, number>();
  for (const inv of openInvoices) {
    const amt = roundCurrency(inv.totalEur!);
    invoiceAmountFreq.set(amt, (invoiceAmountFreq.get(amt) ?? 0) + 1);
  }

  collectOneToOneSuggestions(openBbva, openInvoices, invoiceAmountFreq, pushSuggestion);
  collectOneToManySuggestions(openBbva, openInvoices, pushSuggestion);
  collectManyToOneSuggestions(openBbva, openInvoices, pushSuggestion);

  return selectNonConflictingSuggestions(rawSuggestions);
}
