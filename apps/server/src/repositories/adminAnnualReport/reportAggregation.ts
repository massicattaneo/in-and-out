import {
  centsToEur,
  eurToCents,
  roundCurrency,
  sumCurrency,
  type AdminBbvaEntry,
  type BbvaExpenseCategory,
  type LegacyCenterId,
} from "@in-and-out/domain";
import {
  computeBenefitsPreviewData,
  type FinanceCashRow,
  type FinanceCenterInfo,
  type FinanceClientRow,
} from "../adminFinance.js";
import { getMadridDateParts } from "../booking.js";
import { aggregateQuarterlyTotals } from "./quarterlyAggregation.js";
import type {
  AnnualFinancialReportData,
  AnnualReportBuildInput,
  AnnualReportCategoryRow,
  AnnualReportCenterRow,
  AnnualReportKpis,
  AnnualReportMonthRow,
  AnnualReportSupplierRow,
} from "./reportTypes.js";

const BANK_DEPOSIT_DESCRIPTION = "Deposito en Banco";

const SHORT_MONTHS_ES = [
  "Ene",
  "Feb",
  "Mar",
  "Abr",
  "May",
  "Jun",
  "Jul",
  "Ago",
  "Sep",
  "Oct",
  "Nov",
  "Dic",
] as const;

function accumulateMonthlyCents<T extends { date: number }>(
  items: readonly T[],
  targetYear: number,
  extractCents: (item: T) => number,
): number[] {
  const totals = Array.from({ length: 12 }, () => 0);
  for (const item of items) {
    const parts = getMadridDateParts(item.date);
    const monthIndex = parts.month - 1;
    if (parts.year === targetYear && monthIndex >= 0 && monthIndex < 12) {
      totals[monthIndex] = totals[monthIndex]! + extractCents(item);
    }
  }
  return totals;
}

function aggregateMonthlyRows(params: {
  year: number;
  previousYear: number;
  validCashYear: readonly FinanceCashRow[];
  validCashPrev: readonly FinanceCashRow[];
  bbvaYear: readonly AdminBbvaEntry[];
}): AnnualReportMonthRow[] {
  const monthRevCents = accumulateMonthlyCents(params.validCashYear, params.year, (row) =>
    eurToCents(row.amount),
  );
  const monthPrevRevCents = accumulateMonthlyCents(
    params.validCashPrev,
    params.previousYear,
    (row) => eurToCents(row.amount),
  );
  const negativeBbva = params.bbvaYear.filter((entry) => entry.amount < 0);
  const monthExpCents = accumulateMonthlyCents(negativeBbva, params.year, (entry) =>
    eurToCents(Math.abs(entry.amount)),
  );

  return SHORT_MONTHS_ES.map((label, monthIndex) => {
    const revCents = monthRevCents[monthIndex]!;
    const prevRevCents = monthPrevRevCents[monthIndex]!;
    const expCents = monthExpCents[monthIndex]!;
    return {
      monthIndex,
      label,
      revenueEur: centsToEur(revCents),
      previousYearRevenueEur: centsToEur(prevRevCents),
      expensesEur: centsToEur(expCents),
      netEur: centsToEur(revCents - expCents),
    };
  });
}

function buildExpenseBuckets(negativeBbva: readonly AdminBbvaEntry[]) {
  const categoryMap = new Map<BbvaExpenseCategory, { totalCents: number; count: number }>();
  const supplierMap = new Map<
    string,
    { name: string; category: BbvaExpenseCategory; totalCents: number; count: number }
  >();

  for (const item of negativeBbva) {
    const absCents = eurToCents(Math.abs(item.amount));
    const categoryBucket = categoryMap.get(item.expenseCategory) ?? { totalCents: 0, count: 0 };
    categoryBucket.totalCents += absCents;
    categoryBucket.count += 1;
    categoryMap.set(item.expenseCategory, categoryBucket);

    const supplierName = item.supplierName.trim() || item.description.slice(0, 42);
    const supplierKey = supplierName.toLowerCase();
    const supplierBucket = supplierMap.get(supplierKey) ?? {
      name: supplierName,
      category: item.expenseCategory,
      totalCents: 0,
      count: 0,
    };
    supplierBucket.totalCents += absCents;
    supplierBucket.count += 1;
    supplierMap.set(supplierKey, supplierBucket);
  }

  return { categoryMap, supplierMap };
}

function aggregateCategoriesAndSuppliers(bbvaYear: readonly AdminBbvaEntry[]): {
  totalExpensesEur: number;
  categories: AnnualReportCategoryRow[];
  topSuppliers: AnnualReportSupplierRow[];
} {
  const negativeBbva = bbvaYear.filter((entry) => entry.amount < 0);
  const totalExpensesEur = sumCurrency(negativeBbva.map((item) => Math.abs(item.amount)));
  const { categoryMap, supplierMap } = buildExpenseBuckets(negativeBbva);

  const categories: AnnualReportCategoryRow[] = Array.from(categoryMap.entries())
    .map(([category, bucket]) => {
      const totalEur = centsToEur(bucket.totalCents);
      return {
        category,
        totalEur,
        pct: totalExpensesEur > 0 ? roundCurrency((totalEur / totalExpensesEur) * 100) : 0,
        count: bucket.count,
      };
    })
    .sort((a, b) => b.totalEur - a.totalEur);

  const topSuppliers: AnnualReportSupplierRow[] = Array.from(supplierMap.values())
    .map((bucket) => {
      const totalEur = centsToEur(bucket.totalCents);
      return {
        name: bucket.name,
        category: bucket.category,
        totalEur,
        pct: totalExpensesEur > 0 ? roundCurrency((totalEur / totalExpensesEur) * 100) : 0,
        count: bucket.count,
      };
    })
    .sort((a, b) => b.totalEur - a.totalEur)
    .slice(0, 12);

  return { totalExpensesEur, categories, topSuppliers };
}

function aggregateCenterRows(params: {
  centers: readonly FinanceCenterInfo[];
  bbvaYear: readonly AdminBbvaEntry[];
  validCashYear: readonly FinanceCashRow[];
  validCashPrev: readonly FinanceCashRow[];
  clientsYear: readonly FinanceClientRow[];
}): AnnualReportCenterRow[] {
  const benefits = computeBenefitsPreviewData({
    centers: params.centers,
    bbva: params.bbvaYear,
    cash: params.validCashYear,
    onlyEmitted: false,
  });

  const prevCentsByCenter = new Map<LegacyCenterId, number>();
  for (const row of params.validCashPrev) {
    prevCentsByCenter.set(
      row.user,
      (prevCentsByCenter.get(row.user) ?? 0) + eurToCents(row.amount),
    );
  }

  return benefits.centers.map((center) => {
    const prevRev = centsToEur(prevCentsByCenter.get(center.centerId) ?? 0);
    const deltaPct =
      prevRev > 0 ? roundCurrency(((center.directRevenueEur - prevRev) / prevRev) * 100) : null;
    const newClientsCount = params.clientsYear.filter((cl) => cl.user === center.centerId).length;
    return {
      centerId: center.centerId,
      label: center.label,
      currentRevenueEur: center.directRevenueEur,
      previousRevenueEur: prevRev,
      deltaPct,
      allocatedOnlineEur: center.allocatedOnlineEur,
      allocatedExpensesEur: center.allocatedExpensesEur,
      netProfitEur: center.netProfitEur,
      newClientsCount,
    };
  });
}

function computeAnnualKpis(params: {
  months: readonly AnnualReportMonthRow[];
  declaredRevenueEur: number;
  totalExpensesEur: number;
  newClientsCount: number;
}): AnnualReportKpis {
  const totalRevenueEur = sumCurrency(params.months.map((month) => month.revenueEur));
  const previousYearRevenueEur = sumCurrency(
    params.months.map((month) => month.previousYearRevenueEur),
  );
  const revenueYoYPct =
    previousYearRevenueEur > 0
      ? roundCurrency(((totalRevenueEur - previousYearRevenueEur) / previousYearRevenueEur) * 100)
      : null;
  const netResultEur = roundCurrency(totalRevenueEur - params.totalExpensesEur);
  const marginPct =
    totalRevenueEur > 0 ? roundCurrency((netResultEur / totalRevenueEur) * 100) : null;

  return {
    totalRevenueEur,
    previousYearRevenueEur,
    revenueYoYPct,
    declaredRevenueEur: params.declaredRevenueEur,
    totalExpensesEur: params.totalExpensesEur,
    netResultEur,
    marginPct,
    newClientsCount: params.newClientsCount,
  };
}

/** Pure aggregator for the annual financial report PDF running in `Europe/Madrid` calendar boundaries. */
export function buildAnnualFinancialReportData(
  params: AnnualReportBuildInput,
): AnnualFinancialReportData {
  const { year, centers, bbvaYear, cashYear, cashPrevYear, clientsYear } = params;
  const previousYear = year - 1;
  const generatedAtMs = params.nowMs ?? Date.now();
  const isCurrentYear = getMadridDateParts(generatedAtMs).year === year;

  const validCashYear = cashYear.filter((row) => row.description !== BANK_DEPOSIT_DESCRIPTION);
  const validCashPrev = cashPrevYear.filter((row) => row.description !== BANK_DEPOSIT_DESCRIPTION);

  const months = aggregateMonthlyRows({
    year,
    previousYear,
    validCashYear,
    validCashPrev,
    bbvaYear,
  });
  const { quarters, declaredRevenueEur, vat } = aggregateQuarterlyTotals({
    year,
    centers,
    bbvaYear,
    validCashYear,
    clientsYear,
    carryOverByQuarter: params.carryOverByQuarter,
  });
  const { totalExpensesEur, categories, topSuppliers } = aggregateCategoriesAndSuppliers(bbvaYear);
  const centersReport = aggregateCenterRows({
    centers,
    bbvaYear,
    validCashYear,
    validCashPrev,
    clientsYear,
  });
  const kpis = computeAnnualKpis({
    months,
    declaredRevenueEur,
    totalExpensesEur,
    newClientsCount: clientsYear.length,
  });

  return {
    year,
    previousYear,
    generatedAtMs,
    isCurrentYear,
    kpis,
    vat,
    months,
    quarters,
    categories,
    topSuppliers,
    centers: centersReport,
  };
}
