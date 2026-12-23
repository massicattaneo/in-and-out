import {
  diffCalendarDays,
  toMadridClosureDateSpan,
  type AdminClosureItem,
  type AdminDashboardAbsenceItem,
  type CenterDoc,
  type ClosureDoc,
  type WorkerDoc,
} from "@in-and-out/domain";
import { dateRangeOverlaps } from "../booking.js";
import type { DashboardTimeframe } from "./periodBounds.js";

export interface ClosuresSummary {
  pendingHolidays: AdminClosureItem[];
  upcomingAbsences: AdminDashboardAbsenceItem[];
  closedCenterIndexesToday: Set<number>;
  closedWorkerIndexesToday: Set<number>;
}

interface ClosureLabels {
  centerIndex: number | null;
  workerIndex: number | null;
  centerLabel: string | null;
  workerLabel: string | null;
}

function resolveClosureLabels(
  doc: ClosureDoc,
  centerByIndex: ReadonlyMap<number, CenterDoc>,
  workerByIndex: ReadonlyMap<number, WorkerDoc>,
): ClosureLabels {
  const centerIndex = doc.centerIndex ?? null;
  const workerIndex = doc.workerIndex ?? null;
  const centerLabel =
    centerIndex !== null
      ? (centerByIndex.get(centerIndex)?.label ?? `Centro #${centerIndex}`)
      : null;
  const workerLabel =
    workerIndex !== null
      ? (workerByIndex.get(workerIndex)?.label ?? `Empleado #${workerIndex}`)
      : null;

  return { centerIndex, workerIndex, centerLabel, workerLabel };
}

function recordTodayClosureImpact(params: {
  doc: ClosureDoc;
  activePhysicalCenters: CenterDoc[];
  closedCenterIndexesToday: Set<number>;
  closedWorkerIndexesToday: Set<number>;
}): void {
  const { doc, activePhysicalCenters, closedCenterIndexesToday, closedWorkerIndexesToday } = params;

  if (doc.type === "bankHoliday" || doc.type === "closure") {
    if (doc.centerIndex !== undefined) {
      closedCenterIndexesToday.add(doc.centerIndex);
      return;
    }
    if (doc.workerIndex === undefined) {
      for (const center of activePhysicalCenters) {
        closedCenterIndexesToday.add(center.index);
      }
    }
    return;
  }

  const isActiveWorkerAbsence =
    (doc.type === "holiday" && doc.status !== "rejected") || doc.type === "exception";
  if (isActiveWorkerAbsence && doc.workerIndex !== undefined) {
    closedWorkerIndexesToday.add(doc.workerIndex);
  }
}

function buildUpcomingAbsenceItem(params: {
  doc: ClosureDoc;
  labels: ClosureLabels;
  fromDate: string;
  toDate: string;
  daysCount: number;
  todayDate: string;
  upcomingEndDate: string;
}): AdminDashboardAbsenceItem | null {
  const { doc, labels, fromDate, toDate, daysCount, todayDate, upcomingEndDate } = params;
  const isRejectedHoliday = doc.type === "holiday" && doc.status === "rejected";
  if (isRejectedHoliday || toDate < todayDate || fromDate > upcomingEndDate) {
    return null;
  }

  const isToday = fromDate <= todayDate && toDate >= todayDate;
  const label =
    doc.type === "holiday" || doc.type === "exception"
      ? (labels.workerLabel ?? doc.description)
      : (labels.centerLabel ?? "Todos los centros");

  return {
    id: doc._id,
    type: doc.type,
    label,
    description: doc.description,
    fromDate,
    toDate,
    daysCount,
    isToday,
  };
}

function buildPendingHolidayItem(params: {
  doc: ClosureDoc;
  labels: ClosureLabels;
  fromDate: string;
  toDate: string;
  daysCount: number;
  currentYear: number;
}): AdminClosureItem | null {
  const { doc, labels, fromDate, toDate, daysCount, currentYear } = params;
  const fromYear = Number(fromDate.slice(0, 4));
  if (fromYear < currentYear) return null;

  return {
    id: doc._id,
    type: doc.type,
    description: doc.description,
    status: doc.status ?? null,
    ...labels,
    from: doc.from,
    to: doc.to,
    fromDate,
    toDate,
    daysCount,
    created: doc.created,
  };
}

function applyConfirmedClosure(params: {
  doc: ClosureDoc;
  labels: ClosureLabels;
  fromDate: string;
  toDate: string;
  daysCount: number;
  activePhysicalCenters: CenterDoc[];
  timeframe: DashboardTimeframe;
  summary: ClosuresSummary;
}): void {
  const { doc, labels, fromDate, toDate, daysCount, activePhysicalCenters, timeframe, summary } =
    params;

  const overlapsToday = dateRangeOverlaps(
    timeframe.todayRange.startMs,
    timeframe.todayRange.endMs + 1,
    doc.from,
    doc.to + 1,
  );
  if (overlapsToday) {
    recordTodayClosureImpact({
      doc,
      activePhysicalCenters,
      closedCenterIndexesToday: summary.closedCenterIndexesToday,
      closedWorkerIndexesToday: summary.closedWorkerIndexesToday,
    });
  }

  const upcomingItem = buildUpcomingAbsenceItem({
    doc,
    labels,
    fromDate,
    toDate,
    daysCount,
    todayDate: timeframe.todayDate,
    upcomingEndDate: timeframe.upcomingEndDate,
  });
  if (upcomingItem) summary.upcomingAbsences.push(upcomingItem);
}

export function summarizeClosuresAndAbsences(params: {
  closures: ClosureDoc[];
  activePhysicalCenters: CenterDoc[];
  centerByIndex: ReadonlyMap<number, CenterDoc>;
  workerByIndex: ReadonlyMap<number, WorkerDoc>;
  timeframe: DashboardTimeframe;
}): ClosuresSummary {
  const { closures, activePhysicalCenters, centerByIndex, workerByIndex, timeframe } = params;
  const summary: ClosuresSummary = {
    pendingHolidays: [],
    upcomingAbsences: [],
    closedCenterIndexesToday: new Set<number>(),
    closedWorkerIndexesToday: new Set<number>(),
  };

  for (const doc of closures) {
    const { fromDate, toDate } = toMadridClosureDateSpan(doc.from, doc.to);
    const daysCount = Math.max(1, diffCalendarDays(fromDate, toDate) + 1);
    const labels = resolveClosureLabels(doc, centerByIndex, workerByIndex);

    if (doc.type === "holiday" && doc.status === "pending") {
      const pending = buildPendingHolidayItem({
        doc,
        labels,
        fromDate,
        toDate,
        daysCount,
        currentYear: timeframe.currentYear,
      });
      if (pending) summary.pendingHolidays.push(pending);
      continue;
    }

    applyConfirmedClosure({
      doc,
      labels,
      fromDate,
      toDate,
      daysCount,
      activePhysicalCenters,
      timeframe,
      summary,
    });
  }

  summary.pendingHolidays.sort((a, b) => a.from - b.from);
  summary.upcomingAbsences.sort((a, b) =>
    a.isToday !== b.isToday ? (a.isToday ? -1 : 1) : a.fromDate.localeCompare(b.fromDate),
  );

  return summary;
}
