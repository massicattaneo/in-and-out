import {
  bbvaEntryTypeSchema,
  getMadridDateStartEndMs,
  legacyCenterIdSchema,
  type AdminBbvaEntry,
  type AdminDashboardQuarterVat,
  type BbvaEntryType,
  type CashDoc,
  type CenterDoc,
} from "@in-and-out/domain";
import {
  computeQuarterPreviewData,
  type FinanceCashRow,
  type FinanceCenterInfo,
} from "../adminFinance.js";
import { computeBbvaExpenseMeta } from "../expenseClassifier.js";
import { computeBbvaEntryTax } from "../vatCalculator.js";
import {
  getQuarterDateBounds,
  round2,
  type DashboardTimeframe,
  type QuarterNumber,
} from "./periodBounds.js";

export interface QuarterlyVatSummary {
  year: number;
  totalVatPayableEur: number;
  quarters: AdminDashboardQuarterVat[];
}

function asIdString(value: unknown): string {
  if (typeof value === "string") return value;
  if (
    value !== null &&
    typeof value === "object" &&
    "_bsontype" in value &&
    typeof (value as { toString: () => string }).toString === "function"
  ) {
    return (value as { toString: () => string }).toString();
  }
  return "";
}

function normalizeBbvaType(value: unknown, amount: number): BbvaEntryType {
  const parsed = bbvaEntryTypeSchema.safeParse(value);
  if (parsed.success) return parsed.data;
  return amount > 0 ? "generic-deposit" : "generic-payment";
}

function normalizeBbvaDoc(doc: Record<string, unknown>): AdminBbvaEntry | null {
  const id = asIdString(doc._id);
  const date = typeof doc.date === "number" && Number.isFinite(doc.date) ? doc.date : Number.NaN;
  const amount =
    typeof doc.amount === "number" && Number.isFinite(doc.amount) ? doc.amount : Number.NaN;
  if (!id || !Number.isFinite(date) || !Number.isFinite(amount)) return null;

  const parsedUser = legacyCenterIdSchema.safeParse(doc.user);
  const description = typeof doc.description === "string" ? doc.description : "";
  const type = normalizeBbvaType(doc.type, amount);
  const tax = computeBbvaEntryTax({ amount, type, description }, {});
  const expenseMeta = computeBbvaExpenseMeta({ amount, type, description }, {});
  return {
    id,
    date,
    description,
    amount,
    type,
    user: parsedUser.success ? parsedUser.data : null,
    ...tax,
    ...expenseMeta,
  };
}

function toCurrentYearFinanceCashRows(
  cashDocs: CashDoc[],
  startMs: number,
  endMs: number,
): FinanceCashRow[] {
  return cashDocs
    .filter((c) => c.date >= startMs && c.date <= endMs)
    .map((c) => ({
      id: c._id,
      date: c.date,
      amount: c.amount,
      type: c.type,
      user: c.user,
      clientId: c.clientId,
      description: c.description,
      billNumber: c.billNumber && c.billNumber.trim() ? c.billNumber.trim() : null,
      billInfo: c.billInfo,
    }));
}

function buildQuarterVatEntry(params: {
  quarter: QuarterNumber;
  timeframe: DashboardTimeframe;
  financeCenters: FinanceCenterInfo[];
  bbvaEntries: AdminBbvaEntry[];
  currentYearFinanceCash: FinanceCashRow[];
}): AdminDashboardQuarterVat {
  const { quarter, timeframe, financeCenters, bbvaEntries, currentYearFinanceCash } = params;
  const isFuture = quarter > timeframe.currentQuarter;

  if (isFuture) {
    return {
      quarter,
      label: `Q${quarter}`,
      isCurrent: false,
      isFuture: true,
      inputsEur: 0,
      deductibleOutputsEur: 0,
      vatPayableEur: 0,
    };
  }

  const { startDate, endDate } = getQuarterDateBounds(timeframe.currentYear, quarter);
  const qStartMs = getMadridDateStartEndMs(startDate).startMs;
  const qEndMs = getMadridDateStartEndMs(endDate).endMs;

  const preview = computeQuarterPreviewData({
    fromMs: qStartMs,
    toMs: qEndMs,
    centers: financeCenters,
    bbva: bbvaEntries.filter((e) => e.date >= qStartMs && e.date <= qEndMs),
    cash: currentYearFinanceCash.filter((c) => c.date >= qStartMs && c.date <= qEndMs),
    clients: [],
  });

  return {
    quarter,
    label: `Q${quarter}`,
    isCurrent: quarter === timeframe.currentQuarter,
    isFuture: false,
    inputsEur: preview.totals.inputsEur,
    deductibleOutputsEur: preview.expensesByType.deductibleOutputsEur,
    vatPayableEur: preview.vatPayableEur,
  };
}

export function computeQuarterlyVatSummary(params: {
  timeframe: DashboardTimeframe;
  centers: CenterDoc[];
  rawBbvaYear: Record<string, unknown>[];
  cashDocs: CashDoc[];
}): QuarterlyVatSummary {
  const { timeframe, centers, rawBbvaYear, cashDocs } = params;

  const bbvaEntries: AdminBbvaEntry[] = [];
  for (const raw of rawBbvaYear) {
    const parsed = normalizeBbvaDoc(raw);
    if (parsed) bbvaEntries.push(parsed);
  }

  const financeCenters: FinanceCenterInfo[] = centers.map((c) => ({
    id: c.id,
    label: c.label,
    physical: c.physical,
    closed: c.closed,
    billRef: c.billRef,
  }));

  const currentYearFinanceCash = toCurrentYearFinanceCashRows(
    cashDocs,
    timeframe.currentYearStartMs,
    timeframe.currentYearEndMs,
  );

  const quarters: AdminDashboardQuarterVat[] = ([1, 2, 3, 4] as const).map((quarter) =>
    buildQuarterVatEntry({
      quarter,
      timeframe,
      financeCenters,
      bbvaEntries,
      currentYearFinanceCash,
    }),
  );

  const totalVatPayableEur = round2(
    quarters.reduce((acc, q) => acc + (q.isFuture ? 0 : q.vatPayableEur), 0),
  );

  return {
    year: timeframe.currentYear,
    totalVatPayableEur,
    quarters,
  };
}
