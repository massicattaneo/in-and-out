import type { DesktopApiClient } from "@in-and-out/api-client";
import type { DesktopBookingsDayResponse } from "@in-and-out/domain";
import { useSearchParams } from "@solidjs/router";
import {
  createEffect,
  createMemo,
  createSignal,
  onCleanup,
  onMount,
  type Accessor,
  type Setter,
} from "solid-js";
import {
  addDaysToDateStr,
  getNextWorkingDateStr,
  getPrevWorkingDateStr,
  sortBookingWorkers,
} from "../appointmentUtils";
import { getTodayMadridDateStr, isValidDateStr } from "../cashDateUtils";
import { createDayScheduleLoader } from "./createDayScheduleLoader";

const VISIBLE_CENTERS_STORAGE_KEY = "in-and-out-desktop.visible-centers";
/** How often the appointments grid checks whether another center changed the selected day. */
const REVISION_POLL_MS = 5_000;

function readStoredVisibleCenters(): string[] {
  try {
    if (typeof localStorage === "undefined") return [];
    const raw = localStorage.getItem(VISIBLE_CENTERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function writeStoredVisibleCenters(centers: readonly string[]) {
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.setItem(VISIBLE_CENTERS_STORAGE_KEY, JSON.stringify(centers));
  } catch {
    // Ignore storage failures in restricted webviews.
  }
}

function detectInitialNarrowViewport(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia("(max-width: 767px)").matches
    : false;
}

function isEditableKeyboardTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  return (
    el.tagName === "INPUT" ||
    el.tagName === "TEXTAREA" ||
    el.tagName === "SELECT" ||
    el.isContentEditable
  );
}

function resolveDateFromArrowKey(key: string, currentDate: string): string | null {
  if (key === "ArrowRight") return getNextWorkingDateStr(currentDate);
  if (key === "ArrowLeft") return getPrevWorkingDateStr(currentDate);
  if (key === "ArrowDown") return addDaysToDateStr(currentDate, 7);
  if (key === "ArrowUp") return addDaysToDateStr(currentDate, -7);
  return null;
}

function registerAppointmentsWindowListeners(params: {
  setNowMs: Setter<number>;
  setIsNarrow: Setter<boolean>;
  checkForRemoteChanges: () => Promise<void>;
  isAnyModalOpen: Accessor<boolean>;
  selectedDate: Accessor<string>;
  selectDateInUrl: (nextDate: string) => void;
}) {
  onMount(() => {
    const timer = setInterval(() => params.setNowMs(Date.now()), 60_000);
    const revisionTimer = setInterval(() => void params.checkForRemoteChanges(), REVISION_POLL_MS);
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") void params.checkForRemoteChanges();
    };
    const onWindowFocus = () => void params.checkForRemoteChanges();
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("focus", onWindowFocus);
    const mq =
      typeof window !== "undefined" && typeof window.matchMedia === "function"
        ? window.matchMedia("(max-width: 767px)")
        : null;
    const onMqChange = (e: MediaQueryListEvent) => params.setIsNarrow(e.matches);
    mq?.addEventListener("change", onMqChange);
    const handleKeyDown = (event: KeyboardEvent) => {
      if (params.isAnyModalOpen() || isEditableKeyboardTarget(event.target)) return;
      const nextDate = resolveDateFromArrowKey(event.key, params.selectedDate());
      if (!nextDate) return;
      event.preventDefault();
      params.selectDateInUrl(nextDate);
    };
    document.addEventListener("keydown", handleKeyDown);
    onCleanup(() => {
      clearInterval(timer);
      clearInterval(revisionTimer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("focus", onWindowFocus);
      mq?.removeEventListener("change", onMqChange);
      document.removeEventListener("keydown", handleKeyDown);
    });
  });
}

function createSelectedDateState(onDateChange: () => void) {
  const [searchParams, setSearchParams] = useSearchParams<{ date?: string }>();
  const selectedDate = createMemo(() => {
    const raw = Array.isArray(searchParams.date) ? searchParams.date[0] : searchParams.date;
    return isValidDateStr(raw) ? raw : getTodayMadridDateStr();
  });

  const selectDateInUrl = (nextDate: string) => {
    onDateChange();
    setSearchParams({ date: nextDate }, { replace: true });
  };

  return { selectedDate, selectDateInUrl };
}

function createTemporaryNotice() {
  const [notice, setNotice] = createSignal<string | null>(null);

  const showTempNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => {
      if (notice() === msg) setNotice(null);
    }, 4500);
  };

  return { notice, setNotice, showTempNotice };
}

function createVisibleWorkersState(params: {
  daySchedule: Accessor<DesktopBookingsDayResponse | null>;
  isWorker: Accessor<boolean>;
}) {
  const [visibleCenters, setVisibleCenters] = createSignal<string[]>(readStoredVisibleCenters());
  const [mobileWorkerIdx, setMobileWorkerIdx] = createSignal(0);

  const initializeDefaultCenters = (allowedCenterIds: string[]) => {
    if (!params.isWorker() && visibleCenters().length === 0 && allowedCenterIds.length > 0) {
      setVisibleCenters(allowedCenterIds);
      writeStoredVisibleCenters(allowedCenterIds);
    }
  };

  const toggleCenter = (centerId: string) => {
    const current = visibleCenters();
    const next = current.includes(centerId)
      ? current.filter((id) => id !== centerId)
      : [...current, centerId];
    setVisibleCenters(next);
    writeStoredVisibleCenters(next);
  };

  const visibleWorkers = createMemo(() => {
    const schedule = params.daySchedule();
    if (!schedule) return [];
    const filtered = schedule.workers.filter((worker) => {
      if (params.isWorker()) {
        return schedule.restrictedWorkerId ? worker.id === schedule.restrictedWorkerId : false;
      }
      const shift = schedule.dayShifts.find((s) => s.workerIndex === worker.index);
      if (!shift) return false;
      const center = schedule.centers.find((c) => c.index === shift.centerIndex);
      return center ? visibleCenters().includes(center.id) : false;
    });
    return sortBookingWorkers(filtered, schedule.dayShifts, schedule.centers);
  });

  createEffect(() => {
    const count = visibleWorkers().length;
    if (count > 0 && mobileWorkerIdx() >= count) {
      setMobileWorkerIdx(0);
    }
  });

  const activeMobileWorkerList = createMemo(() => {
    const item = visibleWorkers()[mobileWorkerIdx()];
    return item ? [item] : [];
  });

  return {
    visibleCenters,
    visibleWorkers,
    mobileWorkerIdx,
    setMobileWorkerIdx,
    activeMobileWorkerList,
    toggleCenter,
    initializeDefaultCenters,
  };
}

export interface AppointmentsDayStateParams {
  desktopClient: Accessor<DesktopApiClient>;
  isWorker: Accessor<boolean>;
  isAnyModalOpen: Accessor<boolean>;
  isInteractionActive: Accessor<boolean>;
  onDateChange: () => void;
}

export function createAppointmentsDayState(params: AppointmentsDayStateParams) {
  const { selectedDate, selectDateInUrl } = createSelectedDateState(params.onDateChange);
  const [daySchedule, setDaySchedule] = createSignal<DesktopBookingsDayResponse | null>(null);
  const [loading, setLoading] = createSignal(true);
  const [error, setError] = createSignal<string | null>(null);
  const [nowMs, setNowMs] = createSignal(Date.now());
  const [isNarrow, setIsNarrow] = createSignal(detectInitialNarrowViewport());
  const { notice, setNotice, showTempNotice } = createTemporaryNotice();

  const workers = createVisibleWorkersState({
    daySchedule,
    isWorker: params.isWorker,
  });

  const { loadDay, checkForRemoteChanges } = createDayScheduleLoader({
    desktopClient: params.desktopClient,
    selectedDate,
    daySchedule,
    setDaySchedule,
    loading,
    setLoading,
    setError,
    isInteractionActive: params.isInteractionActive,
    onAllowedCentersLoaded: workers.initializeDefaultCenters,
  });

  createEffect(() => {
    void loadDay(selectedDate());
  });

  registerAppointmentsWindowListeners({
    setNowMs,
    setIsNarrow,
    checkForRemoteChanges,
    isAnyModalOpen: params.isAnyModalOpen,
    selectedDate,
    selectDateInUrl,
  });

  return {
    selectedDate,
    daySchedule,
    loading,
    error,
    notice,
    setNotice,
    nowMs,
    visibleCenters: workers.visibleCenters,
    visibleWorkers: workers.visibleWorkers,
    mobileWorkerIdx: workers.mobileWorkerIdx,
    setMobileWorkerIdx: workers.setMobileWorkerIdx,
    isNarrow,
    activeMobileWorkerList: workers.activeMobileWorkerList,
    loadDay,
    selectDateInUrl,
    toggleCenter: workers.toggleCenter,
    showTempNotice,
  };
}
