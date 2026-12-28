import {
  roundCurrency,
  type AdminBbvaEntry,
  type ReconciliationSuggestion,
  type SupplierInvoice,
} from "@in-and-out/domain";
import {
  findMatchingLearnedPattern,
  type LearnedReconciliationPattern,
} from "./learnedPatterns.js";
import { AMOUNT_TOLERANCE_CLOSE, AMOUNT_TOLERANCE_EXACT, DAY_MS } from "./subsetSearch.js";
import { hasInvoiceNumberInBbva, hasSupplierOverlap } from "./supplierMatching.js";

const MAX_ONE_TO_ONE_INVOICE_NUM_DAYS = 180;
const MAX_ONE_TO_ONE_STANDARD_DAYS = 45;
const MAX_ONE_TO_ONE_RECURRING_DAYS = 20;

export interface RankedSuggestion extends ReconciliationSuggestion {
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
  openInvoices: readonly SupplierInvoice[];
  allBbva: readonly AdminBbvaEntry[];
  allInvoices: readonly SupplierInvoice[];
  learnedPatterns: readonly LearnedReconciliationPattern[];
}

function scoreAmountMatch(diffEur: number, hasIdentityMatch: boolean): ScoreContribution | null {
  if (diffEur <= AMOUNT_TOLERANCE_EXACT) return { points: 55, reason: "Importe exacto" };
  if (diffEur <= AMOUNT_TOLERANCE_CLOSE) return { points: 45, reason: "Importe exacto" };
  if (hasIdentityMatch) return { points: 25, reason: `Dif. ${diffEur.toFixed(2)} €` };
  return null;
}

function scoreDateProximity(diffDays: number): ScoreContribution | null {
  if (diffDays <= 4) return { points: 12, reason: "Fecha muy próxima" };
  if (diffDays <= 12) return { points: 6, reason: "Fecha próxima" };
  return null;
}

function isRecurringExactAmount(
  targetEur: number,
  allBbva: readonly AdminBbvaEntry[],
  allInvoices: readonly SupplierInvoice[],
): boolean {
  let bbvaHits = 0;
  for (const entry of allBbva) {
    if (entry.amount >= 0) continue;
    if (Math.abs(Math.abs(entry.amount) - targetEur) <= AMOUNT_TOLERANCE_EXACT) {
      bbvaHits += 1;
      if (bbvaHits >= 2) return true;
    }
  }
  let invHits = 0;
  for (const inv of allInvoices) {
    if (inv.status === "discarded" || typeof inv.totalEur !== "number") continue;
    if (Math.abs(inv.totalEur - targetEur) <= AMOUNT_TOLERANCE_EXACT) {
      invHits += 1;
      if (invHits >= 2) return true;
    }
  }
  return false;
}

function resolveMaxOneToOneDateGapDays(params: {
  invoiceNumMatch: boolean;
  target: number;
  allBbva: readonly AdminBbvaEntry[];
  allInvoices: readonly SupplierInvoice[];
}): number {
  if (params.invoiceNumMatch) return MAX_ONE_TO_ONE_INVOICE_NUM_DAYS;
  if (isRecurringExactAmount(params.target, params.allBbva, params.allInvoices)) {
    return MAX_ONE_TO_ONE_RECURRING_DAYS;
  }
  return MAX_ONE_TO_ONE_STANDARD_DAYS;
}

function scoreIdentityMatches(
  bbva: AdminBbvaEntry,
  bbvaLabel: string,
  inv: SupplierInvoice,
): { hasIdentityMatch: boolean; invoiceNumMatch: boolean; points: number; reasons: string[] } {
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
  return { hasIdentityMatch: supplierMatch || invoiceNumMatch, invoiceNumMatch, points, reasons };
}

function countNearbySameAmountInvoices(
  bbvaDate: number,
  targetEur: number,
  openInvoices: readonly SupplierInvoice[],
): number {
  let count = 0;
  for (const candidate of openInvoices) {
    if (typeof candidate.totalEur !== "number") continue;
    if (Math.abs(candidate.totalEur - targetEur) > AMOUNT_TOLERANCE_EXACT) continue;
    const candidateDate = candidate.invoiceDateMs ?? candidate.emailDateMs;
    if (Math.abs(bbvaDate - candidateDate) <= 15 * DAY_MS) count += 1;
  }
  return count;
}

function passesStrictAnonymousMatch(params: {
  target: number;
  diffEur: number;
  diffDays: number;
  nearbySameAmountCount: number;
}): boolean {
  const { target, diffEur, diffDays, nearbySameAmountCount } = params;
  if (diffEur > AMOUNT_TOLERANCE_EXACT || diffDays > 25 || nearbySameAmountCount > 1) return false;
  const isSmallRoundAmount = target <= 200 && target % 10 === 0;
  if (isSmallRoundAmount && diffDays > 3) return false;
  const hasDistinctCents = Math.round((target % 1) * 100) !== 0;
  return !(target <= 100 && !hasDistinctCents && diffDays > 7);
}

function buildLearnedDifferenceSuggestion(params: {
  bbva: AdminBbvaEntry;
  inv: SupplierInvoice;
  target: number;
  invTotal: number;
  diffEur: number;
  diffDays: number;
  acceptedDiffEur: number | null;
}): RankedSuggestion | null {
  if (params.diffDays > 25) return null;
  const dateScore = scoreDateProximity(params.diffDays);
  const reasons = [
    "Patrón aprendido",
    `Dif. aceptada (${(params.acceptedDiffEur ?? params.diffEur).toFixed(2)} €)`,
  ];
  if (dateScore) reasons.push(dateScore.reason);

  return {
    kind: "1_to_1",
    bbvaIds: [params.bbva.id],
    invoiceIds: [params.inv.id],
    bbvaTotalEur: params.target,
    invoicesTotalEur: params.invTotal,
    diffEur: params.diffEur,
    score: 82 + (dateScore?.points ?? 0),
    reason: reasons.join(" · "),
    acceptDifference: true,
    avgDateDiffDays: params.diffDays,
  };
}

function buildStandardOneToOneReasons(params: {
  identityReasons: readonly string[];
  hasLearnedBonus: boolean;
  amountReason: string;
  dateReason?: string;
}): string {
  const reasons = [...params.identityReasons];
  if (params.hasLearnedBonus) reasons.push("Patrón aprendido");
  reasons.push(params.amountReason);
  if (params.dateReason) reasons.push(params.dateReason);
  return reasons.join(" · ");
}

interface StandardOneToOneParams {
  bbva: AdminBbvaEntry;
  bbvaLabel: string;
  target: number;
  inv: SupplierInvoice;
  invTotal: number;
  diffEur: number;
  diffDays: number;
  matchedAlias: boolean;
  openInvoices: readonly SupplierInvoice[];
  allBbva: readonly AdminBbvaEntry[];
  allInvoices: readonly SupplierInvoice[];
}

function computeStandardOneToOneScore(params: {
  identityPoints: number;
  hasIdentity: boolean;
  hasLearnedBonus: boolean;
  amountPoints: number;
  datePoints: number;
}): number {
  return (
    params.identityPoints +
    (params.hasLearnedBonus ? 35 : 0) +
    params.amountPoints +
    (params.hasIdentity ? 0 : 15) +
    params.datePoints
  );
}

function evaluateStandardOneToOne(params: StandardOneToOneParams): RankedSuggestion | null {
  const { bbva, bbvaLabel, target, inv, invTotal, diffEur, diffDays, matchedAlias } = params;
  const identity = scoreIdentityMatches(bbva, bbvaLabel, inv);
  const maxDateGapDays = resolveMaxOneToOneDateGapDays({
    invoiceNumMatch: identity.invoiceNumMatch,
    target,
    allBbva: params.allBbva,
    allInvoices: params.allInvoices,
  });
  if (diffDays > maxDateGapDays) return null;

  const hasIdentity = identity.hasIdentityMatch || matchedAlias;
  const amountScore = scoreAmountMatch(diffEur, hasIdentity);
  if (!amountScore) return null;

  const anonymousAllowed =
    hasIdentity ||
    passesStrictAnonymousMatch({
      target,
      diffEur,
      diffDays,
      nearbySameAmountCount: countNearbySameAmountInvoices(
        bbva.date,
        invTotal,
        params.openInvoices,
      ),
    });
  if (!anonymousAllowed) return null;

  const hasLearnedBonus = !identity.hasIdentityMatch && matchedAlias;
  const dateScore = scoreDateProximity(diffDays);
  const score = computeStandardOneToOneScore({
    identityPoints: identity.points,
    hasIdentity,
    hasLearnedBonus,
    amountPoints: amountScore.points,
    datePoints: dateScore?.points ?? 0,
  });
  if (score < 70) return null;

  return {
    kind: "1_to_1",
    bbvaIds: [bbva.id],
    invoiceIds: [inv.id],
    bbvaTotalEur: target,
    invoicesTotalEur: invTotal,
    diffEur,
    score,
    reason: buildStandardOneToOneReasons({
      identityReasons: identity.reasons,
      hasLearnedBonus,
      amountReason: amountScore.reason,
      dateReason: dateScore?.reason,
    }),
    acceptDifference: false,
    avgDateDiffDays: diffDays,
  };
}

function evaluateOneToOneCandidate(params: OneToOneCandidateParams): RankedSuggestion | null {
  const { bbva, bbvaLabel, target, inv, openInvoices, allBbva, allInvoices, learnedPatterns } =
    params;
  const invTotal = roundCurrency(inv.totalEur!);
  const invDate = inv.invoiceDateMs ?? inv.emailDateMs;
  const diffDays = Math.abs(bbva.date - invDate) / DAY_MS;
  if (diffDays > MAX_ONE_TO_ONE_INVOICE_NUM_DAYS) return null;

  const diffEur = roundCurrency(Math.abs(target - invTotal));
  const learned = findMatchingLearnedPattern(bbva, inv, learnedPatterns);

  if (diffEur > 1.0) {
    if (!learned.acceptedDiffMatch) return null;
    return buildLearnedDifferenceSuggestion({
      bbva,
      inv,
      target,
      invTotal,
      diffEur,
      diffDays,
      acceptedDiffEur: learned.acceptedDiffEur,
    });
  }

  return evaluateStandardOneToOne({
    bbva,
    bbvaLabel,
    target,
    inv,
    invTotal,
    diffEur,
    diffDays,
    matchedAlias: learned.matchedAlias,
    openInvoices,
    allBbva,
    allInvoices,
  });
}

export interface CollectOneToOneParams {
  openBbva: readonly AdminBbvaEntry[];
  openInvoices: readonly SupplierInvoice[];
  allBbva: readonly AdminBbvaEntry[];
  allInvoices: readonly SupplierInvoice[];
  learnedPatterns: readonly LearnedReconciliationPattern[];
  pushSuggestion: (suggestion: RankedSuggestion) => void;
}

export function collectOneToOneSuggestions(params: CollectOneToOneParams): void {
  for (const bbva of params.openBbva) {
    if (bbva.linkedInvoiceIds.length > 0) continue;
    const target = roundCurrency(Math.abs(bbva.amount));
    const bbvaLabel = `${bbva.supplierName} ${bbva.description}`;

    for (const inv of params.openInvoices) {
      const suggestion = evaluateOneToOneCandidate({
        bbva,
        bbvaLabel,
        target,
        inv,
        openInvoices: params.openInvoices,
        allBbva: params.allBbva,
        allInvoices: params.allInvoices,
        learnedPatterns: params.learnedPatterns,
      });
      if (suggestion) params.pushSuggestion(suggestion);
    }
  }
}
