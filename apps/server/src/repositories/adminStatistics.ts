import {
  addDaysToDateStr,
  adminDemandHeatmapResponseSchema,
  adminStatisticsOverviewResponseSchema,
  bonusCardDocSchema,
  bookingDocSchema,
  calendarDocSchema,
  cashDocSchema,
  centerDocSchema,
  diffCalendarDays,
  getAdminMadridParts,
  getMadridDateStartEndMs,
  legacyUserDocSchema,
  productDocSchema,
  treatmentDocSchema,
  workerDocSchema,
  type AdminDemandHeatmapInput,
  type AdminDemandHeatmapResponse,
  type AdminStatisticsOverviewInput,
  type AdminStatisticsOverviewResponse,
  type BonusCardDoc,
  type BookingDoc,
  type CalendarDoc,
  type CashDoc,
  type CenterDoc,
  type LegacyUserDoc,
  type ProductDoc,
  type TreatmentDoc,
  type WorkerDoc,
} from "@in-and-out/domain";
import type { Db } from "mongodb";
import { resolveDayCalendarSlots } from "./booking.js";

const BANK_DEPOSIT_DESCRIPTION = "Deposito en Banco";
const DAY_MS = 24 * 60 * 60 * 1000;
const AT_RISK_MIN_DAYS = 60;
const AT_RISK_MAX_DAYS = 180;
const AT_RISK_MIN_VISITS = 2;

const ISO_DAY_LABELS: Record<number, string> = {
  1: "Lunes",
  2: "Martes",
  3: "Miércoles",
  4: "Jueves",
  5: "Viernes",
  6: "Sábado",
  7: "Domingo",
};

const MONTH_SHORT_ES = [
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
];

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function computeDeltaPct(current: number, previous: number): number | null {
  if (previous <= 0) return null;
  return round1(((current - previous) / previous) * 100);
}

function toIsoWeekday(dayOfWeek: number): number {
  return dayOfWeek === 0 ? 7 : dayOfWeek;
}

function isClientAppointment(b: BookingDoc): boolean {
  if (b.treatments.length > 0) return true;
  if (b.clientId && b.clientId.trim().length > 0) return true;
  if (b.email && b.email.trim().length > 0) return true;
  return false;
}

function isRealCashSale(c: CashDoc): boolean {
  if (c.amount <= 0) return false;
  if (c.isDeposit) return false;
  if (c.description.trim() === BANK_DEPOSIT_DESCRIPTION) return false;
  return true;
}

function getBookingDurationHours(b: BookingDoc): number {
  if (b.end > b.start) return (b.end - b.start) / 3_600_000;
  if (b.duration > 0) return b.duration / 60;
  return 0;
}

function createCalendarCenterResolver(calendars: readonly CalendarDoc[]) {
  const slotsByDate = new Map<string, ReturnType<typeof resolveDayCalendarSlots>>();
  return (dateStr: string, workerIndex: number): number | undefined => {
    let slots = slotsByDate.get(dateStr);
    if (!slots) {
      slots = resolveDayCalendarSlots(calendars, dateStr);
      slotsByDate.set(dateStr, slots);
    }
    return slots.find((slot) => slot.workerIndex === workerIndex)?.centerIndex;
  };
}

function resolveGranularity(spanDays: number): "day" | "week" | "month" {
  if (spanDays <= 45) return "day";
  if (spanDays <= 185) return "week";
  return "month";
}

function getWeekStartDateStr(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const utc = new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1));
  const day = utc.getUTCDay();
  const diffToMon = day === 0 ? -6 : 1 - day;
  return addDaysToDateStr(dateStr, diffToMon);
}

function getBucketKeyAndLabel(
  dateStr: string,
  granularity: "day" | "week" | "month",
): { key: string; label: string } {
  if (granularity === "day") {
    const [, m, d] = dateStr.split("-");
    const monthName = MONTH_SHORT_ES[Math.max(0, Number(m) - 1)] ?? m;
    return { key: dateStr, label: `${Number(d)} ${monthName}` };
  }
  if (granularity === "week") {
    const weekStart = getWeekStartDateStr(dateStr);
    const [, m, d] = weekStart.split("-");
    const monthName = MONTH_SHORT_ES[Math.max(0, Number(m) - 1)] ?? m;
    return { key: weekStart, label: `Sem ${Number(d)} ${monthName}` };
  }
  const [y, m] = dateStr.split("-");
  const monthName = MONTH_SHORT_ES[Math.max(0, Number(m) - 1)] ?? m;
  return { key: `${y}-${m}`, label: `${monthName} ${String(y).slice(-2)}` };
}

function buildEmptyBuckets(
  fromDate: string,
  toDate: string,
  granularity: "day" | "week" | "month",
): Array<{
  key: string;
  label: string;
  revenueEur: number;
  appointmentsCount: number;
  salesCount: number;
}> {
  const map = new Map<
    string,
    {
      key: string;
      label: string;
      revenueEur: number;
      appointmentsCount: number;
      salesCount: number;
    }
  >();
  let cursor = fromDate;
  let guard = 0;
  while (cursor <= toDate && guard < 2000) {
    guard += 1;
    const { key, label } = getBucketKeyAndLabel(cursor, granularity);
    if (!map.has(key)) {
      map.set(key, { key, label, revenueEur: 0, appointmentsCount: 0, salesCount: 0 });
    }
    cursor = addDaysToDateStr(cursor, 1);
  }
  return Array.from(map.values());
}

function formatClientName(user: LegacyUserDoc | undefined, fallbackId: string): string {
  if (!user) return `Clienta ${fallbackId.slice(-6)}`;
  const full = `${user.name} ${user.surname}`.trim();
  return full || user.email || `Clienta ${fallbackId.slice(-6)}`;
}

export async function getAdminStatisticsOverview(
  db: Db,
  input: AdminStatisticsOverviewInput,
  nowMs = Date.now(),
): Promise<AdminStatisticsOverviewResponse> {
  const spanDays = Math.max(1, diffCalendarDays(input.fromDate, input.toDate) + 1);
  const previousToDate = addDaysToDateStr(input.fromDate, -1);
  const previousFromDate = addDaysToDateStr(previousToDate, -(spanDays - 1));
  const granularity = resolveGranularity(spanDays);

  const prevStartMs = getMadridDateStartEndMs(previousFromDate).startMs;
  const rangeStartMs = getMadridDateStartEndMs(input.fromDate).startMs;
  const rangeEndMs = getMadridDateStartEndMs(input.toDate).endMs;
  const effectiveEndMs = Math.min(rangeEndMs, nowMs);
  const retentionLookbackStartMs = Math.min(prevStartMs, nowMs - 365 * DAY_MS);

  const [
    rawCenters,
    rawWorkers,
    rawTreatments,
    rawProducts,
    rawBonuses,
    rawCalendars,
    rawBookings,
    rawCash,
    rawUsers,
  ] = await Promise.all([
    db.collection("centers").find({}).sort({ index: 1 }).toArray(),
    db.collection("workers").find({}).sort({ index: 1 }).toArray(),
    db
      .collection("treatments")
      .find({ deleted: { $ne: true } })
      .toArray(),
    db
      .collection("products")
      .find({ deleted: { $ne: true } })
      .toArray(),
    db
      .collection("bonusCards")
      .find({ deleted: { $ne: true } })
      .toArray(),
    db.collection("calendars").find({}).sort({ from: -1 }).toArray(),
    db
      .collection("bookings")
      .find({ start: { $gte: retentionLookbackStartMs, $lte: effectiveEndMs } })
      .toArray(),
    db
      .collection("cash")
      .find({ date: { $gte: prevStartMs, $lte: effectiveEndMs } })
      .toArray(),
    db
      .collection("users")
      .find({ deleted: { $ne: true }, isSmartInactive: { $ne: true } })
      .toArray(),
  ]);

  const centers: CenterDoc[] = [];
  const centerById = new Map<string, CenterDoc>();
  const centerByIndex = new Map<number, CenterDoc>();
  for (const raw of rawCenters) {
    const parsed = centerDocSchema.safeParse(raw);
    if (!parsed.success) continue;
    centers.push(parsed.data);
    centerById.set(parsed.data.id, parsed.data);
    centerByIndex.set(parsed.data.index, parsed.data);
  }

  const workers: WorkerDoc[] = [];
  const workerById = new Map<string, WorkerDoc>();
  const workerByIndex = new Map<number, WorkerDoc>();
  for (const raw of rawWorkers) {
    const parsed = workerDocSchema.safeParse(raw);
    if (!parsed.success) continue;
    workers.push(parsed.data);
    workerById.set(parsed.data.id, parsed.data);
    workerById.set(String(parsed.data.index), parsed.data);
    workerByIndex.set(parsed.data.index, parsed.data);
  }

  const treatments: TreatmentDoc[] = [];
  const treatmentById = new Map<string, TreatmentDoc>();
  for (const raw of rawTreatments) {
    const parsed = treatmentDocSchema.safeParse(raw);
    if (!parsed.success) continue;
    treatments.push(parsed.data);
    treatmentById.set(parsed.data.id, parsed.data);
  }

  const productById = new Map<string, ProductDoc>();
  for (const raw of rawProducts) {
    const parsed = productDocSchema.safeParse(raw);
    if (!parsed.success) continue;
    productById.set(parsed.data.id, parsed.data);
  }

  const bonusById = new Map<string, BonusCardDoc>();
  for (const raw of rawBonuses) {
    const parsed = bonusCardDocSchema.safeParse(raw);
    if (!parsed.success) continue;
    bonusById.set(parsed.data.id, parsed.data);
  }

  const calendars: CalendarDoc[] = [];
  for (const raw of rawCalendars) {
    const parsed = calendarDocSchema.safeParse(raw);
    if (parsed.success) calendars.push(parsed.data);
  }
  const resolveCenterIndex = createCalendarCenterResolver(calendars);

  const userById = new Map<string, LegacyUserDoc>();
  let newClientsCount = 0;
  for (const raw of rawUsers) {
    const parsed = legacyUserDocSchema.safeParse(raw);
    if (!parsed.success) continue;
    const u = parsed.data;
    userById.set(u._id, u);
    if (u.created >= rangeStartMs && u.created <= effectiveEndMs) {
      newClientsCount += 1;
    }
  }

  const targetCenterIndex = input.centerId ? centerById.get(input.centerId)?.index : undefined;

  // Timeline buckets
  const buckets = buildEmptyBuckets(input.fromDate, input.toDate, granularity);
  const bucketByKey = new Map(buckets.map((b) => [b.key, b]));

  // Cash aggregation
  let revenueEur = 0;
  let previousRevenueEur = 0;
  let salesCount = 0;
  let previousSalesCount = 0;

  const paymentTotals: Record<
    "tarjeta" | "efectivo" | "online",
    { amount: number; count: number }
  > = {
    tarjeta: { amount: 0, count: 0 },
    efectivo: { amount: 0, count: 0 },
    online: { amount: 0, count: 0 },
  };

  const centerStats = new Map<
    string,
    { revenueEur: number; salesCount: number; appointmentsCount: number }
  >();
  for (const c of centers) {
    centerStats.set(c.id, { revenueEur: 0, salesCount: 0, appointmentsCount: 0 });
  }
  if (!centerStats.has("online")) {
    centerStats.set("online", { revenueEur: 0, salesCount: 0, appointmentsCount: 0 });
  }

  const productSales = new Map<string, { count: number; estimatedRevenueEur: number }>();
  const bonusSales = new Map<string, { count: number; estimatedRevenueEur: number }>();
  const clientSpendInPeriod = new Map<string, number>();

  for (const raw of rawCash) {
    const parsed = cashDocSchema.safeParse(raw);
    if (!parsed.success) continue;
    const cash = parsed.data;
    if (!isRealCashSale(cash)) continue;
    if (cash.date < prevStartMs || cash.date > effectiveEndMs) continue;
    if (input.centerId && cash.user !== input.centerId) continue;

    if (cash.date < rangeStartMs) {
      previousRevenueEur += cash.amount;
      previousSalesCount += 1;
      continue;
    }

    revenueEur += cash.amount;
    salesCount += 1;

    const method: "tarjeta" | "efectivo" | "online" =
      cash.type === "efectivo"
        ? "efectivo"
        : cash.type === "stripe" || cash.type === "sabadell" || cash.user === "online"
          ? "online"
          : "tarjeta";
    paymentTotals[method].amount += cash.amount;
    paymentTotals[method].count += 1;

    const cStat = centerStats.get(cash.user) ?? {
      revenueEur: 0,
      salesCount: 0,
      appointmentsCount: 0,
    };
    cStat.revenueEur += cash.amount;
    cStat.salesCount += 1;
    centerStats.set(cash.user, cStat);

    const madrid = getAdminMadridParts(cash.date);
    const { key } = getBucketKeyAndLabel(madrid.dateStr, granularity);
    const bucket = bucketByKey.get(key);
    if (bucket) {
      bucket.revenueEur += cash.amount;
      bucket.salesCount += 1;
    }

    if (cash.clientId && cash.clientId.trim()) {
      clientSpendInPeriod.set(
        cash.clientId,
        (clientSpendInPeriod.get(cash.clientId) ?? 0) + cash.amount,
      );
    }

    for (const itemId of cash.cart) {
      const product = productById.get(itemId);
      if (product) {
        const entry = productSales.get(itemId) ?? { count: 0, estimatedRevenueEur: 0 };
        entry.count += 1;
        entry.estimatedRevenueEur += product.price;
        productSales.set(itemId, entry);
        continue;
      }
      const bonus = bonusById.get(itemId);
      if (bonus) {
        const entry = bonusSales.get(itemId) ?? { count: 0, estimatedRevenueEur: 0 };
        entry.count += 1;
        entry.estimatedRevenueEur += bonus.price;
        bonusSales.set(itemId, entry);
      }
    }
  }

  // Bookings aggregation
  let appointmentsCount = 0;
  let previousAppointmentsCount = 0;
  let bookedHours = 0;
  let onlineBookingsCount = 0;
  let previousOnlineBookingsCount = 0;
  let leadTimeSumDays = 0;
  let leadTimeCount = 0;

  const currentClientsSet = new Set<string>();
  const previousClientsSet = new Set<string>();
  const priorHistoryClients = new Set<string>();
  const clientPeriodVisits = new Map<string, { visits: number; lastVisitMs: number }>();
  const clientHistoricalVisits = new Map<string, { visits: number; lastVisitMs: number }>();

  const treatmentStats = new Map<
    string,
    { count: number; estimatedRevenueEur: number; totalHours: number }
  >();
  const categoryStats = new Map<
    string,
    { appointmentsCount: number; estimatedRevenueEur: number; totalHours: number }
  >();
  const workerStats = new Map<
    string,
    {
      label: string;
      fullName: string;
      appointmentsCount: number;
      bookedHours: number;
      clients: Set<string>;
      onlineBookingsCount: number;
      estimatedRevenueEur: number;
    }
  >();

  for (const raw of rawBookings) {
    const parsed = bookingDocSchema.safeParse(raw);
    if (!parsed.success) continue;
    const booking = parsed.data;
    if (booking.start > effectiveEndMs) continue;
    if (!isClientAppointment(booking)) continue;

    const worker = workerById.get(booking.workerId);
    if (worker?.isWaitingList) continue;
    if (input.workerId && worker?.id !== input.workerId && booking.workerId !== input.workerId) {
      continue;
    }

    const madrid = getAdminMadridParts(booking.start);
    const resolvedCenterIdx =
      worker !== undefined ? resolveCenterIndex(madrid.dateStr, worker.index) : undefined;
    const resolvedCenter =
      resolvedCenterIdx !== undefined ? centerByIndex.get(resolvedCenterIdx) : undefined;

    if (targetCenterIndex !== undefined && resolvedCenterIdx !== targetCenterIndex) {
      continue;
    }

    const clientId = booking.clientId?.trim() || "";
    if (clientId) {
      const hist = clientHistoricalVisits.get(clientId) ?? { visits: 0, lastVisitMs: 0 };
      hist.visits += 1;
      if (booking.start > hist.lastVisitMs) hist.lastVisitMs = booking.start;
      clientHistoricalVisits.set(clientId, hist);
      if (booking.start < rangeStartMs) {
        priorHistoryClients.add(clientId);
      }
    }

    if (booking.start >= prevStartMs && booking.start < rangeStartMs) {
      previousAppointmentsCount += 1;
      if (booking.source === "client") previousOnlineBookingsCount += 1;
      const clientKey = clientId || booking.email.trim();
      if (clientKey) previousClientsSet.add(clientKey);
      continue;
    }

    if (booking.start < rangeStartMs) continue;

    appointmentsCount += 1;
    const hours = getBookingDurationHours(booking);
    bookedHours += hours;

    if (booking.source === "client") onlineBookingsCount += 1;

    if (booking.created > 0 && booking.start > booking.created) {
      const leadDays = (booking.start - booking.created) / DAY_MS;
      if (leadDays <= 180) {
        leadTimeSumDays += leadDays;
        leadTimeCount += 1;
      }
    }

    if (resolvedCenter) {
      const cStat = centerStats.get(resolvedCenter.id);
      if (cStat) cStat.appointmentsCount += 1;
    }

    const { key } = getBucketKeyAndLabel(madrid.dateStr, granularity);
    const bucket = bucketByKey.get(key);
    if (bucket) {
      bucket.appointmentsCount += 1;
    }

    const clientKey = clientId || booking.email.trim();
    if (clientKey) {
      currentClientsSet.add(clientKey);
    }
    if (clientId) {
      const cv = clientPeriodVisits.get(clientId) ?? { visits: 0, lastVisitMs: 0 };
      cv.visits += 1;
      if (booking.start > cv.lastVisitMs) cv.lastVisitMs = booking.start;
      clientPeriodVisits.set(clientId, cv);
    }

    const perTreatmentHours =
      booking.treatments.length > 0 ? hours / booking.treatments.length : hours;
    let bookingEstimatedRevenueEur = 0;

    for (const tId of booking.treatments) {
      const tDoc = treatmentById.get(tId);
      const price = tDoc?.price ?? 0;
      bookingEstimatedRevenueEur += price;
      const tHours =
        tDoc && tDoc.averageDuration > 0 ? tDoc.averageDuration / 60 : perTreatmentHours;
      const tEntry = treatmentStats.get(tId) ?? {
        count: 0,
        estimatedRevenueEur: 0,
        totalHours: 0,
      };
      tEntry.count += 1;
      tEntry.estimatedRevenueEur += price;
      tEntry.totalHours += tHours;
      treatmentStats.set(tId, tEntry);

      const catKey = tDoc?.type?.trim() || "Otros";
      const cEntry = categoryStats.get(catKey) ?? {
        appointmentsCount: 0,
        estimatedRevenueEur: 0,
        totalHours: 0,
      };
      cEntry.appointmentsCount += 1;
      cEntry.estimatedRevenueEur += price;
      cEntry.totalHours += tHours;
      categoryStats.set(catKey, cEntry);
    }

    if (worker) {
      const wEntry = workerStats.get(worker.id) ?? {
        label: worker.label,
        fullName: worker.fullName,
        appointmentsCount: 0,
        bookedHours: 0,
        clients: new Set<string>(),
        onlineBookingsCount: 0,
        estimatedRevenueEur: 0,
      };
      wEntry.appointmentsCount += 1;
      wEntry.bookedHours += hours;
      if (clientKey) wEntry.clients.add(clientKey);
      if (booking.source === "client") wEntry.onlineBookingsCount += 1;
      wEntry.estimatedRevenueEur += bookingEstimatedRevenueEur;
      workerStats.set(worker.id, wEntry);
    }
  }

  // Compute KPIs
  const avgTicketEur = salesCount > 0 ? round2(revenueEur / salesCount) : 0;
  const previousAvgTicketEur =
    previousSalesCount > 0 ? round2(previousRevenueEur / previousSalesCount) : 0;
  const onlineBookingRatePct =
    appointmentsCount > 0 ? round1((onlineBookingsCount / appointmentsCount) * 100) : 0;
  const previousOnlineBookingRatePct =
    previousAppointmentsCount > 0
      ? round1((previousOnlineBookingsCount / previousAppointmentsCount) * 100)
      : null;

  // Client retention & segments
  let returningCount = 0;
  let vipCount = 0;
  let recurrentCount = 0;
  let newActiveCount = 0;

  for (const [cId, info] of clientPeriodVisits.entries()) {
    const spent = clientSpendInPeriod.get(cId) ?? 0;
    const isReturning = info.visits >= 2 || priorHistoryClients.has(cId);
    if (isReturning) returningCount += 1;

    if (info.visits >= 5 || spent >= 400) {
      vipCount += 1;
    } else if (isReturning) {
      recurrentCount += 1;
    } else {
      newActiveCount += 1;
    }
  }

  const activeClientCount = currentClientsSet.size;
  const returningRatePct =
    clientPeriodVisits.size > 0 ? round1((returningCount / clientPeriodVisits.size) * 100) : 0;
  const avgVisitsPerClient =
    activeClientCount > 0 ? round2(appointmentsCount / activeClientCount) : 0;

  // At-risk clients: >= 2 historical visits in last 365d, last visit 60-180 days ago
  const atRiskClients: AdminStatisticsOverviewResponse["clients"]["atRiskClients"] = [];
  for (const [cId, hist] of clientHistoricalVisits.entries()) {
    if (hist.visits < AT_RISK_MIN_VISITS) continue;
    const daysSince = Math.floor((nowMs - hist.lastVisitMs) / DAY_MS);
    if (daysSince < AT_RISK_MIN_DAYS || daysSince > AT_RISK_MAX_DAYS) continue;
    const user = userById.get(cId);
    atRiskClients.push({
      clientId: cId,
      name: formatClientName(user, cId),
      email: user?.email ?? "",
      tel: user?.tel ?? "",
      historicalVisits: hist.visits,
      lastVisitMs: hist.lastVisitMs,
      daysSinceLastVisit: daysSince,
    });
  }
  atRiskClients.sort(
    (a, b) =>
      b.historicalVisits - a.historicalVisits || a.daysSinceLastVisit - b.daysSinceLastVisit,
  );

  // Top clients in period
  const topClients: AdminStatisticsOverviewResponse["clients"]["topClients"] = [];
  const allPeriodClientIds = new Set<string>([
    ...clientPeriodVisits.keys(),
    ...clientSpendInPeriod.keys(),
  ]);
  for (const cId of allPeriodClientIds) {
    const visits = clientPeriodVisits.get(cId)?.visits ?? 0;
    const lastVisitMs = clientPeriodVisits.get(cId)?.lastVisitMs ?? 0;
    const spentEur = round2(clientSpendInPeriod.get(cId) ?? 0);
    if (visits === 0 && spentEur === 0) continue;
    const user = userById.get(cId);
    topClients.push({
      clientId: cId,
      name: formatClientName(user, cId),
      email: user?.email ?? "",
      tel: user?.tel ?? "",
      visits,
      spentEur,
      avgTicketEur: visits > 0 ? round2(spentEur / visits) : spentEur,
      lastVisitMs,
    });
  }
  topClients.sort((a, b) => b.spentEur - a.spentEur || b.visits - a.visits);

  const totalSegmentBase = vipCount + recurrentCount + newActiveCount + atRiskClients.length;
  const segments: AdminStatisticsOverviewResponse["clients"]["segments"] = [
    {
      id: "vip",
      label: "VIP",
      count: vipCount,
      sharePct: totalSegmentBase > 0 ? round1((vipCount / totalSegmentBase) * 100) : 0,
    },
    {
      id: "recurrent",
      label: "Recurrentes",
      count: recurrentCount,
      sharePct: totalSegmentBase > 0 ? round1((recurrentCount / totalSegmentBase) * 100) : 0,
    },
    {
      id: "new",
      label: "1ª visita",
      count: newActiveCount,
      sharePct: totalSegmentBase > 0 ? round1((newActiveCount / totalSegmentBase) * 100) : 0,
    },
    {
      id: "at_risk",
      label: "En riesgo",
      count: atRiskClients.length,
      sharePct: totalSegmentBase > 0 ? round1((atRiskClients.length / totalSegmentBase) * 100) : 0,
    },
  ];

  // Payment mix
  const paymentLabels: Record<"tarjeta" | "efectivo" | "online", string> = {
    tarjeta: "Tarjeta (TPV)",
    efectivo: "Efectivo",
    online: "Online (Web)",
  };
  const paymentMix: AdminStatisticsOverviewResponse["paymentMix"] = (
    ["tarjeta", "efectivo", "online"] as const
  ).map((method) => {
    const entry = paymentTotals[method];
    return {
      method,
      label: paymentLabels[method],
      amountEur: round2(entry.amount),
      sharePct: revenueEur > 0 ? round1((entry.amount / revenueEur) * 100) : 0,
      count: entry.count,
    };
  });

  // Centers breakdown
  const centersBreakdown: AdminStatisticsOverviewResponse["centersBreakdown"] = [];
  for (const [cId, stat] of centerStats.entries()) {
    const center = centerById.get(cId);
    if (center?.closed && stat.revenueEur === 0 && stat.appointmentsCount === 0) continue;
    centersBreakdown.push({
      centerId: cId,
      label: center?.label ?? (cId === "online" ? "Tienda Online" : cId),
      isPhysical: center ? center.physical : cId !== "online",
      revenueEur: round2(stat.revenueEur),
      sharePct: revenueEur > 0 ? round1((stat.revenueEur / revenueEur) * 100) : 0,
      appointmentsCount: stat.appointmentsCount,
      salesCount: stat.salesCount,
      avgTicketEur: stat.salesCount > 0 ? round2(stat.revenueEur / stat.salesCount) : 0,
    });
  }
  centersBreakdown.sort((a, b) => b.revenueEur - a.revenueEur);

  // Workers ranking
  let totalWorkerEstimatedRevenue = 0;
  let totalWorkerAppointments = 0;
  for (const w of workerStats.values()) {
    totalWorkerEstimatedRevenue += w.estimatedRevenueEur;
    totalWorkerAppointments += w.appointmentsCount;
  }
  const workersRanking: AdminStatisticsOverviewResponse["workersRanking"] = [];
  for (const [workerId, w] of workerStats.entries()) {
    const shareBase =
      totalWorkerEstimatedRevenue > 0
        ? w.estimatedRevenueEur / totalWorkerEstimatedRevenue
        : totalWorkerAppointments > 0
          ? w.appointmentsCount / totalWorkerAppointments
          : 0;
    workersRanking.push({
      workerId,
      label: w.label,
      fullName: w.fullName,
      appointmentsCount: w.appointmentsCount,
      bookedHours: round1(w.bookedHours),
      uniqueClients: w.clients.size,
      onlineBookingsCount: w.onlineBookingsCount,
      onlineBookingRatePct:
        w.appointmentsCount > 0 ? round1((w.onlineBookingsCount / w.appointmentsCount) * 100) : 0,
      estimatedRevenueEur: round2(w.estimatedRevenueEur),
      avgTicketEur:
        w.appointmentsCount > 0 ? round2(w.estimatedRevenueEur / w.appointmentsCount) : 0,
      eurPerHour: w.bookedHours > 0 ? round2(w.estimatedRevenueEur / w.bookedHours) : 0,
      sharePct: round1(shareBase * 100),
    });
  }
  workersRanking.sort(
    (a, b) =>
      b.estimatedRevenueEur - a.estimatedRevenueEur ||
      b.appointmentsCount - a.appointmentsCount ||
      a.label.localeCompare(b.label, "es"),
  );

  // Categories
  const totalCategoryTreatments = Array.from(categoryStats.values()).reduce(
    (acc, v) => acc + v.appointmentsCount,
    0,
  );
  const categories = Array.from(categoryStats.entries())
    .map(([type, stat]) => ({
      type,
      appointmentsCount: stat.appointmentsCount,
      estimatedRevenueEur: round2(stat.estimatedRevenueEur),
      totalHours: round1(stat.totalHours),
      eurPerHour: stat.totalHours > 0 ? round2(stat.estimatedRevenueEur / stat.totalHours) : 0,
      sharePct:
        totalCategoryTreatments > 0
          ? round1((stat.appointmentsCount / totalCategoryTreatments) * 100)
          : 0,
    }))
    .sort(
      (a, b) =>
        b.estimatedRevenueEur - a.estimatedRevenueEur || b.appointmentsCount - a.appointmentsCount,
    );

  // Top treatments
  const topTreatments = Array.from(treatmentStats.entries())
    .map(([id, stat]) => {
      const tDoc = treatmentById.get(id);
      return {
        id,
        title: tDoc?.title ?? id,
        type: tDoc?.type ?? "Otros",
        price: tDoc?.price ?? 0,
        durationMin: tDoc?.averageDuration ?? 0,
        count: stat.count,
        estimatedRevenueEur: round2(stat.estimatedRevenueEur),
        eurPerHour: stat.totalHours > 0 ? round2(stat.estimatedRevenueEur / stat.totalHours) : 0,
        sharePct:
          totalCategoryTreatments > 0 ? round1((stat.count / totalCategoryTreatments) * 100) : 0,
      };
    })
    .sort((a, b) => b.count - a.count || b.estimatedRevenueEur - a.estimatedRevenueEur);

  // Top products & bonuses
  const topProducts = Array.from(productSales.entries())
    .map(([id, stat]) => {
      const p = productById.get(id);
      return {
        id,
        title: p?.title ?? id,
        category: p?.category ?? "Producto",
        count: stat.count,
        estimatedRevenueEur: round2(stat.estimatedRevenueEur),
      };
    })
    .sort((a, b) => b.count - a.count || b.estimatedRevenueEur - a.estimatedRevenueEur)
    .slice(0, 12);

  const topBonuses = Array.from(bonusSales.entries())
    .map(([id, stat]) => {
      const b = bonusById.get(id);
      return {
        id,
        title: b?.title ?? id,
        category: "Bono",
        count: stat.count,
        estimatedRevenueEur: round2(stat.estimatedRevenueEur),
      };
    })
    .sort((a, b) => b.count - a.count || b.estimatedRevenueEur - a.estimatedRevenueEur)
    .slice(0, 12);

  const response: AdminStatisticsOverviewResponse = {
    period: {
      fromDate: input.fromDate,
      toDate: input.toDate,
      previousFromDate,
      previousToDate,
      granularity,
    },
    filters: {
      centers: centers
        .filter((c) => !c.closed)
        .map((c) => ({
          id: c.id,
          index: c.index,
          label: c.label,
          isPhysical: c.physical,
        })),
      workers: workers
        .filter((w) => !w.deleted && !w.isWaitingList)
        .map((w) => ({
          id: w.id,
          index: w.index,
          label: w.label,
          fullName: w.fullName,
        })),
      treatments: treatments
        .map((t) => ({
          id: t.id,
          title: t.title,
          type: t.type,
        }))
        .sort((a, b) => a.type.localeCompare(b.type) || a.title.localeCompare(b.title)),
    },
    kpis: {
      revenueEur: round2(revenueEur),
      previousRevenueEur: round2(previousRevenueEur),
      revenueDeltaPct: computeDeltaPct(revenueEur, previousRevenueEur),
      avgTicketEur,
      previousAvgTicketEur,
      avgTicketDeltaPct: computeDeltaPct(avgTicketEur, previousAvgTicketEur),
      appointmentsCount,
      previousAppointmentsCount,
      appointmentsDeltaPct: computeDeltaPct(appointmentsCount, previousAppointmentsCount),
      bookedHours: round1(bookedHours),
      onlineBookingRatePct,
      previousOnlineBookingRatePct,
      uniqueClients: activeClientCount,
      previousUniqueClients: previousClientsSet.size,
      uniqueClientsDeltaPct: computeDeltaPct(activeClientCount, previousClientsSet.size),
      newClientsCount,
      returningClientRatePct: returningRatePct,
      avgLeadTimeDays: leadTimeCount > 0 ? round1(leadTimeSumDays / leadTimeCount) : null,
      salesCount,
    },
    timeline: buckets.map((b) => ({
      key: b.key,
      label: b.label,
      revenueEur: round2(b.revenueEur),
      appointmentsCount: b.appointmentsCount,
      salesCount: b.salesCount,
      avgTicketEur: b.salesCount > 0 ? round2(b.revenueEur / b.salesCount) : 0,
    })),
    paymentMix,
    centersBreakdown,
    workersRanking,
    categories,
    topTreatments: topTreatments.slice(0, 50),
    topProducts,
    topBonuses,
    clients: {
      activeCount: activeClientCount,
      newCount: newClientsCount,
      returningCount,
      returningRatePct,
      avgVisitsPerClient,
      segments,
      topClients: topClients.slice(0, 15),
      atRiskClients: atRiskClients.slice(0, 20),
    },
  };

  return adminStatisticsOverviewResponseSchema.parse(response);
}

export async function getAdminDemandHeatmap(
  db: Db,
  input: AdminDemandHeatmapInput,
  nowMs = Date.now(),
): Promise<AdminDemandHeatmapResponse> {
  const rangeStartMs = getMadridDateStartEndMs(input.fromDate).startMs;
  const rangeEndMs = getMadridDateStartEndMs(input.toDate).endMs;
  const effectiveEndMs = Math.min(rangeEndMs, nowMs);

  const [rawCenters, rawWorkers, rawTreatments, rawCalendars, rawBookings] = await Promise.all([
    db.collection("centers").find({}).sort({ index: 1 }).toArray(),
    db.collection("workers").find({}).sort({ index: 1 }).toArray(),
    db
      .collection("treatments")
      .find({ deleted: { $ne: true } })
      .toArray(),
    db.collection("calendars").find({}).sort({ from: -1 }).toArray(),
    db
      .collection("bookings")
      .find({ start: { $gte: rangeStartMs, $lte: effectiveEndMs } })
      .toArray(),
  ]);

  const centerById = new Map<string, CenterDoc>();
  for (const raw of rawCenters) {
    const parsed = centerDocSchema.safeParse(raw);
    if (parsed.success) centerById.set(parsed.data.id, parsed.data);
  }

  const workerById = new Map<string, WorkerDoc>();
  for (const raw of rawWorkers) {
    const parsed = workerDocSchema.safeParse(raw);
    if (!parsed.success) continue;
    workerById.set(parsed.data.id, parsed.data);
    workerById.set(String(parsed.data.index), parsed.data);
  }

  const treatmentPriceById = new Map<string, number>();
  for (const raw of rawTreatments) {
    const parsed = treatmentDocSchema.safeParse(raw);
    if (parsed.success) treatmentPriceById.set(parsed.data.id, parsed.data.price);
  }

  const calendars: CalendarDoc[] = [];
  for (const raw of rawCalendars) {
    const parsed = calendarDocSchema.safeParse(raw);
    if (parsed.success) calendars.push(parsed.data);
  }
  const resolveCenterIndex = createCalendarCenterResolver(calendars);

  const targetCenterIndex = input.centerId ? centerById.get(input.centerId)?.index : undefined;
  const workerFilter =
    input.workerIds && input.workerIds.length > 0 ? new Set(input.workerIds) : null;
  const treatmentFilter =
    input.treatmentIds && input.treatmentIds.length > 0 ? new Set(input.treatmentIds) : null;

  const cellMap = new Map<string, { count: number; hours: number; estimatedRevenueEur: number }>();
  const dayTotals = new Map<number, { count: number; hours: number }>();
  const hourTotals = new Map<number, { count: number; hours: number }>();
  let totalBookings = 0;
  let totalHours = 0;
  let minHour = 9;
  let maxHour = 20;

  for (const raw of rawBookings) {
    const parsed = bookingDocSchema.safeParse(raw);
    if (!parsed.success) continue;
    const booking = parsed.data;
    if (booking.start < rangeStartMs || booking.start > effectiveEndMs) continue;
    if (!isClientAppointment(booking)) continue;

    const worker = workerById.get(booking.workerId);
    if (worker?.isWaitingList) continue;

    if (
      workerFilter &&
      !workerFilter.has(booking.workerId) &&
      !(worker && workerFilter.has(worker.id))
    ) {
      continue;
    }

    if (treatmentFilter) {
      const hasMatch = booking.treatments.some((tId) => treatmentFilter.has(tId));
      if (!hasMatch) continue;
    }

    const madrid = getAdminMadridParts(booking.start);
    if (targetCenterIndex !== undefined) {
      const resolvedCenterIdx =
        worker !== undefined ? resolveCenterIndex(madrid.dateStr, worker.index) : undefined;
      if (resolvedCenterIdx !== targetCenterIndex) continue;
    }

    const dayOfWeek = toIsoWeekday(madrid.dayOfWeek);
    const hour = madrid.hours;
    if (hour < minHour) minHour = hour;
    if (hour > maxHour) maxHour = hour;

    const hours = getBookingDurationHours(booking);
    const estRev = booking.treatments.reduce(
      (sum, tId) => sum + (treatmentPriceById.get(tId) ?? 0),
      0,
    );

    totalBookings += 1;
    totalHours += hours;

    const cellKey = `${dayOfWeek}:${hour}`;
    const cell = cellMap.get(cellKey) ?? { count: 0, hours: 0, estimatedRevenueEur: 0 };
    cell.count += 1;
    cell.hours += hours;
    cell.estimatedRevenueEur += estRev;
    cellMap.set(cellKey, cell);

    const dStat = dayTotals.get(dayOfWeek) ?? { count: 0, hours: 0 };
    dStat.count += 1;
    dStat.hours += hours;
    dayTotals.set(dayOfWeek, dStat);

    const hStat = hourTotals.get(hour) ?? { count: 0, hours: 0 };
    hStat.count += 1;
    hStat.hours += hours;
    hourTotals.set(hour, hStat);
  }

  const hoursList: number[] = [];
  for (let h = minHour; h <= maxHour; h += 1) {
    hoursList.push(h);
  }

  const cells: AdminDemandHeatmapResponse["cells"] = [];
  for (let day = 1; day <= 7; day += 1) {
    for (const hour of hoursList) {
      const stat = cellMap.get(`${day}:${hour}`);
      const count = stat?.count ?? 0;
      cells.push({
        dayOfWeek: day,
        hour,
        count,
        hours: round1(stat?.hours ?? 0),
        estimatedRevenueEur: round2(stat?.estimatedRevenueEur ?? 0),
        sharePct: totalBookings > 0 ? round1((count / totalBookings) * 100) : 0,
      });
    }
  }

  const byDay = [1, 2, 3, 4, 5, 6, 7].map((day) => {
    const stat = dayTotals.get(day) ?? { count: 0, hours: 0 };
    return {
      dayOfWeek: day,
      dayLabel: ISO_DAY_LABELS[day] ?? String(day),
      count: stat.count,
      hours: round1(stat.hours),
      sharePct: totalBookings > 0 ? round1((stat.count / totalBookings) * 100) : 0,
    };
  });

  const byHour = hoursList.map((hour) => {
    const stat = hourTotals.get(hour) ?? { count: 0, hours: 0 };
    return {
      hour,
      count: stat.count,
      hours: round1(stat.hours),
      sharePct: totalBookings > 0 ? round1((stat.count / totalBookings) * 100) : 0,
    };
  });

  // Insights
  const nonZeroCells = cells.filter((c) => c.count > 0);
  const peakCell =
    nonZeroCells.length > 0
      ? nonZeroCells.reduce((best, cur) => (cur.count > best.count ? cur : best), nonZeroCells[0]!)
      : null;

  const weekdayNonZero = nonZeroCells.filter((c) => c.dayOfWeek >= 1 && c.dayOfWeek <= 5);
  const quietPool = weekdayNonZero.length > 0 ? weekdayNonZero : nonZeroCells;
  const quietCell =
    quietPool.length > 1
      ? quietPool.reduce((low, cur) => (cur.count < low.count ? cur : low), quietPool[0]!)
      : null;

  const busiestDay =
    totalBookings > 0 && byDay.length > 0
      ? byDay.reduce((best, cur) => (cur.count > best.count ? cur : best), byDay[0]!)
      : null;

  return adminDemandHeatmapResponseSchema.parse({
    totalBookings,
    totalHours: round1(totalHours),
    hours: hoursList,
    cells,
    byDay,
    byHour,
    insights: {
      peakSlot: peakCell
        ? {
            dayOfWeek: peakCell.dayOfWeek,
            dayLabel: ISO_DAY_LABELS[peakCell.dayOfWeek] ?? String(peakCell.dayOfWeek),
            hour: peakCell.hour,
            count: peakCell.count,
            sharePct: peakCell.sharePct,
          }
        : null,
      quietestActiveSlot: quietCell
        ? {
            dayOfWeek: quietCell.dayOfWeek,
            dayLabel: ISO_DAY_LABELS[quietCell.dayOfWeek] ?? String(quietCell.dayOfWeek),
            hour: quietCell.hour,
            count: quietCell.count,
            sharePct: quietCell.sharePct,
          }
        : null,
      busiestDay: busiestDay && busiestDay.count > 0 ? busiestDay : null,
    },
  });
}
