import type { BookingAvailabilityResponse, BookingSlot, PublicCenter } from "@in-and-out/domain";
import { createEffect, createMemo, createSignal, type Accessor } from "solid-js";
import { addDaysToDateStr, buildUpcomingWorkingDates, toMadridDateStr } from "./bookingSchedule";

export type CenterAvailability = BookingAvailabilityResponse["centers"][number];

const AVAILABILITY_CACHE_TTL_MS = 60_000;

interface CachedAvailabilityEntry {
  response: BookingAvailabilityResponse;
  expiresAt: number;
}

export interface BookingAvailabilityOptions {
  centers: Accessor<PublicCenter[]>;
  selectedOnlineIds: Accessor<string[]>;
  initialDate: string | null;
  initialCenterId: string | null;
  initialSlotStart: number | null;
  storeSelectedCenterId: Accessor<string | null>;
  onSelectStoreCenter: (centerId: string) => void;
  loadAvailability: (params: {
    date: string;
    treatmentIds: string[];
  }) => Promise<BookingAvailabilityResponse> | null;
}

export interface BookingAvailabilityState {
  todayStr: string;
  tomorrowStr: string;
  workingDates: Accessor<string[]>;
  selectedDate: Accessor<string>;
  setSelectedDate: (date: string) => void;
  selectedCenterId: Accessor<string | null>;
  selectCenter: (centerId: string) => void;
  selectedSlot: Accessor<BookingSlot | null>;
  setSelectedSlot: (slot: BookingSlot | null) => void;
  availability: Accessor<BookingAvailabilityResponse | null>;
  availabilityLoading: Accessor<boolean>;
  availabilityError: Accessor<boolean>;
  activeCenter: Accessor<PublicCenter | null>;
  activeCenterAvailability: Accessor<CenterAvailability | null>;
  morningSlots: Accessor<BookingSlot[]>;
  afternoonSlots: Accessor<BookingSlot[]>;
  allCentersClosed: Accessor<boolean>;
  otherAvailableCenter: Accessor<PublicCenter | null>;
  selectNextWorkingDate: () => void;
  refetchAvailability: () => void;
  clearAvailabilityCache: () => void;
}

function buildAvailabilityCacheKey(date: string, treatmentIds: readonly string[]): string {
  const sortedIds = [...treatmentIds].sort((a, b) => a.localeCompare(b)).join(",");
  return `${date}|${sortedIds}`;
}

function readValidCacheEntry(
  cache: Map<string, CachedAvailabilityEntry>,
  key: string,
  retryTick: number,
): BookingAvailabilityResponse | null {
  if (retryTick !== 0) return null;
  const cached = cache.get(key);
  return cached && cached.expiresAt > Date.now() ? cached.response : null;
}

function createAvailabilityFetcher(params: {
  selectedOnlineIds: Accessor<string[]>;
  selectedDate: Accessor<string>;
  loadAvailability: BookingAvailabilityOptions["loadAvailability"];
}) {
  const cache = new Map<string, CachedAvailabilityEntry>();
  const [availability, setAvailability] = createSignal<BookingAvailabilityResponse | null>(null);
  const [loading, setLoading] = createSignal(false);
  const [hasError, setHasError] = createSignal(false);
  const [retryTick, setRetryTick] = createSignal(0);
  let requestSeq = 0;

  const setIdleResponse = (response: BookingAvailabilityResponse | null) => {
    requestSeq += 1;
    setAvailability(response);
    setLoading(false);
    setHasError(false);
  };

  createEffect(() => {
    const ids = params.selectedOnlineIds();
    const date = params.selectedDate();
    const tick = retryTick();
    if (ids.length === 0 || !date) {
      setIdleResponse(null);
      return;
    }

    const cacheKey = buildAvailabilityCacheKey(date, ids);
    const cached = readValidCacheEntry(cache, cacheKey, tick);
    if (cached) {
      setIdleResponse(cached);
      return;
    }

    const promise = params.loadAvailability({ date, treatmentIds: ids });
    if (!promise) {
      setIdleResponse(null);
      return;
    }

    const reqId = ++requestSeq;
    setLoading(true);
    setHasError(false);
    void promise
      .then((res) => {
        if (reqId !== requestSeq) return;
        cache.set(cacheKey, { response: res, expiresAt: Date.now() + AVAILABILITY_CACHE_TTL_MS });
        setAvailability(res);
        setLoading(false);
      })
      .catch(() => {
        if (reqId !== requestSeq) return;
        setHasError(true);
        setLoading(false);
      });
  });

  return {
    availability,
    loading,
    hasError,
    refetch: () => setRetryTick((prev) => prev + 1),
    clearCache: () => cache.clear(),
  };
}

function registerSelectionSyncEffects(params: {
  centers: Accessor<PublicCenter[]>;
  workingDates: Accessor<string[]>;
  initialDate: string | null;
  storeSelectedCenterId: Accessor<string | null>;
  selectedCenterId: Accessor<string | null>;
  setSelectedCenterId: (id: string | null) => void;
  selectedDate: Accessor<string>;
  setSelectedDate: (date: string) => void;
  selectedOnlineIds: Accessor<string[]>;
  setSelectedSlot: (slot: BookingSlot | null) => void;
  availability: Accessor<BookingAvailabilityResponse | null>;
  pendingRestoreSlotStart: Accessor<number | null>;
  setPendingRestoreSlotStart: (start: number | null) => void;
}): void {
  createEffect(() => {
    const list = params.centers();
    if (list.length === 0) return;
    const current = params.selectedCenterId();
    if (current && list.some((c) => c.id === current)) return;
    const storeId = params.storeSelectedCenterId();
    const validStore = storeId && list.some((c) => c.id === storeId) ? storeId : null;
    params.setSelectedCenterId(validStore ?? list[0]!.id);
  });

  createEffect(() => {
    const dates = params.workingDates();
    if (!params.initialDate && dates.length > 0 && !dates.includes(params.selectedDate())) {
      params.setSelectedDate(dates[0]!);
    }
  });

  createEffect(() => {
    params.selectedOnlineIds();
    params.selectedDate();
    params.setSelectedSlot(null);
  });

  createEffect(() => {
    const res = params.availability();
    const restoreStart = params.pendingRestoreSlotStart();
    if (!res?.bookingOnlineEnabled || restoreStart === null) return;
    const centerAvail = res.centers.find((c) => c.centerId === params.selectedCenterId());
    if (!centerAvail) return;
    const matchedSlot = centerAvail.slots.find((s) => s.start === restoreStart);
    if (matchedSlot) params.setSelectedSlot(matchedSlot);
    params.setPendingRestoreSlotStart(null);
  });
}

function createDerivedSlotViews(params: {
  centers: Accessor<PublicCenter[]>;
  selectedCenterId: Accessor<string | null>;
  availability: Accessor<BookingAvailabilityResponse | null>;
}) {
  const activeCenter = createMemo(() => {
    const list = params.centers();
    const id = params.selectedCenterId();
    return list.find((c) => c.id === id) ?? list[0] ?? null;
  });
  const activeCenterAvailability = createMemo(() => {
    const res = params.availability();
    const center = activeCenter();
    return res && center ? (res.centers.find((c) => c.centerId === center.id) ?? null) : null;
  });
  const morningSlots = createMemo(() =>
    (activeCenterAvailability()?.slots ?? []).filter((s) => Number(s.timeLabel.slice(0, 2)) < 14),
  );
  const afternoonSlots = createMemo(() =>
    (activeCenterAvailability()?.slots ?? []).filter((s) => Number(s.timeLabel.slice(0, 2)) >= 14),
  );
  const allCentersClosed = createMemo(() => {
    const res = params.availability();
    return Boolean(res && res.centers.length > 0 && res.centers.every((c) => c.closed));
  });
  const otherAvailableCenter = createMemo(() => {
    const res = params.availability();
    const currentId = activeCenter()?.id;
    const other = res?.centers.find(
      (c) => c.centerId !== currentId && !c.closed && c.slots.length > 0,
    );
    return other ? (params.centers().find((c) => c.id === other.centerId) ?? null) : null;
  });

  return {
    activeCenter,
    activeCenterAvailability,
    morningSlots,
    afternoonSlots,
    allCentersClosed,
    otherAvailableCenter,
  };
}

function resolveNextWorkingDate(dates: readonly string[], currentDate: string): string {
  const idx = dates.indexOf(currentDate);
  return idx >= 0 && idx + 1 < dates.length ? dates[idx + 1]! : addDaysToDateStr(currentDate, 1);
}

function createScheduleSignals(options: BookingAvailabilityOptions) {
  const todayStr = toMadridDateStr();
  const tomorrowStr = addDaysToDateStr(todayStr, 1);
  const workingDates = createMemo(() => buildUpcomingWorkingDates(options.centers(), 14));
  const [selectedDate, setSelectedDate] = createSignal<string>(
    options.initialDate ?? workingDates()[0] ?? todayStr,
  );
  const [selectedCenterId, setSelectedCenterId] = createSignal<string | null>(
    options.initialCenterId ?? options.storeSelectedCenterId(),
  );
  const [selectedSlot, setSelectedSlot] = createSignal<BookingSlot | null>(null);
  const [pendingRestoreSlotStart, setPendingRestoreSlotStart] = createSignal<number | null>(
    options.initialSlotStart,
  );
  return {
    todayStr,
    tomorrowStr,
    workingDates,
    selectedDate,
    setSelectedDate,
    selectedCenterId,
    setSelectedCenterId,
    selectedSlot,
    setSelectedSlot,
    pendingRestoreSlotStart,
    setPendingRestoreSlotStart,
  };
}

export function createBookingAvailabilityState(
  options: BookingAvailabilityOptions,
): BookingAvailabilityState {
  const schedule = createScheduleSignals(options);
  const fetcher = createAvailabilityFetcher({
    selectedOnlineIds: options.selectedOnlineIds,
    selectedDate: schedule.selectedDate,
    loadAvailability: options.loadAvailability,
  });

  registerSelectionSyncEffects({
    centers: options.centers,
    workingDates: schedule.workingDates,
    initialDate: options.initialDate,
    storeSelectedCenterId: options.storeSelectedCenterId,
    selectedCenterId: schedule.selectedCenterId,
    setSelectedCenterId: schedule.setSelectedCenterId,
    selectedDate: schedule.selectedDate,
    setSelectedDate: schedule.setSelectedDate,
    selectedOnlineIds: options.selectedOnlineIds,
    setSelectedSlot: schedule.setSelectedSlot,
    availability: fetcher.availability,
    pendingRestoreSlotStart: schedule.pendingRestoreSlotStart,
    setPendingRestoreSlotStart: schedule.setPendingRestoreSlotStart,
  });

  const derived = createDerivedSlotViews({
    centers: options.centers,
    selectedCenterId: schedule.selectedCenterId,
    availability: fetcher.availability,
  });

  return {
    ...derived,
    todayStr: schedule.todayStr,
    tomorrowStr: schedule.tomorrowStr,
    workingDates: schedule.workingDates,
    selectedDate: schedule.selectedDate,
    setSelectedDate: schedule.setSelectedDate,
    selectedCenterId: schedule.selectedCenterId,
    selectCenter: (centerId: string) => {
      schedule.setSelectedCenterId(centerId);
      schedule.setSelectedSlot(null);
      options.onSelectStoreCenter(centerId);
    },
    selectedSlot: schedule.selectedSlot,
    setSelectedSlot: schedule.setSelectedSlot,
    availability: fetcher.availability,
    availabilityLoading: fetcher.loading,
    availabilityError: fetcher.hasError,
    selectNextWorkingDate: () =>
      schedule.setSelectedDate(
        resolveNextWorkingDate(schedule.workingDates(), schedule.selectedDate()),
      ),
    refetchAvailability: fetcher.refetch,
    clearAvailabilityCache: fetcher.clearCache,
  };
}
