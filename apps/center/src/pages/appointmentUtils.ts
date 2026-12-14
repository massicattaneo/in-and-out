import {
  ADMIN_HOUR_TIME_SLOTS,
  ADMIN_STARTING_HOUR,
  ADMIN_TIME_SLOTS,
  formatAdminDecimalHour,
  type DesktopBookingCenter,
  type DesktopBookingClosureType,
  type DesktopBookingDayShift,
  type DesktopBookingWorker,
} from "@in-and-out/domain";
import { formatDateStr, getDateStrWeekday, parseDateStrParts } from "./cashDateUtils";

export const NEW_EVENT_ID = "new-event";

const LEGACY_CENTER_ORDER = [3, 0, 2, 1] as const;

const LEGACY_WORKER_ORDER = [
  "yulia",
  "virginia",
  "carmen",
  "carmen_v",
  "maria",
  "estefania",
  "lidia",
  "camila",
  "irene",
  "cristina",
  "ana",
  "javi",
  "ana_p",
  "17",
  "yolimar",
  "andrea",
  "eila",
] as const;

export const CLOSURE_TYPE_LABELS: Record<DesktopBookingClosureType, string> = {
  bankHoliday: "FESTIVIDAD",
  closure: "CIERRE",
  holiday: "VACACIONES",
  exception: "BAJA",
};

export interface WorkingHourSlot {
  index: number;
  decimalHour: number;
  label: string;
}

export const WORKING_HOUR_SLOTS: readonly WorkingHourSlot[] = Array.from(
  { length: ADMIN_TIME_SLOTS },
  (_, index) => {
    const decimalHour = ADMIN_STARTING_HOUR + index / ADMIN_HOUR_TIME_SLOTS;
    return {
      index,
      decimalHour,
      label: formatAdminDecimalHour(decimalHour),
    };
  },
);

export const EXCEPTION_HOUR_SLOTS: readonly { value: number; label: string }[] = Array.from(
  { length: ADMIN_TIME_SLOTS + 1 },
  (_, index) => {
    const value = ADMIN_STARTING_HOUR + index / ADMIN_HOUR_TIME_SLOTS;
    return {
      value,
      label: formatAdminDecimalHour(value),
    };
  },
);

export function addDaysToDateStr(dateStr: string, deltaDays: number): string {
  const { year, month, day } = parseDateStrParts(dateStr);
  return formatDateStr(year, month, day + deltaDays);
}

/** Advances to the next Mon-Fri working date matching legacy `getNextWorkingDate`. */
export function getNextWorkingDateStr(dateStr: string): string {
  const weekday = getDateStrWeekday(dateStr);
  if (weekday === 6) return addDaysToDateStr(dateStr, 2);
  if (weekday === 5) return addDaysToDateStr(dateStr, 3);
  return addDaysToDateStr(dateStr, 1);
}

/** Moves back to the previous Mon-Fri working date matching legacy `getPrevWorkingDate`. */
export function getPrevWorkingDateStr(dateStr: string): string {
  const weekday = getDateStrWeekday(dateStr);
  if (weekday === 0) return addDaysToDateStr(dateStr, -2);
  if (weekday === 1) return addDaysToDateStr(dateStr, -3);
  return addDaysToDateStr(dateStr, -1);
}

export function formatDurationSpanish(durationHours: number): string {
  const totalMinutes = Math.max(0, Math.round(durationHours * 60));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours > 0 && minutes > 0) return `${hours}h ${minutes}m`;
  if (hours > 0) return `${hours}h`;
  return `${minutes}m`;
}

export function sortBookingWorkers(
  workers: readonly DesktopBookingWorker[],
  dayShifts: readonly DesktopBookingDayShift[],
  centers: readonly Pick<DesktopBookingCenter, "index" | "workerOrder">[] = [],
): DesktopBookingWorker[] {
  const centerByWorkerIdx = new Map<number, number>();
  for (const shift of dayShifts) {
    if (!centerByWorkerIdx.has(shift.workerIndex)) {
      centerByWorkerIdx.set(shift.workerIndex, shift.centerIndex);
    }
  }

  const workerOrderByCenterIdx = new Map<number, readonly string[]>();
  for (const center of centers) {
    if (center.workerOrder && center.workerOrder.length > 0) {
      workerOrderByCenterIdx.set(center.index, center.workerOrder);
    }
  }

  return [...workers].sort((first, second) => {
    const firstCenter = centerByWorkerIdx.get(first.index) ?? 99;
    const secondCenter = centerByWorkerIdx.get(second.index) ?? 99;
    if (firstCenter !== secondCenter) {
      const fi = LEGACY_CENTER_ORDER.indexOf(firstCenter as (typeof LEGACY_CENTER_ORDER)[number]);
      const si = LEGACY_CENTER_ORDER.indexOf(secondCenter as (typeof LEGACY_CENTER_ORDER)[number]);
      if (fi !== -1 && si !== -1) return fi - si;
      return firstCenter - secondCenter;
    }
    if (first.isWaitingList !== second.isWaitingList) {
      return first.isWaitingList ? 1 : -1;
    }
    const customOrder = workerOrderByCenterIdx.get(firstCenter);
    if (customOrder && customOrder.length > 0) {
      const fc = customOrder.indexOf(first.id);
      const sc = customOrder.indexOf(second.id);
      if (fc !== -1 && sc !== -1) return fc - sc;
      if (fc !== -1) return -1;
      if (sc !== -1) return 1;
    }
    const fo = LEGACY_WORKER_ORDER.indexOf(first.id as (typeof LEGACY_WORKER_ORDER)[number]);
    const so = LEGACY_WORKER_ORDER.indexOf(second.id as (typeof LEGACY_WORKER_ORDER)[number]);
    if (fo !== -1 && so !== -1) return fo - so;
    if (fo !== -1) return -1;
    if (so !== -1) return 1;
    return first.index - second.index;
  });
}

export function normalizeSlotRange(
  startHour: number | null,
  endHour: number | null,
): { start: number; end: number } | null {
  if (startHour === null) return null;
  const endTarget = endHour ?? startHour;
  if (startHour <= endTarget) {
    return { start: startHour, end: endTarget + 0.25 };
  }
  return { start: endTarget, end: startHour + 0.25 };
}
