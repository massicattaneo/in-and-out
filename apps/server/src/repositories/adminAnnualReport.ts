import {
  bbvaEntryTypeSchema,
  bbvaExpenseCategorySchema,
  bbvaVatProfileSchema,
  legacyCenterIdSchema,
  type AdminBbvaEntry,
  type AdminVatRule,
  type ApiError,
  type BbvaEntryType,
  type BbvaExpenseCategory,
  type BbvaVatProfile,
  type LegacyCenterId,
} from "@in-and-out/domain";
import type { Db } from "mongodb";
import type { ResultAsync } from "neverthrow";
import { fromMongoPromise } from "../trpc/helpers.js";
import {
  computeBenefitsPreviewData,
  computeQuarterPreviewData,
  type FinanceCashRow,
  type FinanceCenterInfo,
  type FinanceClientRow,
} from "./adminFinance.js";
import { getMadridDateParts } from "./booking.js";
import { computeBbvaExpenseMeta } from "./expenseClassifier.js";
import { computeBbvaEntryTax, roundCurrency } from "./vatCalculator.js";

const BANK_DEPOSIT_DESCRIPTION = "Deposito en Banco";
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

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

export interface AnnualFinancialReportData {
  year: number;
  previousYear: number;
  generatedAtMs: number;
  isCurrentYear: boolean;
  kpis: {
    totalRevenueEur: number;
    previousYearRevenueEur: number;
    revenueYoYPct: number | null;
    declaredRevenueEur: number;
    totalExpensesEur: number;
    netResultEur: number;
    marginPct: number | null;
    newClientsCount: number;
  };
  vat: {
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
  };
  months: AnnualReportMonthRow[];
  quarters: AnnualReportQuarterRow[];
  categories: AnnualReportCategoryRow[];
  topSuppliers: AnnualReportSupplierRow[];
  centers: AnnualReportCenterRow[];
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

function normalizeOptionalVatProfile(value: unknown): BbvaVatProfile | null {
  if (typeof value !== "string") return null;
  const parsed = bbvaVatProfileSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

function normalizeOptionalExpenseCategory(value: unknown): BbvaExpenseCategory | null {
  if (typeof value !== "string") return null;
  const parsed = bbvaExpenseCategorySchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

function normalizeUser(value: unknown): LegacyCenterId | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = legacyCenterIdSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

function normalizeCenter(doc: Record<string, unknown>): FinanceCenterInfo | null {
  const parsed = legacyCenterIdSchema.safeParse(doc.id);
  if (!parsed.success) return null;
  return {
    id: parsed.data,
    label: typeof doc.label === "string" && doc.label.trim() ? doc.label.trim() : parsed.data,
    physical: doc.physical !== false,
    closed: doc.closed === true,
    billRef: typeof doc.billRef === "string" ? doc.billRef.trim() : undefined,
  };
}

function normalizeCash(doc: Record<string, unknown>): FinanceCashRow | null {
  const id = asIdString(doc._id);
  const date = typeof doc.date === "number" && Number.isFinite(doc.date) ? doc.date : Number.NaN;
  const amount =
    typeof doc.amount === "number" && Number.isFinite(doc.amount) ? doc.amount : Number.NaN;
  if (!id || !Number.isFinite(date) || !Number.isFinite(amount)) return null;
  const rawType = typeof doc.type === "string" ? doc.type : "";
  if (
    rawType !== "tarjeta" &&
    rawType !== "efectivo" &&
    rawType !== "stripe" &&
    rawType !== "sabadell"
  ) {
    return null;
  }
  const parsedUser = legacyCenterIdSchema.safeParse(doc.user);
  const user: LegacyCenterId = parsedUser.success ? parsedUser.data : "salitre";
  const billNumber =
    typeof doc.billNumber === "string" && doc.billNumber.trim()
      ? doc.billNumber.trim()
      : typeof doc.billNumber === "number" && doc.billNumber !== 0
        ? String(doc.billNumber)
        : null;

  return {
    id,
    date,
    amount,
    type: rawType,
    user,
    clientId: asIdString(doc.clientId),
    description: typeof doc.description === "string" ? doc.description : "",
    billNumber,
  };
}

function normalizeBbva(
  doc: Record<string, unknown>,
  userRules: readonly AdminVatRule[],
): AdminBbvaEntry | null {
  const id = asIdString(doc._id);
  const date = typeof doc.date === "number" && Number.isFinite(doc.date) ? doc.date : Number.NaN;
  const amount =
    typeof doc.amount === "number" && Number.isFinite(doc.amount) ? doc.amount : Number.NaN;
  if (!id || !Number.isFinite(date) || !Number.isFinite(amount)) return null;

  const description = typeof doc.description === "string" ? doc.description : "";
  const type = normalizeBbvaType(doc.type, amount);
  const tax = computeBbvaEntryTax(
    { amount, type, description },
    {
      reconciled: doc.reconciled === true,
      manualVatProfile: normalizeOptionalVatProfile(doc.manualVatProfile),
      customBaseEur:
        typeof doc.customBaseEur === "number" && Number.isFinite(doc.customBaseEur)
          ? doc.customBaseEur
          : null,
      customVatEur:
        typeof doc.customVatEur === "number" && Number.isFinite(doc.customVatEur)
          ? doc.customVatEur
          : null,
      supplierNote: typeof doc.supplierNote === "string" ? doc.supplierNote : null,
      linkedInvoiceId: typeof doc.linkedInvoiceId === "string" ? doc.linkedInvoiceId : null,
    },
    userRules,
  );
  const expenseMeta = computeBbvaExpenseMeta(
    { amount, type, description },
    {
      manualExpenseCategory: normalizeOptionalExpenseCategory(doc.manualExpenseCategory),
      supplierName: typeof doc.supplierName === "string" ? doc.supplierName : null,
    },
    userRules,
  );

  return {
    id,
    date,
    description,
    amount,
    type,
    user: normalizeUser(doc.user),
    ...tax,
    ...expenseMeta,
  };
}

/** Pure aggregator for the annual financial report PDF. */
export function buildAnnualFinancialReportData(params: {
  year: number;
  nowMs?: number;
  centers: readonly FinanceCenterInfo[];
  bbvaYear: readonly AdminBbvaEntry[];
  cashYear: readonly FinanceCashRow[];
  cashPrevYear: readonly FinanceCashRow[];
  clientsYear: readonly FinanceClientRow[];
  carryOverByQuarter?: ReadonlyMap<string, number>;
}): AnnualFinancialReportData {
  const { year, centers, bbvaYear, cashYear, cashPrevYear, clientsYear } = params;
  const previousYear = year - 1;
  const generatedAtMs = params.nowMs ?? Date.now();
  const isCurrentYear = new Date(generatedAtMs).getFullYear() === year;

  const validCashYear = cashYear.filter((c) => c.description !== BANK_DEPOSIT_DESCRIPTION);
  const validCashPrev = cashPrevYear.filter((c) => c.description !== BANK_DEPOSIT_DESCRIPTION);

  // 1. Monthly buckets (Madrid calendar month)
  const monthRev = Array.from({ length: 12 }, () => 0);
  const monthPrevRev = Array.from({ length: 12 }, () => 0);
  const monthExp = Array.from({ length: 12 }, () => 0);

  for (const row of validCashYear) {
    const parts = getMadridDateParts(row.date);
    const y = Number(parts.dateStr.slice(0, 4));
    const m = Number(parts.dateStr.slice(5, 7)) - 1;
    if (y === year && m >= 0 && m < 12) {
      monthRev[m] = monthRev[m]! + row.amount;
    }
  }
  for (const row of validCashPrev) {
    const parts = getMadridDateParts(row.date);
    const y = Number(parts.dateStr.slice(0, 4));
    const m = Number(parts.dateStr.slice(5, 7)) - 1;
    if (y === previousYear && m >= 0 && m < 12) {
      monthPrevRev[m] = monthPrevRev[m]! + row.amount;
    }
  }
  for (const entry of bbvaYear) {
    if (entry.amount >= 0) continue;
    const parts = getMadridDateParts(entry.date);
    const y = Number(parts.dateStr.slice(0, 4));
    const m = Number(parts.dateStr.slice(5, 7)) - 1;
    if (y === year && m >= 0 && m < 12) {
      monthExp[m] = monthExp[m]! + Math.abs(entry.amount);
    }
  }

  const months: AnnualReportMonthRow[] = SHORT_MONTHS_ES.map((label, monthIndex) => {
    const revenueEur = roundCurrency(monthRev[monthIndex]!);
    const previousYearRevenueEur = roundCurrency(monthPrevRev[monthIndex]!);
    const expensesEur = roundCurrency(monthExp[monthIndex]!);
    return {
      monthIndex,
      label,
      revenueEur,
      previousYearRevenueEur,
      expensesEur,
      netEur: roundCurrency(revenueEur - expensesEur),
    };
  });

  // 2. Quarterly previews & VAT aggregation
  const quarters: AnnualReportQuarterRow[] = [];
  let declaredRevenueEur = 0;
  let repercutidoBaseEur = 0;
  let repercutidoVatEur = 0;
  let soportadoBaseEur = 0;
  let soportadoVatEur = 0;
  let intraEuIspBaseEur = 0;
  let intraEuIspVatEur = 0;
  let carryOverCreditEur = 0;
  let netVatPayableEur = 0;
  let socialSecurityEur = 0;
  let salariesEur = 0;
  let taxesEur = 0;
  let rentIrpf115Eur = 0;
  let professionalIrpf111Eur = 0;
  let totalOpExpensesCount = 0;
  let verifiedOpExpensesCount = 0;

  for (const q of [1, 2, 3, 4] as const) {
    const qStartMs = new Date(year, (q - 1) * 3, 1, 0, 0, 0, 0).getTime();
    const qEndMs = new Date(year, q * 3, 0, 23, 59, 59, 999).getTime();
    const qKey = `${year}-Q${q}`;

    const qBbva = bbvaYear.filter((b) => b.date >= qStartMs && b.date <= qEndMs);
    const qCash = validCashYear.filter((c) => c.date >= qStartMs && c.date <= qEndMs);
    const qClients = clientsYear.filter((cl) => cl.created >= qStartMs && cl.created <= qEndMs);

    const preview = computeQuarterPreviewData({
      fromMs: qStartMs,
      toMs: qEndMs,
      centers,
      bbva: qBbva,
      cash: qCash,
      clients: qClients,
      carryOverCreditEur: params.carryOverByQuarter?.get(qKey) ?? 0,
    });

    const qRev = roundCurrency(qCash.reduce((sum, r) => sum + r.amount, 0));
    const qExp = roundCurrency(
      qBbva.filter((b) => b.amount < 0).reduce((sum, b) => sum + Math.abs(b.amount), 0),
    );

    declaredRevenueEur += preview.totals.inputsEur;
    repercutidoBaseEur += preview.vatSummary.repercutido.baseEur;
    repercutidoVatEur += preview.vatSummary.repercutido.vatEur;
    soportadoBaseEur += preview.vatSummary.soportado.totalBaseEur;
    soportadoVatEur += preview.vatSummary.soportado.totalVatEur;
    intraEuIspBaseEur += preview.vatSummary.intraEuIsp.baseEur;
    intraEuIspVatEur += preview.vatSummary.intraEuIsp.vatEur;
    carryOverCreditEur += preview.vatSummary.carryOverCreditEur;
    netVatPayableEur += preview.vatSummary.netVatPayableEur;
    socialSecurityEur += preview.expensesByType.socialSecurityEur;
    salariesEur += preview.expensesByType.salariesEur;
    taxesEur += preview.expensesByType.taxesEur;
    rentIrpf115Eur += preview.vatSummary.withholdingsInfo.rentIrpf115Eur;
    professionalIrpf111Eur += preview.vatSummary.withholdingsInfo.professionalIrpf111Eur;
    totalOpExpensesCount += preview.vatSummary.coverage.totalExpensesCount;
    verifiedOpExpensesCount += preview.vatSummary.coverage.verifiedCount;

    quarters.push({
      quarter: q,
      label: `${q}T ${year}`,
      revenueEur: qRev,
      declaredRevenueEur: preview.totals.inputsEur,
      expensesEur: qExp,
      netEur: roundCurrency(qRev - qExp),
      vatRepercutidoEur: preview.vatSummary.repercutido.vatEur,
      vatSoportadoEur: preview.vatSummary.soportado.totalVatEur,
      vatNetEur: preview.vatSummary.netVatPayableEur,
      newClientsCount: preview.totals.newClientsCount,
    });
  }

  // 3. Expense categories & Top suppliers
  const negBbva = bbvaYear.filter((b) => b.amount < 0);
  const totalExpensesEur = roundCurrency(
    negBbva.reduce((sum, item) => sum + Math.abs(item.amount), 0),
  );

  const catMap = new Map<BbvaExpenseCategory, { totalEur: number; count: number }>();
  const supMap = new Map<
    string,
    { name: string; category: BbvaExpenseCategory; totalEur: number; count: number }
  >();

  for (const item of negBbva) {
    const absAmt = Math.abs(item.amount);
    const cBucket = catMap.get(item.expenseCategory) ?? { totalEur: 0, count: 0 };
    cBucket.totalEur += absAmt;
    cBucket.count += 1;
    catMap.set(item.expenseCategory, cBucket);

    const supName = item.supplierName.trim() || item.description.slice(0, 42);
    const supKey = supName.toLowerCase();
    const sBucket = supMap.get(supKey) ?? {
      name: supName,
      category: item.expenseCategory,
      totalEur: 0,
      count: 0,
    };
    sBucket.totalEur += absAmt;
    sBucket.count += 1;
    supMap.set(supKey, sBucket);
  }

  const categories: AnnualReportCategoryRow[] = Array.from(catMap.entries())
    .map(([category, info]) => ({
      category,
      totalEur: roundCurrency(info.totalEur),
      pct: totalExpensesEur > 0 ? roundCurrency((info.totalEur / totalExpensesEur) * 100) : 0,
      count: info.count,
    }))
    .sort((a, b) => b.totalEur - a.totalEur);

  const topSuppliers: AnnualReportSupplierRow[] = Array.from(supMap.values())
    .map((info) => ({
      name: info.name,
      category: info.category,
      totalEur: roundCurrency(info.totalEur),
      pct: totalExpensesEur > 0 ? roundCurrency((info.totalEur / totalExpensesEur) * 100) : 0,
      count: info.count,
    }))
    .sort((a, b) => b.totalEur - a.totalEur)
    .slice(0, 12);

  // 4. Center profitability & YoY
  const benefits = computeBenefitsPreviewData({
    centers,
    bbva: bbvaYear,
    cash: validCashYear,
    onlyEmitted: false,
  });

  const prevByCenter = new Map<LegacyCenterId, number>();
  for (const row of validCashPrev) {
    prevByCenter.set(row.user, (prevByCenter.get(row.user) ?? 0) + row.amount);
  }

  const centersReport: AnnualReportCenterRow[] = benefits.centers.map((c) => {
    const prevRev = roundCurrency(prevByCenter.get(c.centerId) ?? 0);
    const deltaPct =
      prevRev > 0 ? roundCurrency(((c.directRevenueEur - prevRev) / prevRev) * 100) : null;
    const newClientsCount = clientsYear.filter((cl) => cl.user === c.centerId).length;
    return {
      centerId: c.centerId,
      label: c.label,
      currentRevenueEur: c.directRevenueEur,
      previousRevenueEur: prevRev,
      deltaPct,
      allocatedOnlineEur: c.allocatedOnlineEur,
      allocatedExpensesEur: c.allocatedExpensesEur,
      netProfitEur: c.netProfitEur,
      newClientsCount,
    };
  });

  // 5. Top-level KPIs
  const totalRevenueEur = roundCurrency(months.reduce((sum, m) => sum + m.revenueEur, 0));
  const previousYearRevenueEur = roundCurrency(
    months.reduce((sum, m) => sum + m.previousYearRevenueEur, 0),
  );
  const revenueYoYPct =
    previousYearRevenueEur > 0
      ? roundCurrency(((totalRevenueEur - previousYearRevenueEur) / previousYearRevenueEur) * 100)
      : null;
  const netResultEur = roundCurrency(totalRevenueEur - totalExpensesEur);
  const marginPct =
    totalRevenueEur > 0 ? roundCurrency((netResultEur / totalRevenueEur) * 100) : null;

  return {
    year,
    previousYear,
    generatedAtMs,
    isCurrentYear,
    kpis: {
      totalRevenueEur,
      previousYearRevenueEur,
      revenueYoYPct,
      declaredRevenueEur: roundCurrency(declaredRevenueEur),
      totalExpensesEur,
      netResultEur,
      marginPct,
      newClientsCount: clientsYear.length,
    },
    vat: {
      repercutidoBaseEur: roundCurrency(repercutidoBaseEur),
      repercutidoVatEur: roundCurrency(repercutidoVatEur),
      soportadoBaseEur: roundCurrency(soportadoBaseEur),
      soportadoVatEur: roundCurrency(soportadoVatEur),
      intraEuIspBaseEur: roundCurrency(intraEuIspBaseEur),
      intraEuIspVatEur: roundCurrency(intraEuIspVatEur),
      carryOverCreditEur: roundCurrency(carryOverCreditEur),
      netVatPayableEur: roundCurrency(netVatPayableEur),
      coveragePct:
        totalOpExpensesCount > 0
          ? roundCurrency((verifiedOpExpensesCount / totalOpExpensesCount) * 100)
          : 100,
      socialSecurityEur: roundCurrency(socialSecurityEur),
      salariesEur: roundCurrency(salariesEur),
      taxesEur: roundCurrency(taxesEur),
      rentIrpf115Eur: roundCurrency(rentIrpf115Eur),
      professionalIrpf111Eur: roundCurrency(professionalIrpf111Eur),
    },
    months,
    quarters,
    categories,
    topSuppliers,
    centers: centersReport,
  };
}

export function loadAnnualFinancialReportData(
  db: Db,
  year: number,
): ResultAsync<AnnualFinancialReportData, ApiError> {
  const yearStartMs = new Date(year, 0, 1, 0, 0, 0, 0).getTime();
  const yearEndMs = new Date(year, 11, 31, 23, 59, 59, 999).getTime();
  const prevStartMs = new Date(year - 1, 0, 1, 0, 0, 0, 0).getTime() - ONE_DAY_MS;
  const prevEndMs = new Date(year - 1, 11, 31, 23, 59, 59, 999).getTime() + ONE_DAY_MS;
  const quarterKeys = [`${year}-Q1`, `${year}-Q2`, `${year}-Q3`, `${year}-Q4`];

  return fromMongoPromise(
    Promise.all([
      db.collection<Record<string, unknown>>("centers").find({}).toArray(),
      db
        .collection<Record<string, unknown>>("bbva")
        .find({ date: { $gte: yearStartMs, $lte: yearEndMs } })
        .sort({ date: 1 })
        .toArray(),
      db
        .collection<Record<string, unknown>>("cash")
        .find({ date: { $gte: yearStartMs - ONE_DAY_MS, $lte: yearEndMs + ONE_DAY_MS } })
        .sort({ date: 1 })
        .toArray(),
      db
        .collection<Record<string, unknown>>("cash")
        .find({ date: { $gte: prevStartMs, $lte: prevEndMs } })
        .toArray(),
      db
        .collection<Record<string, unknown>>("users")
        .find(
          { created: { $gte: yearStartMs, $lte: yearEndMs } },
          { projection: { created: 1, user: 1 } },
        )
        .toArray(),
      db.collection<Record<string, unknown>>("vat_rules").find({}).sort({ priority: 1 }).toArray(),
      db
        .collection<Record<string, unknown>>("quarter_tax_settings")
        .find({ quarterKey: { $in: quarterKeys } })
        .toArray(),
    ]),
    "Failed to load annual financial report data",
  ).map(
    ([centerDocs, bbvaDocs, cashYearDocs, cashPrevDocs, clientDocs, ruleDocs, settingsDocs]) => {
      const userRules: AdminVatRule[] = [];
      for (const doc of ruleDocs) {
        const id = asIdString(doc._id);
        const pattern = typeof doc.pattern === "string" ? doc.pattern.trim() : "";
        const vatProfile = normalizeOptionalVatProfile(doc.vatProfile);
        if (!id || pattern.length < 2 || !vatProfile) continue;
        userRules.push({
          id,
          pattern,
          vatProfile,
          expenseCategory: normalizeOptionalExpenseCategory(doc.expenseCategory),
          label: typeof doc.label === "string" ? doc.label.trim() : "",
          isBuiltin: false,
          priority: typeof doc.priority === "number" ? doc.priority : 100,
        });
      }

      const centers = centerDocs
        .map(normalizeCenter)
        .filter((c): c is FinanceCenterInfo => c !== null);
      const bbvaYear = bbvaDocs
        .map((d) => normalizeBbva(d, userRules))
        .filter((b): b is AdminBbvaEntry => b !== null);
      const cashYear = cashYearDocs
        .map(normalizeCash)
        .filter((c): c is FinanceCashRow => c !== null);
      const cashPrevYear = cashPrevDocs
        .map(normalizeCash)
        .filter((c): c is FinanceCashRow => c !== null);

      const clientsYear: FinanceClientRow[] = [];
      for (const doc of clientDocs) {
        const created =
          typeof doc.created === "number" && Number.isFinite(doc.created)
            ? doc.created
            : Number.NaN;
        if (!Number.isFinite(created)) continue;
        clientsYear.push({ created, user: normalizeUser(doc.user) });
      }

      const carryOverByQuarter = new Map<string, number>();
      for (const doc of settingsDocs) {
        if (
          typeof doc.quarterKey === "string" &&
          typeof doc.carryOverVatCreditEur === "number" &&
          Number.isFinite(doc.carryOverVatCreditEur)
        ) {
          carryOverByQuarter.set(doc.quarterKey, Math.max(0, doc.carryOverVatCreditEur));
        }
      }

      return buildAnnualFinancialReportData({
        year,
        centers,
        bbvaYear,
        cashYear,
        cashPrevYear,
        clientsYear,
        carryOverByQuarter,
      });
    },
  );
}
