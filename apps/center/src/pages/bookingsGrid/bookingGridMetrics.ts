import {
  ADMIN_HOUR_TIME_SLOTS,
  ADMIN_STARTING_HOUR,
  ADMIN_TIME_SLOTS,
  adminUtcMsToMadridDecimalHour,
  computeAdminAvailableSlots,
  getAdminMadridParts,
  type DesktopBookingEvent,
  type DesktopBookingProcess,
  type DesktopBookingsDayResponse,
} from "@in-and-out/domain";
import { getTodayMadridDateStr } from "../cashDateUtils";

export const NOTE_HEIGHT = 22;
export const WORKER_HEADER_HEIGHT = 28;
export const COLUMN_HEADER_TOTAL = NOTE_HEIGHT + WORKER_HEADER_HEIGHT;
export const TOOLTIP_DELAY_MS = 280;
export const TOOLTIP_WIDTH = 272;
export const DAY_NOTE_PROCESS_ID = 96;
export const ONLINE_BOOKING_PROCESS_ID = 97;
export const BREAK_TIME_PROCESS_ID = 102;

export interface HoverTooltipState {
  event: DesktopBookingEvent;
  workerLabel: string;
  rect: { top: number; left: number; right: number; bottom: number };
}

export interface SlotTimeRange {
  start: number;
  end: number;
}

export interface TooltipPosition {
  left: number;
  top: number;
}

export function formatTimeFromDecimalHour(dec: number): string {
  const totalMinutes = Math.round(dec * 60);
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function formatDurationLabel(durationHours: number): string {
  const mins = Math.round(durationHours * 60);
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

export function formatClientFullName(
  event: Pick<DesktopBookingEvent, "clientName" | "clientSurname">,
): string {
  return [event.clientName, event.clientSurname].filter(Boolean).join(" ").trim();
}

export function computeTooltipPosition(rect: HoverTooltipState["rect"]): TooltipPosition {
  const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
  const vh = typeof window !== "undefined" ? window.innerHeight : 800;
  const gap = 8;
  const fitsRight = rect.right + gap + TOOLTIP_WIDTH <= vw - 8;
  const left = fitsRight ? rect.right + gap : Math.max(8, rect.left - gap - TOOLTIP_WIDTH);
  const estimatedHeight = 200;
  const top = Math.max(8, Math.min(rect.top, vh - estimatedHeight - 8));
  return { left, top };
}

export function computeSlotHeightForContainer(clientHeight: number): number | null {
  const available = clientHeight - COLUMN_HEADER_TOTAL - 6;
  if (available <= 100) return null;
  return Math.max(14, Math.floor((available / ADMIN_TIME_SLOTS) * 10) / 10);
}

export function computeAvailableSlotKeys(params: {
  dateStr: string;
  daySchedule: DesktopBookingsDayResponse;
  dragBookingType: DesktopBookingProcess | null | undefined;
}): Set<string> {
  const bookingType = params.dragBookingType;
  if (!bookingType || bookingType.duration <= 0) return new Set<string>();
  const slots = computeAdminAvailableSlots({
    dateStr: params.dateStr,
    durationHours: bookingType.duration,
    treatmentIds: bookingType.treatments,
    centers: params.daySchedule.centers,
    workers: params.daySchedule.workers,
    dayShifts: params.daySchedule.dayShifts,
    bookings: params.daySchedule.bookings,
    treatments: params.daySchedule.treatments,
    equipments: params.daySchedule.equipments,
    processes: params.daySchedule.processes,
    useWorkerTreatmentDuration: false,
  });
  const keys = new Set<string>();
  for (const slot of slots) {
    const startH = adminUtcMsToMadridDecimalHour(slot.startMs);
    for (let h = startH; h < startH + slot.durationHours - 1e-6; h += 0.25) {
      keys.add(`${slot.workerIndex}:${Math.round(h * 4) / 4}`);
    }
  }
  return keys;
}

export function computeRedLineTopPx(params: {
  dateStr: string;
  nowMs: number;
  slotHeight: number;
}): number | null {
  if (params.dateStr !== getTodayMadridDateStr(params.nowMs)) return null;
  const parts = getAdminMadridParts(params.nowMs);
  const decimalHour = parts.hours + parts.minutes / 60;
  if (decimalHour < ADMIN_STARTING_HOUR || decimalHour > 20.25) return null;
  return (
    COLUMN_HEADER_TOTAL +
    (decimalHour - ADMIN_STARTING_HOUR) * ADMIN_HOUR_TIME_SLOTS * params.slotHeight
  );
}

export function isHourInRange(decimalHour: number, range: SlotTimeRange | null): boolean {
  return Boolean(range && decimalHour >= range.start && decimalHour < range.end);
}

function isFullDayDragType(dragBookingType: DesktopBookingProcess | null | undefined): boolean {
  return Boolean(
    dragBookingType && dragBookingType.processId > 97 && dragBookingType.processId < 103,
  );
}

export function computeDragPreviewEndHour(params: {
  decimalHour: number;
  dragBookingType?: DesktopBookingProcess | null;
  draggingEvent?: DesktopBookingEvent | null;
}): number {
  if (isFullDayDragType(params.dragBookingType)) {
    return params.decimalHour;
  }
  const activeDuration = params.dragBookingType?.duration ?? params.draggingEvent?.duration ?? 0.25;
  return params.decimalHour + Math.max(0.25, activeDuration) - 0.25;
}

const DOUBLE_CLICK_DELAY_MS = 220;

/** Defers single-click slightly when a double-click handler is present so dblclick never gets swallowed by a modal. */
export function createDeferredClickDispatcher(hasDoubleClick: () => boolean) {
  let timer: number | undefined;
  const cancel = () => {
    if (timer !== undefined) {
      window.clearTimeout(timer);
      timer = undefined;
    }
  };
  return {
    cancel,
    click: (run: () => void) => {
      cancel();
      if (!hasDoubleClick()) {
        run();
        return;
      }
      timer = window.setTimeout(() => {
        timer = undefined;
        run();
      }, DOUBLE_CLICK_DELAY_MS);
    },
    doubleClick: (run: () => void) => {
      cancel();
      run();
    },
  };
}

export function resolveEventSurfaceClass(params: {
  isSelectionPreview: boolean;
  hasPreviewOverlap: boolean;
  isFaded: boolean;
  isWorker: boolean;
}): string {
  if (params.isSelectionPreview) {
    const ringClass = params.hasPreviewOverlap ? "ring-rose-600" : "ring-stone-900";
    return `pointer-events-none shadow-md ring-2 ${ringClass}`;
  }
  if (params.isFaded) {
    return "cursor-not-allowed ring-1 ring-stone-400/80";
  }
  if (params.isWorker) {
    return "cursor-default shadow-[0_1px_2px_rgba(0,0,0,0.08)] ring-1 ring-black/10";
  }
  return "cursor-pointer shadow-[0_1px_2px_rgba(0,0,0,0.08)] ring-1 ring-black/10 hover:shadow-sm hover:brightness-[0.96]";
}
