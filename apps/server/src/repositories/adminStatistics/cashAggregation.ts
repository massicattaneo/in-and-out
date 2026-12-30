import {
  cashDocSchema,
  getAdminMadridParts,
  type BonusCardDoc,
  type CashDoc,
  type CenterDoc,
  type ProductDoc,
} from "@in-and-out/domain";
import {
  getBucketKeyAndLabel,
  isRealCashSale,
  type CenterStatAccumulator,
  type StatisticsTimeframe,
  type TimelineBucket,
} from "./periodMetrics.js";

export type PaymentMethod = "tarjeta" | "efectivo" | "online";

export interface PaymentMethodTotal {
  amount: number;
  count: number;
}

export interface CatalogSaleAccumulator {
  count: number;
  estimatedRevenueEur: number;
}

export interface CashAggregationResult {
  revenueEur: number;
  previousRevenueEur: number;
  physicalRevenueEur: number;
  previousPhysicalRevenueEur: number;
  salesCount: number;
  previousSalesCount: number;
  paymentTotals: Record<PaymentMethod, PaymentMethodTotal>;
  productSales: Map<string, CatalogSaleAccumulator>;
  bonusSales: Map<string, CatalogSaleAccumulator>;
  clientSpendInPeriod: Map<string, number>;
}

export interface CashAggregationParams {
  rawCash: readonly unknown[];
  timeframe: StatisticsTimeframe;
  centerIdFilter: string | undefined;
  centerById: ReadonlyMap<string, CenterDoc>;
  centerStats: Map<string, CenterStatAccumulator>;
  bucketByKey: Map<string, TimelineBucket>;
  productById: Map<string, ProductDoc>;
  bonusById: Map<string, BonusCardDoc>;
}

export function initializeCenterStats(
  centers: readonly CenterDoc[],
): Map<string, CenterStatAccumulator> {
  const centerStats = new Map<string, CenterStatAccumulator>();
  for (const center of centers) {
    centerStats.set(center.id, { revenueEur: 0, salesCount: 0, appointmentsCount: 0 });
  }
  if (!centerStats.has("online")) {
    centerStats.set("online", { revenueEur: 0, salesCount: 0, appointmentsCount: 0 });
  }
  return centerStats;
}

function classifyPaymentMethod(cash: CashDoc): PaymentMethod {
  if (cash.type === "efectivo") return "efectivo";
  if (cash.type === "stripe" || cash.type === "sabadell" || cash.user === "online") {
    return "online";
  }
  return "tarjeta";
}

function recordCartCatalogSales(
  cart: readonly string[],
  productById: Map<string, ProductDoc>,
  bonusById: Map<string, BonusCardDoc>,
  result: CashAggregationResult,
): void {
  for (const itemId of cart) {
    const product = productById.get(itemId);
    if (product) {
      const entry = result.productSales.get(itemId) ?? { count: 0, estimatedRevenueEur: 0 };
      entry.count += 1;
      entry.estimatedRevenueEur += product.price;
      result.productSales.set(itemId, entry);
      continue;
    }
    const bonus = bonusById.get(itemId);
    if (bonus) {
      const entry = result.bonusSales.get(itemId) ?? { count: 0, estimatedRevenueEur: 0 };
      entry.count += 1;
      entry.estimatedRevenueEur += bonus.price;
      result.bonusSales.set(itemId, entry);
    }
  }
}

function isPhysicalCenterCash(cash: CashDoc, centerById: ReadonlyMap<string, CenterDoc>): boolean {
  const center = centerById.get(cash.user);
  return center ? center.physical : cash.user !== "online";
}

function recordPeriodCashSale(
  cash: CashDoc,
  params: CashAggregationParams,
  result: CashAggregationResult,
): void {
  result.revenueEur += cash.amount;
  if (isPhysicalCenterCash(cash, params.centerById)) {
    result.physicalRevenueEur += cash.amount;
  }
  result.salesCount += 1;

  const method = classifyPaymentMethod(cash);
  result.paymentTotals[method].amount += cash.amount;
  result.paymentTotals[method].count += 1;

  const centerStat = params.centerStats.get(cash.user) ?? {
    revenueEur: 0,
    salesCount: 0,
    appointmentsCount: 0,
  };
  centerStat.revenueEur += cash.amount;
  centerStat.salesCount += 1;
  params.centerStats.set(cash.user, centerStat);

  const madrid = getAdminMadridParts(cash.date);
  const { key } = getBucketKeyAndLabel(madrid.dateStr, params.timeframe.granularity);
  const bucket = params.bucketByKey.get(key);
  if (bucket) {
    bucket.revenueEur += cash.amount;
    bucket.salesCount += 1;
  }

  if (cash.clientId && cash.clientId.trim()) {
    result.clientSpendInPeriod.set(
      cash.clientId,
      (result.clientSpendInPeriod.get(cash.clientId) ?? 0) + cash.amount,
    );
  }

  recordCartCatalogSales(cash.cart, params.productById, params.bonusById, result);
}

function parseEligibleCashSale(
  raw: unknown,
  timeframe: StatisticsTimeframe,
  centerIdFilter: string | undefined,
): CashDoc | null {
  const parsed = cashDocSchema.safeParse(raw);
  if (!parsed.success) return null;
  const cash = parsed.data;
  if (!isRealCashSale(cash)) return null;
  if (cash.date < timeframe.prevStartMs || cash.date > timeframe.effectiveEndMs) return null;
  if (centerIdFilter && cash.user !== centerIdFilter) return null;
  return cash;
}

export function aggregateCashSales(params: CashAggregationParams): CashAggregationResult {
  const result: CashAggregationResult = {
    revenueEur: 0,
    previousRevenueEur: 0,
    physicalRevenueEur: 0,
    previousPhysicalRevenueEur: 0,
    salesCount: 0,
    previousSalesCount: 0,
    paymentTotals: {
      tarjeta: { amount: 0, count: 0 },
      efectivo: { amount: 0, count: 0 },
      online: { amount: 0, count: 0 },
    },
    productSales: new Map(),
    bonusSales: new Map(),
    clientSpendInPeriod: new Map(),
  };

  for (const raw of params.rawCash) {
    const cash = parseEligibleCashSale(raw, params.timeframe, params.centerIdFilter);
    if (!cash) continue;
    if (cash.date < params.timeframe.rangeStartMs) {
      result.previousRevenueEur += cash.amount;
      if (isPhysicalCenterCash(cash, params.centerById)) {
        result.previousPhysicalRevenueEur += cash.amount;
      }
      result.previousSalesCount += 1;
      continue;
    }
    recordPeriodCashSale(cash, params, result);
  }

  return result;
}
