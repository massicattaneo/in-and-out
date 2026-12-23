import {
  assertNever,
  centsToEur,
  eurToCents,
  roundCurrency,
  type AdminBbvaEntry,
  type AdminQuarterVatSummary,
  type AdminVatProfileBreakdown,
  type BbvaVatProfile,
} from "@in-and-out/domain";
import {
  LEGALLY_EXEMPT_BBVA_TYPES,
  STANDARD_VAT_RATE,
  splitVatInclusive,
} from "./vatRatesAndRules.js";

interface ProfileBucketAccumulator {
  profile: BbvaVatProfile;
  count: number;
  grossCents: number;
  baseCents: number;
  vatCents: number;
  irpfCents: number;
}

interface BucketLineContribution {
  targetProfile: BbvaVatProfile;
  lineGrossCents: number;
  lineBaseCents: number;
  lineVatCents: number;
  lineIrpfCents: number;
}

interface EntryCentsBreakdown {
  grossCents: number;
  baseCents: number;
  vatCents: number;
  irpfCents: number;
}

interface QuarterSoportadoState {
  profileBuckets: Map<BbvaVatProfile, ProfileBucketAccumulator>;
  totalGrossSoportadoCents: number;
  totalBaseSoportadoCents: number;
  totalVatSoportadoCents: number;
  verifiedVatCents: number;
  estimatedVatCents: number;
  ispCount: number;
  ispBaseCents: number;
  ispVatCents: number;
  rentIrpf115Cents: number;
  professionalIrpf111Cents: number;
  totalExpensesCount: number;
  verifiedCount: number;
  invoiceLinkedCount: number;
  ruleMatchedCount: number;
  estimatedCount: number;
  bbvaPosAndStripeCents: number;
}

function createQuarterSoportadoState(): QuarterSoportadoState {
  return {
    profileBuckets: new Map(),
    totalGrossSoportadoCents: 0,
    totalBaseSoportadoCents: 0,
    totalVatSoportadoCents: 0,
    verifiedVatCents: 0,
    estimatedVatCents: 0,
    ispCount: 0,
    ispBaseCents: 0,
    ispVatCents: 0,
    rentIrpf115Cents: 0,
    professionalIrpf111Cents: 0,
    totalExpensesCount: 0,
    verifiedCount: 0,
    invoiceLinkedCount: 0,
    ruleMatchedCount: 0,
    estimatedCount: 0,
    bbvaPosAndStripeCents: 0,
  };
}

function computeRepercutidoTotals(revenueRows: ReadonlyArray<{ amount: number }>): {
  repercutido: AdminQuarterVatSummary["repercutido"];
  vatRevCents: number;
} {
  let grossRevCents = 0;
  let baseRevCents = 0;
  let vatRevCents = 0;
  let refundsCents = 0;

  for (const row of revenueRows) {
    const split = splitVatInclusive(row.amount, STANDARD_VAT_RATE);
    const rowCents = eurToCents(row.amount);
    grossRevCents += rowCents;
    baseRevCents += eurToCents(split.baseEur);
    vatRevCents += eurToCents(split.vatEur);
    if (rowCents < 0) {
      refundsCents += Math.abs(rowCents);
    }
  }

  return {
    repercutido: {
      grossEur: centsToEur(grossRevCents),
      baseEur: centsToEur(baseRevCents),
      vatEur: centsToEur(vatRevCents),
      refundsEur: centsToEur(refundsCents),
    },
    vatRevCents,
  };
}

function mapVatLineRateToProfile(rate: number): BbvaVatProfile {
  if (rate === 0) return "exempt_0";
  if (rate === 4) return "super_reduced_4";
  if (rate === 10) return "reduced_10";
  return "standard_21";
}

function accumulateProfileBucket(
  profileBuckets: Map<BbvaVatProfile, ProfileBucketAccumulator>,
  contribution: BucketLineContribution,
): void {
  const bucket = profileBuckets.get(contribution.targetProfile) ?? {
    profile: contribution.targetProfile,
    count: 0,
    grossCents: 0,
    baseCents: 0,
    vatCents: 0,
    irpfCents: 0,
  };
  bucket.count += 1;
  bucket.grossCents += contribution.lineGrossCents;
  bucket.baseCents += contribution.lineBaseCents;
  bucket.vatCents += contribution.lineVatCents;
  bucket.irpfCents += contribution.lineIrpfCents;
  profileBuckets.set(contribution.targetProfile, bucket);
}

function recordEntryInProfileBuckets(
  profileBuckets: Map<BbvaVatProfile, ProfileBucketAccumulator>,
  entry: AdminBbvaEntry,
  cents: EntryCentsBreakdown,
): void {
  if (!entry.vatLines || entry.vatLines.length < 2) {
    accumulateProfileBucket(profileBuckets, {
      targetProfile: entry.vatProfile,
      lineGrossCents: cents.grossCents,
      lineBaseCents: cents.baseCents,
      lineVatCents: cents.vatCents,
      lineIrpfCents: cents.irpfCents,
    });
    return;
  }

  entry.vatLines.forEach((line, lineIdx) => {
    const lineBaseCents = eurToCents(line.baseEur);
    const lineVatCents = eurToCents(line.vatEur);
    // Attach invoice-level IRPF to the first VAT line so withholdings are preserved in profile totals.
    const lineIrpfCents = lineIdx === 0 ? cents.irpfCents : 0;
    accumulateProfileBucket(profileBuckets, {
      targetProfile: mapVatLineRateToProfile(line.rate),
      lineGrossCents: lineBaseCents + lineVatCents - lineIrpfCents,
      lineBaseCents,
      lineVatCents,
      lineIrpfCents,
    });
  });
}

function recordExpenseCoverage(
  state: QuarterSoportadoState,
  entry: AdminBbvaEntry,
  vatCents: number,
): void {
  if (LEGALLY_EXEMPT_BBVA_TYPES.has(entry.type)) {
    return;
  }

  state.totalExpensesCount += 1;
  switch (entry.vatSource) {
    case "invoice":
      state.invoiceLinkedCount += 1;
      state.verifiedCount += 1;
      state.verifiedVatCents += vatCents;
      return;
    case "manual":
      state.verifiedCount += 1;
      state.verifiedVatCents += vatCents;
      return;
    case "rule":
      state.ruleMatchedCount += 1;
      state.verifiedCount += 1;
      state.verifiedVatCents += vatCents;
      return;
    case "default":
      if (entry.reconciled) {
        state.verifiedCount += 1;
        state.verifiedVatCents += vatCents;
      } else {
        state.estimatedCount += 1;
        state.estimatedVatCents += vatCents;
      }
      return;
    default:
      assertNever(entry.vatSource, "computeQuarterVatSummary.vatSource");
  }
}

function accumulateBbvaEntry(state: QuarterSoportadoState, entry: AdminBbvaEntry): void {
  if (entry.type === "pos-deposit" || entry.type === "stripe-deposit") {
    state.bbvaPosAndStripeCents += eurToCents(entry.amount);
  }
  if (entry.amount >= 0) return;

  const cents: EntryCentsBreakdown = {
    grossCents: eurToCents(Math.abs(entry.amount)),
    baseCents: eurToCents(entry.vatBaseEur),
    vatCents: eurToCents(entry.vatAmountEur),
    irpfCents: eurToCents(entry.irpfAmountEur),
  };

  recordEntryInProfileBuckets(state.profileBuckets, entry, cents);

  if (entry.vatProfile === "intra_eu_isp") {
    state.ispCount += 1;
    state.ispBaseCents += cents.baseCents;
    state.ispVatCents += eurToCents(roundCurrency(centsToEur(cents.baseCents) * STANDARD_VAT_RATE));
  }

  if (cents.vatCents > 0) {
    state.totalGrossSoportadoCents += cents.grossCents;
    state.totalBaseSoportadoCents += cents.baseCents;
    state.totalVatSoportadoCents += cents.vatCents;
  }

  if (entry.vatProfile === "rent_21_irpf_19") {
    state.rentIrpf115Cents += cents.irpfCents;
  } else if (entry.vatProfile === "professional_21_irpf_15") {
    state.professionalIrpf111Cents += cents.irpfCents;
  }

  recordExpenseCoverage(state, entry, cents.vatCents);
}

function formatProfileBreakdown(
  profileBuckets: ReadonlyMap<BbvaVatProfile, ProfileBucketAccumulator>,
): AdminVatProfileBreakdown[] {
  return Array.from(profileBuckets.values()).map((bucket) => ({
    profile: bucket.profile,
    count: bucket.count,
    grossEur: centsToEur(bucket.grossCents),
    baseEur: centsToEur(bucket.baseCents),
    vatEur: centsToEur(bucket.vatCents),
    irpfEur: centsToEur(bucket.irpfCents),
  }));
}

/**
 * Computes the complete Modelo 303-style VAT summary from declared revenue rows and enriched
 * BBVA entries using exact integer minor-unit accumulators.
 */
export function computeQuarterVatSummary(params: {
  revenueRows: ReadonlyArray<{ amount: number }>;
  bbvaEntries: readonly AdminBbvaEntry[];
  cashCardEur: number;
  carryOverCreditEur?: number;
}): AdminQuarterVatSummary {
  const carryOverCreditCents = eurToCents(Math.max(0, params.carryOverCreditEur ?? 0));
  const { repercutido, vatRevCents } = computeRepercutidoTotals(params.revenueRows);
  const state = createQuarterSoportadoState();

  for (const entry of params.bbvaEntries) {
    accumulateBbvaEntry(state, entry);
  }

  const netVatPayableCents = vatRevCents - state.totalVatSoportadoCents - carryOverCreditCents;
  const coveragePct =
    state.totalExpensesCount > 0
      ? roundCurrency((state.verifiedCount / state.totalExpensesCount) * 100)
      : 100;
  const cashCardCents = eurToCents(params.cashCardEur);

  return {
    repercutido,
    soportado: {
      totalGrossEur: centsToEur(state.totalGrossSoportadoCents),
      totalBaseEur: centsToEur(state.totalBaseSoportadoCents),
      totalVatEur: centsToEur(state.totalVatSoportadoCents),
      verifiedVatEur: centsToEur(state.verifiedVatCents),
      estimatedVatEur: centsToEur(state.estimatedVatCents),
      byProfile: formatProfileBreakdown(state.profileBuckets),
    },
    intraEuIsp: {
      count: state.ispCount,
      baseEur: centsToEur(state.ispBaseCents),
      vatEur: centsToEur(state.ispVatCents),
    },
    carryOverCreditEur: centsToEur(carryOverCreditCents),
    netVatPayableEur: centsToEur(netVatPayableCents),
    isCredit: netVatPayableCents < 0,
    coverage: {
      totalExpensesCount: state.totalExpensesCount,
      verifiedCount: state.verifiedCount,
      invoiceLinkedCount: state.invoiceLinkedCount,
      ruleMatchedCount: state.ruleMatchedCount,
      estimatedCount: state.estimatedCount,
      coveragePct,
    },
    withholdingsInfo: {
      rentIrpf115Eur: centsToEur(state.rentIrpf115Cents),
      professionalIrpf111Eur: centsToEur(state.professionalIrpf111Cents),
    },
    reconciliationCheck: {
      cashCardEur: centsToEur(cashCardCents),
      bbvaPosAndStripeEur: centsToEur(state.bbvaPosAndStripeCents),
      diffEur: centsToEur(cashCardCents - state.bbvaPosAndStripeCents),
    },
  };
}
