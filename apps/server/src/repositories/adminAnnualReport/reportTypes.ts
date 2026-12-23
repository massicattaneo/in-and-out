import type { AdminBbvaEntry, BbvaExpenseCategory, LegacyCenterId } from "@in-and-out/domain";
import type { FinanceCashRow, FinanceCenterInfo, FinanceClientRow } from "../adminFinance.js";

export interface AnnualReportMonthRow {
  monthIndex: number;
  label: string;
  revenueEur: number;
  previousYearRevenueEur: number;
  expensesEur: number;
  netEur: number;
}

export interface AnnualReportQuarterRow {
  quarter: 1 | 2 | 3 | 4;
  label: string;
  revenueEur: number;
  declaredRevenueEur: number;
  expensesEur: number;
  netEur: number;
  vatRepercutidoEur: number;
  vatSoportadoEur: number;
  vatNetEur: number;
  newClientsCount: number;
}

export interface AnnualReportCategoryRow {
  category: BbvaExpenseCategory;
  totalEur: number;
  pct: number;
  count: number;
}

export interface AnnualReportSupplierRow {
  name: string;
  category: BbvaExpenseCategory;
  totalEur: number;
  pct: number;
  count: number;
}

export interface AnnualReportCenterRow {
  centerId: LegacyCenterId;
  label: string;
  currentRevenueEur: number;
  previousRevenueEur: number;
  deltaPct: number | null;
  allocatedOnlineEur: number;
  allocatedExpensesEur: number;
  netProfitEur: number;
  newClientsCount: number;
}

export interface AnnualReportKpis {
  totalRevenueEur: number;
  previousYearRevenueEur: number;
  revenueYoYPct: number | null;
  declaredRevenueEur: number;
  totalExpensesEur: number;
  netResultEur: number;
  marginPct: number | null;
  newClientsCount: number;
}

export interface AnnualReportVatSummary {
  repercutidoBaseEur: number;
  repercutidoVatEur: number;
  soportadoBaseEur: number;
  soportadoVatEur: number;
  intraEuIspBaseEur: number;
  intraEuIspVatEur: number;
  carryOverCreditEur: number;
  netVatPayableEur: number;
  coveragePct: number;
  socialSecurityEur: number;
  salariesEur: number;
  taxesEur: number;
  rentIrpf115Eur: number;
  professionalIrpf111Eur: number;
}

export interface AnnualFinancialReportData {
  year: number;
  previousYear: number;
  generatedAtMs: number;
  isCurrentYear: boolean;
  kpis: AnnualReportKpis;
  vat: AnnualReportVatSummary;
  months: AnnualReportMonthRow[];
  quarters: AnnualReportQuarterRow[];
  categories: AnnualReportCategoryRow[];
  topSuppliers: AnnualReportSupplierRow[];
  centers: AnnualReportCenterRow[];
}

export interface AnnualReportBuildInput {
  year: number;
  nowMs?: number;
  centers: readonly FinanceCenterInfo[];
  bbvaYear: readonly AdminBbvaEntry[];
  cashYear: readonly FinanceCashRow[];
  cashPrevYear: readonly FinanceCashRow[];
  clientsYear: readonly FinanceClientRow[];
  carryOverByQuarter?: ReadonlyMap<string, number>;
}
