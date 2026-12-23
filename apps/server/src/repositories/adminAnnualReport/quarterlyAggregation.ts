import {
  centsToEur,
  eurToCents,
  roundCurrency,
  sumCurrency,
  type AdminBbvaEntry,
} from "@in-and-out/domain";
import {
  computeQuarterPreviewData,
  type FinanceCashRow,
  type FinanceCenterInfo,
  type FinanceClientRow,
} from "../adminFinance.js";
import { getMadridQuarterRangeMs } from "./madridPeriodBounds.js";
import type { AnnualReportQuarterRow, AnnualReportVatSummary } from "./reportTypes.js";

type QuarterPreviewResult = ReturnType<typeof computeQuarterPreviewData>;

interface QuarterlyTotalsAccumulator {
  declaredRevenueCents: number;
  repercutidoBaseCents: number;
  repercutidoVatCents: number;
  soportadoBaseCents: number;
  soportadoVatCents: number;
  intraEuIspBaseCents: number;
  intraEuIspVatCents: number;
  carryOverCreditCents: number;
  netVatPayableCents: number;
  socialSecurityCents: number;
  salariesCents: number;
  taxesCents: number;
  rentIrpf115Cents: number;
  professionalIrpf111Cents: number;
  totalOpExpensesCount: number;
  verifiedOpExpensesCount: number;
}

function createQuarterlyTotalsAccumulator(): QuarterlyTotalsAccumulator {
  return {
    declaredRevenueCents: 0,
    repercutidoBaseCents: 0,
    repercutidoVatCents: 0,
    soportadoBaseCents: 0,
    soportadoVatCents: 0,
    intraEuIspBaseCents: 0,
    intraEuIspVatCents: 0,
    carryOverCreditCents: 0,
    netVatPayableCents: 0,
    socialSecurityCents: 0,
    salariesCents: 0,
    taxesCents: 0,
    rentIrpf115Cents: 0,
    professionalIrpf111Cents: 0,
    totalOpExpensesCount: 0,
    verifiedOpExpensesCount: 0,
  };
}

function accumulateQuarterPreview(
  acc: QuarterlyTotalsAccumulator,
  preview: QuarterPreviewResult,
): void {
  acc.declaredRevenueCents += eurToCents(preview.totals.inputsEur);
  acc.repercutidoBaseCents += eurToCents(preview.vatSummary.repercutido.baseEur);
  acc.repercutidoVatCents += eurToCents(preview.vatSummary.repercutido.vatEur);
  acc.soportadoBaseCents += eurToCents(preview.vatSummary.soportado.totalBaseEur);
  acc.soportadoVatCents += eurToCents(preview.vatSummary.soportado.totalVatEur);
  acc.intraEuIspBaseCents += eurToCents(preview.vatSummary.intraEuIsp.baseEur);
  acc.intraEuIspVatCents += eurToCents(preview.vatSummary.intraEuIsp.vatEur);
  acc.carryOverCreditCents += eurToCents(preview.vatSummary.carryOverCreditEur);
  acc.netVatPayableCents += eurToCents(preview.vatSummary.netVatPayableEur);
  acc.socialSecurityCents += eurToCents(preview.expensesByType.socialSecurityEur);
  acc.salariesCents += eurToCents(preview.expensesByType.salariesEur);
  acc.taxesCents += eurToCents(preview.expensesByType.taxesEur);
  acc.rentIrpf115Cents += eurToCents(preview.vatSummary.withholdingsInfo.rentIrpf115Eur);
  acc.professionalIrpf111Cents += eurToCents(
    preview.vatSummary.withholdingsInfo.professionalIrpf111Eur,
  );
  acc.totalOpExpensesCount += preview.vatSummary.coverage.totalExpensesCount;
  acc.verifiedOpExpensesCount += preview.vatSummary.coverage.verifiedCount;
}

function buildQuarterRow(params: {
  year: number;
  quarter: 1 | 2 | 3 | 4;
  quarterCash: readonly FinanceCashRow[];
  quarterBbva: readonly AdminBbvaEntry[];
  preview: QuarterPreviewResult;
}): AnnualReportQuarterRow {
  const revenueEur = sumCurrency(params.quarterCash.map((row) => row.amount));
  const expensesEur = sumCurrency(
    params.quarterBbva.filter((entry) => entry.amount < 0).map((entry) => Math.abs(entry.amount)),
  );
  return {
    quarter: params.quarter,
    label: `${params.quarter}T ${params.year}`,
    revenueEur,
    declaredRevenueEur: params.preview.totals.inputsEur,
    expensesEur,
    netEur: roundCurrency(revenueEur - expensesEur),
    vatRepercutidoEur: params.preview.vatSummary.repercutido.vatEur,
    vatSoportadoEur: params.preview.vatSummary.soportado.totalVatEur,
    vatNetEur: params.preview.vatSummary.netVatPayableEur,
    newClientsCount: params.preview.totals.newClientsCount,
  };
}

function finalizeAnnualVatSummary(acc: QuarterlyTotalsAccumulator): AnnualReportVatSummary {
  const coveragePct =
    acc.totalOpExpensesCount > 0
      ? roundCurrency((acc.verifiedOpExpensesCount / acc.totalOpExpensesCount) * 100)
      : 100;

  return {
    repercutidoBaseEur: centsToEur(acc.repercutidoBaseCents),
    repercutidoVatEur: centsToEur(acc.repercutidoVatCents),
    soportadoBaseEur: centsToEur(acc.soportadoBaseCents),
    soportadoVatEur: centsToEur(acc.soportadoVatCents),
    intraEuIspBaseEur: centsToEur(acc.intraEuIspBaseCents),
    intraEuIspVatEur: centsToEur(acc.intraEuIspVatCents),
    carryOverCreditEur: centsToEur(acc.carryOverCreditCents),
    netVatPayableEur: centsToEur(acc.netVatPayableCents),
    coveragePct,
    socialSecurityEur: centsToEur(acc.socialSecurityCents),
    salariesEur: centsToEur(acc.salariesCents),
    taxesEur: centsToEur(acc.taxesCents),
    rentIrpf115Eur: centsToEur(acc.rentIrpf115Cents),
    professionalIrpf111Eur: centsToEur(acc.professionalIrpf111Cents),
  };
}

export function aggregateQuarterlyTotals(params: {
  year: number;
  centers: readonly FinanceCenterInfo[];
  bbvaYear: readonly AdminBbvaEntry[];
  validCashYear: readonly FinanceCashRow[];
  clientsYear: readonly FinanceClientRow[];
  carryOverByQuarter?: ReadonlyMap<string, number>;
}): {
  quarters: AnnualReportQuarterRow[];
  declaredRevenueEur: number;
  vat: AnnualReportVatSummary;
} {
  const quarters: AnnualReportQuarterRow[] = [];
  const acc = createQuarterlyTotalsAccumulator();

  for (const quarter of [1, 2, 3, 4] as const) {
    const { startMs, endMs } = getMadridQuarterRangeMs(params.year, quarter);
    const quarterKey = `${params.year}-Q${quarter}`;

    const quarterBbva = params.bbvaYear.filter((b) => b.date >= startMs && b.date <= endMs);
    const quarterCash = params.validCashYear.filter((c) => c.date >= startMs && c.date <= endMs);
    const quarterClients = params.clientsYear.filter(
      (cl) => cl.created >= startMs && cl.created <= endMs,
    );

    const preview = computeQuarterPreviewData({
      fromMs: startMs,
      toMs: endMs,
      centers: params.centers,
      bbva: quarterBbva,
      cash: quarterCash,
      clients: quarterClients,
      carryOverCreditEur: params.carryOverByQuarter?.get(quarterKey) ?? 0,
    });

    accumulateQuarterPreview(acc, preview);
    quarters.push(
      buildQuarterRow({ year: params.year, quarter, quarterCash, quarterBbva, preview }),
    );
  }

  return {
    quarters,
    declaredRevenueEur: centsToEur(acc.declaredRevenueCents),
    vat: finalizeAnnualVatSummary(acc),
  };
}
