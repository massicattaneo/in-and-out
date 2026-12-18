import type {
  BookingAvailabilityResponse,
  BookingSlot,
  CreateBookingInput,
  CreatedBookingResponse,
  CustomerAccountOverview,
  PublicCenter,
  PublicTreatment,
} from "@in-and-out/domain";
import { calculateBonusBundlePricing } from "@in-and-out/domain/pricing";
import { Button } from "@in-and-out/ui";
import { RouterContext } from "@solidjs/router";
import { createEffect, createMemo, createSignal, For, Show, Suspense, useContext } from "solid-js";
import { isServer } from "solid-js/web";
import { useCustomerPlatform } from "../CustomerHomePage";
import { AuthModal, type AuthModalSummary } from "./AuthModal";
import { useAuth } from "./authStore";
import { useBonuses } from "./bonusesStore";
import { getCenterDisplayName } from "./centerHelpers";
import { useCenters } from "./centersStore";
import { COPY, useLocale, type Locale } from "./i18n";
import { SeoHead } from "./seo";
import {
  formatEuroPrice,
  getAccountBasePath,
  getBookingBasePath,
  getBookingHref,
  getLocaleBasePath,
  getLocalizedTreatmentDescription,
  getLocalizedTreatmentTitle,
  getLocalizedTreatmentType,
  getTreatmentTypeTabs,
} from "./treatmentHelpers";
import { useTreatments } from "./treatmentsStore";

export interface DesktopBookingPageProps {
  treatments?: PublicTreatment[];
  mostRequested?: PublicTreatment[];
  centers?: PublicCenter[];
  initialTreatmentIds?: string[];
  initialDate?: string;
  initialCenterId?: string;
  fetchAvailability?: (input: {
    date: string;
    treatmentIds: string[];
  }) => Promise<BookingAvailabilityResponse>;
  createBooking?: (input: CreateBookingInput) => Promise<CreatedBookingResponse>;
}

const MADRID_TZ = "Europe/Madrid";
const DEFAULT_PREVIEW_TREATMENTS_COUNT = 5;

function scrollElementBy(el: HTMLElement | undefined, delta: number) {
  if (!el || typeof el.scrollBy !== "function") return;
  el.scrollBy({ left: delta, behavior: "smooth" });
}

function scrollToSection(id: string) {
  if (isServer || typeof document === "undefined") return;
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
}

function isMobileViewport(): boolean {
  if (isServer || typeof window === "undefined") return false;
  if (typeof window.matchMedia === "function") {
    return window.matchMedia("(max-width: 1023px)").matches;
  }
  return window.innerWidth < 1024;
}

function scrollToSectionAfterPaint(id: string) {
  if (isServer || typeof window === "undefined") return;
  window.requestAnimationFrame(() => {
    scrollToSection(id);
  });
}

function normalizeSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();
}

/** Formats a UTC Date as a `YYYY-MM-DD` string in `Europe/Madrid`. */
export function toMadridDateStr(date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: MADRID_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const lookup = new Map(parts.map((p) => [p.type, p.value]));
  return `${lookup.get("year")}-${lookup.get("month")}-${lookup.get("day")}`;
}

function addDaysToDateStr(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const next = new Date(Date.UTC(y!, m! - 1, d! + days, 12, 0, 0));
  return `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, "0")}-${String(next.getUTCDate()).padStart(2, "0")}`;
}

function getDayOfWeekFromDateStr(dateStr: string): number {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y!, m! - 1, d!, 12, 0, 0)).getUTCDay();
}

function buildUpcomingWorkingDates(
  centers: readonly PublicCenter[],
  count = 14,
  baseDate = new Date(),
): string[] {
  const openWeekdays = new Set<number>();
  for (const center of centers) {
    for (const wh of center.weeklyHours) {
      openWeekdays.add(wh.dayOfWeek);
    }
  }
  const hasSchedule = openWeekdays.size > 0;
  const todayStr = toMadridDateStr(baseDate);
  const dates: string[] = [];
  let offset = 0;

  while (dates.length < count && offset < 45) {
    const candidate = addDaysToDateStr(todayStr, offset);
    const dow = getDayOfWeekFromDateStr(candidate);
    const isOpen = hasSchedule ? openWeekdays.has(dow) : dow !== 0;
    if (isOpen) {
      dates.push(candidate);
    }
    offset += 1;
  }

  return dates.length > 0 ? dates : [todayStr];
}

function formatDateChipParts(
  dateStr: string,
  locale: Locale,
  todayStr: string,
  tomorrowStr: string,
) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dateObj = new Date(Date.UTC(y!, m! - 1, d!, 12, 0, 0));
  const loc = locale === "en" ? "en-GB" : "es-ES";
  const weekday = new Intl.DateTimeFormat(loc, { weekday: "short", timeZone: "UTC" })
    .format(dateObj)
    .replace(".", "");
  const month = new Intl.DateTimeFormat(loc, { month: "short", timeZone: "UTC" })
    .format(dateObj)
    .replace(".", "");
  const fullLabel = new Intl.DateTimeFormat(loc, {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(dateObj);

  const badge =
    dateStr === todayStr
      ? COPY.booking.todayLabel
      : dateStr === tomorrowStr
        ? COPY.booking.tomorrowLabel
        : null;

  return {
    weekday,
    dayNumber: String(d),
    month,
    fullLabel,
    badge,
  };
}

function readInitialQueryParams(search: string) {
  const params = new URLSearchParams(search);
  const ids: string[] = [];
  const single = params.get("tratamiento") ?? params.get("treatment");
  if (single?.trim()) {
    ids.push(single.trim());
  }
  const multi = params.get("tratamientos") ?? params.get("treatments");
  if (multi?.trim()) {
    for (const part of multi.split(",")) {
      const clean = part.trim();
      if (clean && !ids.includes(clean)) ids.push(clean);
    }
  }
  const dateParam = params.get("fecha") ?? params.get("date");
  const validDate =
    dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam.trim()) ? dateParam.trim() : null;
  const centerParam = params.get("centro") ?? params.get("center");
  const hourParam = params.get("hora") ?? params.get("hour");
  const validHour = hourParam && /^\d+$/.test(hourParam.trim()) ? Number(hourParam.trim()) : null;

  return {
    treatmentIds: ids,
    date: validDate,
    centerId: centerParam?.trim() || null,
    slotStart: validHour,
  };
}

function DesktopBookingPageContent(props: DesktopBookingPageProps) {
  const { locale, t } = useLocale();
  const platform = useCustomerPlatform();
  const auth = useAuth();
  const router = useContext(RouterContext);
  const treatmentsStore = useTreatments();
  const centersStore = useCenters();
  const { bonuses } = useBonuses();

  const initialSearch = () =>
    router?.location.search ??
    (!isServer && typeof window !== "undefined" ? window.location.search : "");
  const parsedInitial = readInitialQueryParams(initialSearch());

  const allTreatments = () => props.treatments ?? treatmentsStore.treatments();
  const onlineTreatments = createMemo(() => allTreatments().filter((tr) => tr.canBookOnline));
  const mostRequestedOnline = createMemo(() => {
    const source = props.mostRequested ?? treatmentsStore.mostRequested();
    return source.filter((tr) => tr.canBookOnline).slice(0, 4);
  });
  const centers = () => props.centers ?? centersStore.centers();

  const initialTreatmentIds = props.initialTreatmentIds ?? parsedInitial.treatmentIds;
  const [selectedIds, setSelectedIds] = createSignal<string[]>(initialTreatmentIds);
  const [step1Expanded, setStep1Expanded] = createSignal(initialTreatmentIds.length === 0);
  const [mobileStep, setMobileStep] = createSignal<1 | 2>(initialTreatmentIds.length > 0 ? 2 : 1);
  const [searchQuery, setSearchQuery] = createSignal("");
  const [activeCategory, setActiveCategory] = createSignal<string>("all");
  const [showAllTreatments, setShowAllTreatments] = createSignal(false);

  const todayStr = toMadridDateStr();
  const tomorrowStr = addDaysToDateStr(todayStr, 1);

  const workingDates = createMemo(() => buildUpcomingWorkingDates(centers(), 14));
  const [selectedDate, setSelectedDate] = createSignal<string>(
    props.initialDate ?? parsedInitial.date ?? workingDates()[0] ?? todayStr,
  );
  const [selectedCenterId, setSelectedCenterId] = createSignal<string | null>(
    props.initialCenterId ?? parsedInitial.centerId ?? centersStore.selectedCenterId(),
  );
  const [selectedSlot, setSelectedSlot] = createSignal<BookingSlot | null>(null);
  const [pendingRestoreSlotStart, setPendingRestoreSlotStart] = createSignal<number | null>(
    parsedInitial.slotStart,
  );

  const [authModalOpen, setAuthModalOpen] = createSignal(false);
  const [submittingBooking, setSubmittingBooking] = createSignal(false);
  const [bookingError, setBookingError] = createSignal<string | null>(null);
  const [confirmedBooking, setConfirmedBooking] = createSignal<CreatedBookingResponse | null>(null);
  const [accountOverview, setAccountOverview] = createSignal<CustomerAccountOverview | null>(null);

  // Fetch recent bookings for signed-in users without triggering Suspense
  createEffect(() => {
    if (isServer || !auth.authenticated()) {
      setAccountOverview(null);
      return;
    }
    const client = platform().apiClient;
    if (!client?.account?.overview?.query) return;
    let cancelled = false;
    void client.account.overview
      .query()
      .then((res) => {
        if (!cancelled) setAccountOverview(res);
      })
      .catch(() => {
        if (!cancelled) setAccountOverview(null);
      });
    return () => {
      cancelled = true;
    };
  });

  const repeatTreatments = createMemo(() => {
    const overview = accountOverview();
    if (!overview || overview.bookings.length === 0) return [];
    const seen = new Set<string>();
    const byId = new Map<string, PublicTreatment>(onlineTreatments().map((tr) => [tr.id, tr]));
    const result: PublicTreatment[] = [];
    for (const booking of overview.bookings) {
      for (const trId of booking.treatments) {
        if (seen.has(trId)) continue;
        const found = byId.get(trId);
        if (found) {
          seen.add(trId);
          result.push(found);
          if (result.length >= 4) return result;
        }
      }
    }
    return result;
  });

  // Sync default center once centers load
  createEffect(() => {
    const list = centers();
    if (list.length === 0) return;
    const current = selectedCenterId();
    if (!current || !list.some((c) => c.id === current)) {
      const storeCenter = centersStore.selectedCenterId();
      const validStore = storeCenter && list.some((c) => c.id === storeCenter) ? storeCenter : null;
      setSelectedCenterId(validStore ?? list[0]!.id);
    }
  });

  // Sync date to first working date when initial date isn't specified
  createEffect(() => {
    const dates = workingDates();
    if (!props.initialDate && !parsedInitial.date && dates.length > 0) {
      if (!dates.includes(selectedDate())) {
        setSelectedDate(dates[0]!);
      }
    }
  });

  const treatmentById = createMemo(() => {
    const map = new Map<string, PublicTreatment>();
    for (const tr of allTreatments()) {
      map.set(tr.id, tr);
    }
    return map;
  });

  const selectedOnlineTreatments = createMemo(() => {
    const map = treatmentById();
    return selectedIds()
      .map((id) => map.get(id))
      .filter((tr): tr is PublicTreatment => Boolean(tr && tr.canBookOnline));
  });

  const selectedOfflineTreatments = createMemo(() => {
    const map = treatmentById();
    return selectedIds()
      .map((id) => map.get(id))
      .filter((tr): tr is PublicTreatment => Boolean(tr && !tr.canBookOnline));
  });

  const selectedOnlineIds = createMemo(() => selectedOnlineTreatments().map((tr) => tr.id));

  const categoryTabs = createMemo(() => getTreatmentTypeTabs(onlineTreatments(), locale()));

  const filteredTreatments = createMemo(() => {
    const query = normalizeSearchText(searchQuery());
    const cat = activeCategory();
    const loc = locale();

    return onlineTreatments().filter((tr) => {
      if (cat !== "all" && tr.type !== cat) return false;
      if (!query) return true;
      const title = normalizeSearchText(getLocalizedTreatmentTitle(tr, loc));
      const esTitle = normalizeSearchText(tr.title);
      const type = normalizeSearchText(getLocalizedTreatmentType(tr, loc));
      const desc = normalizeSearchText(getLocalizedTreatmentDescription(tr, loc));
      return (
        title.includes(query) ||
        esTitle.includes(query) ||
        type.includes(query) ||
        desc.includes(query)
      );
    });
  });

  const hasActiveFilter = () => searchQuery().trim().length > 0 || activeCategory() !== "all";

  const visibleTreatments = createMemo(() => {
    if (hasActiveFilter() || showAllTreatments()) {
      return filteredTreatments();
    }
    const popular = mostRequestedOnline();
    if (popular.length > 0) return popular;
    return onlineTreatments().slice(0, DEFAULT_PREVIEW_TREATMENTS_COUNT);
  });

  const treatmentListHeading = () => {
    if (searchQuery().trim().length > 0) {
      return `${t(COPY.booking.searchResultsHeading)} (${filteredTreatments().length})`;
    }
    if (activeCategory() !== "all") {
      const catLabel =
        categoryTabs().find((tab) => tab.type === activeCategory())?.displayType ?? "";
      return `${catLabel} (${filteredTreatments().length})`;
    }
    if (showAllTreatments()) {
      return `${t(COPY.booking.catalogHeading)} (${onlineTreatments().length})`;
    }
    if (mostRequestedOnline().length > 0) {
      return t(COPY.booking.popularHeading);
    }
    return t(COPY.booking.catalogHeading);
  };

  let categoryStripRef: HTMLDivElement | undefined;
  let dateStripRef: HTMLDivElement | undefined;

  // Live availability state & short-lived client cache (avoids Suspense unmounts & flashes)
  const availabilityCache = new Map<
    string,
    { data: BookingAvailabilityResponse; expiresAt: number }
  >();
  const [availabilityData, setAvailabilityData] = createSignal<BookingAvailabilityResponse | null>(
    null,
  );
  const [availabilityLoading, setAvailabilityLoading] = createSignal(false);
  const [availabilityError, setAvailabilityError] = createSignal(false);
  const [availabilityRetryTick, setAvailabilityRetryTick] = createSignal(0);
  let availabilitySeq = 0;

  const availabilityParams = createMemo(() => {
    const ids = selectedOnlineIds();
    const date = selectedDate();
    if (ids.length === 0 || !date) return null;
    if (!props.fetchAvailability && !platform().apiClient) return null;
    return { date, treatmentIds: ids };
  });

  createEffect(() => {
    const params = availabilityParams();
    const retryTick = availabilityRetryTick();
    if (!params) {
      availabilitySeq += 1;
      setAvailabilityData(null);
      setAvailabilityLoading(false);
      setAvailabilityError(false);
      return;
    }

    const cacheKey = `${params.date}|${[...params.treatmentIds].sort((a, b) => a.localeCompare(b)).join(",")}`;
    const cached = retryTick === 0 ? availabilityCache.get(cacheKey) : undefined;
    if (cached && cached.expiresAt > Date.now()) {
      availabilitySeq += 1;
      setAvailabilityData(cached.data);
      setAvailabilityLoading(false);
      setAvailabilityError(false);
      return;
    }

    const reqId = ++availabilitySeq;
    setAvailabilityLoading(true);
    setAvailabilityError(false);

    const loader = props.fetchAvailability
      ? props.fetchAvailability(params)
      : platform().apiClient!.booking.availability.query(params);

    void loader
      .then((res) => {
        if (reqId !== availabilitySeq) return;
        availabilityCache.set(cacheKey, { data: res, expiresAt: Date.now() + 60_000 });
        setAvailabilityData(res);
        setAvailabilityLoading(false);
      })
      .catch(() => {
        if (reqId !== availabilitySeq) return;
        setAvailabilityError(true);
        setAvailabilityLoading(false);
      });
  });

  const refetchAvailability = () => {
    setAvailabilityRetryTick((prev) => prev + 1);
  };

  // Clear selected slot when treatments or date change
  createEffect(() => {
    selectedOnlineIds();
    selectedDate();
    setSelectedSlot(null);
    setBookingError(null);
  });

  // Restore OAuth slot if present without auto-switching away from the user's selected center
  createEffect(() => {
    const data = availabilityData();
    if (!data || !data.bookingOnlineEnabled) return;

    const currentId = selectedCenterId();
    const currentCenterAvail = data.centers.find((c) => c.centerId === currentId);
    const restoreStart = pendingRestoreSlotStart();
    if (restoreStart !== null && currentCenterAvail) {
      const matchedSlot = currentCenterAvail.slots.find((s) => s.start === restoreStart);
      if (matchedSlot) {
        setSelectedSlot(matchedSlot);
      }
      setPendingRestoreSlotStart(null);
    }
  });

  const activeCenter = createMemo(() => {
    const list = centers();
    const id = selectedCenterId();
    return list.find((c) => c.id === id) ?? list[0] ?? null;
  });

  const activeCenterAvailability = createMemo(() => {
    const data = availabilityData();
    const center = activeCenter();
    if (!data || !center) return null;
    return data.centers.find((c) => c.centerId === center.id) ?? null;
  });

  const morningSlots = createMemo(() => {
    const slots = activeCenterAvailability()?.slots ?? [];
    return slots.filter((s) => Number(s.timeLabel.slice(0, 2)) < 14);
  });

  const afternoonSlots = createMemo(() => {
    const slots = activeCenterAvailability()?.slots ?? [];
    return slots.filter((s) => Number(s.timeLabel.slice(0, 2)) >= 14);
  });

  const allCentersClosed = createMemo(() => {
    const data = availabilityData();
    if (!data || data.centers.length === 0) return false;
    return data.centers.every((c) => c.closed);
  });

  const otherAvailableCenter = createMemo(() => {
    const data = availabilityData();
    const currentId = activeCenter()?.id;
    if (!data) return null;
    const avail = data.centers.find(
      (c) => c.centerId !== currentId && !c.closed && c.slots.length > 0,
    );
    if (!avail) return null;
    return centers().find((c) => c.id === avail.centerId) ?? null;
  });

  const bundlePricing = createMemo(() =>
    calculateBonusBundlePricing(
      selectedOnlineTreatments().map((tr) => ({
        id: tr.id,
        unitPrice: tr.promoPrice ?? tr.price,
        quantity: 1,
      })),
      bonuses(),
    ),
  );

  const estimatedDurationMinutes = createMemo(() => {
    const avail = availabilityData();
    if (avail && avail.totalDurationMinutes > 0) return avail.totalDurationMinutes;
    return selectedOnlineTreatments().reduce((sum, tr) => sum + tr.averageDuration, 0);
  });

  createEffect(() => {
    if (selectedOnlineTreatments().length === 0) {
      setStep1Expanded(true);
      setMobileStep(1);
    }
  });

  const goToMobileStep = (step: 1 | 2) => {
    if (step === 2 && selectedOnlineTreatments().length === 0) return;
    setMobileStep(step);
    if (step === 1) {
      setStep1Expanded(true);
    }
    if (!isServer && typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const collapseAndScrollToStep2 = () => {
    if (isMobileViewport()) {
      goToMobileStep(2);
      return;
    }
    setStep1Expanded(false);
    setMobileStep(2);
    scrollToSectionAfterPaint("booking-step-2");
  };

  const handleSelectSlot = (slot: BookingSlot) => {
    setSelectedSlot(slot);
  };

  const toggleTreatment = (id: string) => {
    const prevOnlineCount = selectedOnlineTreatments().length;
    const wasSelected = selectedIds().includes(id);
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
    if (!wasSelected && prevOnlineCount === 0 && !isMobileViewport()) {
      collapseAndScrollToStep2();
    }
  };

  const removeTreatment = (id: string) => {
    setSelectedIds((prev) => prev.filter((item) => item !== id));
  };

  const canProceedToBook = createMemo(() => {
    const data = availabilityData();
    if (data && !data.bookingOnlineEnabled) return false;
    return Boolean(
      selectedOnlineTreatments().length > 0 && activeCenter() && selectedDate() && selectedSlot(),
    );
  });

  const bookingRedirectTarget = createMemo(() => {
    const base = getBookingHref(locale(), {
      treatmentIds: selectedOnlineIds(),
      centerId: activeCenter()?.id,
      date: selectedDate(),
    });
    const slot = selectedSlot();
    if (!slot) return base;
    const sep = base.includes("?") ? "&" : "?";
    return `${base}${sep}hora=${slot.start}`;
  });

  const modalSummary = createMemo<AuthModalSummary | null>(() => {
    const selected = selectedOnlineTreatments();
    const center = activeCenter();
    const slot = selectedSlot();
    if (selected.length === 0 || !center || !slot) return null;
    const dateParts = formatDateChipParts(selectedDate(), locale(), todayStr, tomorrowStr);
    const titles = selected.map((tr) => getLocalizedTreatmentTitle(tr, locale())).join(" + ");
    return {
      treatmentsLabel: titles,
      centerLabel: getCenterDisplayName(center),
      dateTimeLabel: `${dateParts.fullLabel} · ${slot.timeLabel}–${slot.endTimeLabel}`,
      priceLabel: formatEuroPrice(bundlePricing().finalTotal),
    };
  });

  const handleConfirmBooking = async () => {
    const center = activeCenter();
    const slot = selectedSlot();
    const ids = selectedOnlineIds();
    if (!center || !slot || ids.length === 0 || submittingBooking()) return;

    setBookingError(null);
    setSubmittingBooking(true);
    try {
      const payload: CreateBookingInput = {
        date: selectedDate(),
        start: slot.start,
        centerId: center.id,
        treatmentIds: ids,
      };
      const result = props.createBooking
        ? await props.createBooking(payload)
        : await platform().apiClient!.booking.create.mutate(payload);

      availabilityCache.clear();
      setConfirmedBooking(result);
      scrollToSectionAfterPaint("booking-confirmed");
      void auth.refreshNextBooking();
    } catch (err) {
      const msg = err && typeof err === "object" && "message" in err ? String(err.message) : "";
      if (
        msg.toLowerCase().includes("no longer available") ||
        msg.toLowerCase().includes("conflict")
      ) {
        setBookingError(t(COPY.booking.slotConflictError));
      } else {
        setBookingError(t(COPY.booking.confirmError));
      }
      availabilityCache.clear();
      setSelectedSlot(null);
      refetchAvailability();
    } finally {
      setSubmittingBooking(false);
    }
  };

  const handlePrimaryAction = () => {
    if (!canProceedToBook() || submittingBooking()) return;
    if (!auth.authenticated()) {
      setAuthModalOpen(true);
      return;
    }
    void handleConfirmBooking();
  };

  const currentStepIndex = () => {
    if (selectedOnlineTreatments().length === 0) return 1;
    if (!selectedSlot()) return 2;
    return 3;
  };

  return (
    <>
      <SeoHead
        title={t(COPY.booking.seoTitle)}
        description={t(COPY.booking.seoDescription)}
        canonicalPath={getBookingBasePath(locale())}
        alternates={{ es: "/es/reservar", en: "/en/book" }}
      />

      {/* Compact Dark Editorial Hero Header (ultra-compact 2-step bar on mobile) */}
      <section class="relative overflow-hidden bg-[#111111] py-4 text-white lg:py-9">
        <div
          class="pointer-events-none absolute -top-24 -right-20 h-80 w-80 rounded-full bg-[#56ab29]/22 blur-3xl"
          aria-hidden="true"
        />
        <div
          class="pointer-events-none absolute -bottom-24 left-1/4 h-64 w-64 rounded-full bg-[#feaeff]/12 blur-3xl"
          aria-hidden="true"
        />

        <div class="relative mx-auto max-w-7xl px-3 sm:px-6 xl:px-8">
          <nav
            aria-label="Breadcrumb"
            class="hidden items-center gap-2 text-xs text-stone-400 lg:flex"
          >
            <a href={getLocaleBasePath(locale())} class="transition-colors hover:text-white">
              {t(COPY.categories.homeBreadcrumb)}
            </a>
            <span aria-hidden="true">/</span>
            <span class="text-[#d3ff00]">{t(COPY.nav.booking)}</span>
          </nav>

          <div class="flex flex-col justify-between gap-3 lg:mt-3 lg:flex-row lg:items-end lg:gap-4">
            <div>
              <h1 class="font-display text-xl font-bold tracking-tight uppercase sm:text-2xl md:text-4xl">
                {t(COPY.booking.title)}
              </h1>
              <p class="mt-1.5 hidden max-w-2xl text-xs leading-relaxed text-stone-300 lg:block lg:text-sm">
                {t(COPY.booking.subtitle)}
              </p>
            </div>

            {/* Mobile 2-step segmented bar */}
            <Show when={!confirmedBooking()}>
              <div class="grid grid-cols-2 gap-1.5 rounded-2xl border border-white/12 bg-white/6 p-1 lg:hidden">
                <button
                  type="button"
                  onClick={() => goToMobileStep(1)}
                  class={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-all ${
                    mobileStep() === 1
                      ? "bg-[#56ab29] text-white shadow-sm"
                      : "text-stone-300 hover:text-white"
                  }`}
                >
                  <span
                    class={`inline-flex h-4.5 w-4.5 items-center justify-center rounded-full text-[10px] font-bold ${
                      selectedOnlineTreatments().length > 0 && mobileStep() === 2
                        ? "bg-[#d3ff00] text-[#111111]"
                        : mobileStep() === 1
                          ? "bg-white/25 text-white"
                          : "bg-white/15 text-stone-300"
                    }`}
                  >
                    {selectedOnlineTreatments().length > 0 && mobileStep() === 2 ? "✓" : "1"}
                  </span>
                  <span>{locale() === "en" ? "Services" : "Servicios"}</span>
                  <Show when={selectedOnlineTreatments().length > 0}>
                    <span class="rounded-full bg-black/25 px-1.5 py-0.25 text-[10px] font-bold tabular-nums">
                      {selectedOnlineTreatments().length}
                    </span>
                  </Show>
                </button>
                <button
                  type="button"
                  disabled={selectedOnlineTreatments().length === 0}
                  onClick={() => goToMobileStep(2)}
                  class={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-all disabled:cursor-not-allowed disabled:opacity-40 ${
                    mobileStep() === 2
                      ? "bg-[#56ab29] text-white shadow-sm"
                      : "text-stone-300 hover:text-white"
                  }`}
                >
                  <span
                    class={`inline-flex h-4.5 w-4.5 items-center justify-center rounded-full text-[10px] font-bold ${
                      selectedSlot()
                        ? "bg-[#d3ff00] text-[#111111]"
                        : mobileStep() === 2
                          ? "bg-white/25 text-white"
                          : "bg-white/15 text-stone-300"
                    }`}
                  >
                    {selectedSlot() ? "✓" : "2"}
                  </span>
                  <span>{locale() === "en" ? "Studio & time" : "Centro y hora"}</span>
                </button>
              </div>
            </Show>

            {/* Desktop interactive 3-step progress bar */}
            <div class="hidden flex-wrap items-center gap-2 self-start lg:flex lg:self-auto">
              <For
                each={[
                  { num: 1, id: "booking-step-1", label: COPY.booking.step1Title },
                  { num: 2, id: "booking-step-2", label: COPY.booking.step2Title },
                  { num: 3, id: "booking-step-3", label: COPY.booking.step3Title },
                ]}
              >
                {(step) => {
                  const isDone = () => currentStepIndex() > step.num;
                  const isCurrent = () => currentStepIndex() === step.num;
                  return (
                    <button
                      type="button"
                      onClick={() => {
                        if (step.num === 1) setStep1Expanded(true);
                        scrollToSection(step.id);
                      }}
                      class={`inline-flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                        isDone()
                          ? "border-[#56ab29]/50 bg-[#56ab29]/20 text-[#d3edc4] hover:bg-[#56ab29]/30"
                          : isCurrent()
                            ? "border-[#d3ff00]/60 bg-white/10 text-white hover:bg-white/15"
                            : "border-white/10 bg-white/4 text-stone-400 hover:text-stone-200"
                      }`}
                    >
                      <span
                        class={`inline-flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-bold ${
                          isDone()
                            ? "bg-[#56ab29] text-white"
                            : isCurrent()
                              ? "bg-[#d3ff00] text-[#111111]"
                              : "bg-white/15 text-stone-300"
                        }`}
                      >
                        {isDone() ? "✓" : step.num}
                      </span>
                      <span>{t(step.label)}</span>
                    </button>
                  );
                }}
              </For>
            </div>
          </div>
        </div>
      </section>

      {/* Main 2-Column Booking Flow or Confirmed State */}
      <section class="mx-auto max-w-7xl px-2 pt-4 pb-40 sm:px-6 lg:py-10 xl:px-8">
        <Show
          when={!confirmedBooking()}
          fallback={
            <Show when={confirmedBooking()}>
              {(confirmed) => {
                const dateParts = formatDateChipParts(
                  selectedDate(),
                  locale(),
                  todayStr,
                  tomorrowStr,
                );
                return (
                  <div
                    id="booking-confirmed"
                    class="mx-auto max-w-2xl scroll-mt-24 rounded-3xl border border-black/8 bg-white p-8 text-center shadow-lg md:p-10"
                  >
                    <div class="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-[#d3edc4] text-2xl font-bold text-[#36671b]">
                      ✓
                    </div>
                    <h2 class="font-display mt-5 text-2xl font-bold tracking-tight text-[#111111] uppercase md:text-3xl">
                      {t(COPY.booking.confirmedTitle)}
                    </h2>
                    <Show when={auth.user()?.email}>
                      {(email) => (
                        <p class="mt-2 text-sm text-[#555555]">
                          {t(COPY.booking.confirmedSubtitle)} <strong>{email()}</strong>
                        </p>
                      )}
                    </Show>

                    <div class="mt-7 rounded-2xl border border-stone-200 bg-[#fafafa] p-5 text-left text-sm">
                      <div class="font-semibold text-[#111111]">{confirmed().summary}</div>
                      <dl class="mt-4 space-y-2 border-t border-stone-200 pt-3 text-xs">
                        <div class="flex items-center justify-between gap-4">
                          <dt class="text-[#7d7d7d]">{t(COPY.booking.centerLabel)}</dt>
                          <dd class="text-right font-semibold text-[#111111]">
                            {confirmed().centerLabel} · {confirmed().centerAddress}
                          </dd>
                        </div>
                        <div class="flex items-center justify-between gap-4">
                          <dt class="text-[#7d7d7d]">{t(COPY.booking.dateLabel)}</dt>
                          <dd class="text-right font-semibold text-[#111111] capitalize">
                            {dateParts.fullLabel}
                          </dd>
                        </div>
                        <div class="flex items-center justify-between gap-4">
                          <dt class="text-[#7d7d7d]">{t(COPY.booking.timeLabel)}</dt>
                          <dd class="text-right font-semibold text-[#111111] tabular-nums">
                            {confirmed().timeLabel} – {confirmed().endTimeLabel} (
                            {confirmed().durationMinutes} {t(COPY.categories.durationMin)})
                          </dd>
                        </div>
                      </dl>
                    </div>

                    <div class="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
                      <a
                        href={getAccountBasePath(locale())}
                        class="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#56ab29] px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#36671b]"
                      >
                        {t(COPY.booking.viewMyBookings)}
                      </a>
                      <Button
                        variant="outline"
                        onClick={() => {
                          setConfirmedBooking(null);
                          setSelectedSlot(null);
                          setSelectedIds([]);
                          setBookingError(null);
                          refetchAvailability();
                        }}
                      >
                        {t(COPY.booking.bookAnother)}
                      </Button>
                    </div>
                  </div>
                );
              }}
            </Show>
          }
        >
          <div class="grid grid-cols-1 gap-3 sm:gap-8 lg:grid-cols-12 lg:items-start">
            {/* Left 7/8 cols: Clean 3-Step Progressive Flow (2-step wizard on mobile) */}
            <div class="space-y-4 lg:col-span-7 lg:space-y-5 xl:col-span-8">
              {/* Mobile Step 2: Compact Selected Treatments Recap Bar */}
              <Show when={mobileStep() === 2 && selectedOnlineTreatments().length > 0}>
                <div class="flex items-center justify-between gap-3 rounded-2xl border border-[#56ab29]/30 bg-[#f5f9f2] px-4 py-3 lg:hidden">
                  <div class="min-w-0">
                    <div class="truncate text-xs font-bold text-[#111111]">
                      {selectedOnlineTreatments()
                        .map((tr) => getLocalizedTreatmentTitle(tr, locale()))
                        .join(" + ")}
                    </div>
                    <div class="mt-0.5 text-[11px] font-medium text-[#36671b] tabular-nums">
                      {estimatedDurationMinutes()} {t(COPY.categories.durationMin)} ·{" "}
                      {formatEuroPrice(bundlePricing().finalTotal)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => goToMobileStep(1)}
                    class="shrink-0 cursor-pointer rounded-full border border-[#56ab29]/40 bg-white px-3 py-1 text-xs font-semibold text-[#36671b] transition-colors hover:bg-[#56ab29] hover:text-white"
                  >
                    ← {locale() === "en" ? "Edit" : "Cambiar"}
                  </button>
                </div>
              </Show>

              {/* Step 1: Treatment Selection (auto-collapses on desktop after first selection; dedicated step on mobile) */}
              <div
                id="booking-step-1"
                class={`scroll-mt-24 rounded-3xl border border-black/8 bg-white p-4 shadow-xs sm:p-6 md:p-7 ${
                  mobileStep() === 1 ? "block" : "hidden lg:block"
                }`}
              >
                <div class="flex flex-wrap items-center justify-between gap-3">
                  <div class="flex items-center gap-3">
                    <span
                      class={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                        selectedOnlineTreatments().length > 0
                          ? "bg-[#56ab29] text-white"
                          : "bg-[#111111] text-[#d3ff00]"
                      }`}
                    >
                      {selectedOnlineTreatments().length > 0 ? "✓" : "1"}
                    </span>
                    <div>
                      <h2 class="font-display text-xl font-bold text-[#111111] uppercase md:text-2xl">
                        {t(COPY.booking.step1Title)}
                      </h2>
                      <Show
                        when={
                          step1Expanded() ||
                          selectedOnlineTreatments().length === 0 ||
                          mobileStep() === 1
                        }
                      >
                        <p class="text-xs text-[#7d7d7d]">{t(COPY.booking.step1Subtitle)}</p>
                      </Show>
                    </div>
                  </div>

                  <Show when={!step1Expanded() && selectedOnlineTreatments().length > 0}>
                    <button
                      type="button"
                      onClick={() => setStep1Expanded(true)}
                      class="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-stone-300 bg-white px-4 py-1.5 text-xs font-semibold text-[#111111] transition-colors hover:border-[#111111] hover:bg-[#fafafa]"
                    >
                      <span>{t(COPY.booking.editTreatments)}</span>
                    </button>
                  </Show>
                </div>

                {/* Selected Treatments Bar (compact when collapsed, includes Done + Clear when expanded) */}
                <Show when={selectedOnlineTreatments().length > 0}>
                  <div class="mt-4 rounded-2xl border border-[#56ab29]/25 bg-[#f5f9f2] p-3.5">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <span class="text-xs font-semibold text-[#36671b]">
                        {t(COPY.booking.selectedTreatmentsLabel)} (
                        {selectedOnlineTreatments().length}) · {estimatedDurationMinutes()}{" "}
                        {t(COPY.categories.durationMin)}
                      </span>
                      <div class="flex items-center gap-3">
                        <Show when={step1Expanded()}>
                          <button
                            type="button"
                            onClick={collapseAndScrollToStep2}
                            class="cursor-pointer rounded-full bg-[#111111] px-3 py-1 text-xs font-semibold text-white transition-colors hover:bg-[#56ab29]"
                          >
                            {t(COPY.booking.doneEditingTreatments)} →
                          </button>
                        </Show>
                        <button
                          type="button"
                          onClick={() => setSelectedIds([])}
                          class="cursor-pointer text-xs font-medium text-[#7d7d7d] underline-offset-2 hover:text-[#111111] hover:underline"
                        >
                          {t(COPY.booking.clearAll)}
                        </button>
                      </div>
                    </div>

                    <div class="mt-2.5 flex flex-wrap gap-1.5">
                      <For each={selectedOnlineTreatments()}>
                        {(tr) => (
                          <span class="inline-flex items-center gap-1.5 rounded-full border border-[#56ab29]/30 bg-white py-1 pr-1.5 pl-3 text-xs font-medium text-[#111111]">
                            <span>{getLocalizedTreatmentTitle(tr, locale())}</span>
                            <span class="text-[#7d7d7d] tabular-nums">
                              {formatEuroPrice(tr.promoPrice ?? tr.price)}
                            </span>
                            <button
                              type="button"
                              onClick={() => removeTreatment(tr.id)}
                              aria-label={`${t(COPY.booking.removeTreatmentAria)} ${getLocalizedTreatmentTitle(tr, locale())}`}
                              class="inline-flex h-4 w-4 cursor-pointer items-center justify-center rounded-full text-stone-400 transition-colors hover:bg-stone-200 hover:text-[#111111]"
                            >
                              ×
                            </button>
                          </span>
                        )}
                      </For>
                    </div>
                  </div>
                </Show>

                {/* In-studio only warning if user arrived via link for a non-online treatment */}
                <Show when={selectedOfflineTreatments().length > 0}>
                  <div class="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
                    <p class="font-semibold">{t(COPY.booking.inStudioNoticeTitle)}</p>
                    <p class="mt-1 text-amber-800">{t(COPY.booking.inStudioNoticeBody)}</p>
                    <div class="mt-2 flex flex-wrap gap-2">
                      <For each={centers()}>
                        {(center) => (
                          <a
                            href={`tel:${center.phone.replace(/\s+/g, "")}`}
                            class="rounded-lg bg-white px-2.5 py-1 font-semibold text-[#111111] ring-1 ring-amber-300/70"
                          >
                            {getCenterDisplayName(center)}: {center.phone}
                          </a>
                        )}
                      </For>
                    </div>
                  </div>
                </Show>

                <Show
                  when={
                    step1Expanded() || selectedOnlineTreatments().length === 0 || mobileStep() === 1
                  }
                >
                  {/* Elevated Dark Search & Category Filter Dock */}
                  <div class="mt-4 rounded-2xl bg-[#111111] p-3 text-white shadow-sm sm:mt-5 sm:p-4">
                    <div class="relative">
                      <svg
                        class="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#d3ff00]"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="2"
                        aria-hidden="true"
                      >
                        <circle cx="11" cy="11" r="8" />
                        <path d="m21 21-4.3-4.3" />
                      </svg>
                      <input
                        type="search"
                        value={searchQuery()}
                        onInput={(e) => setSearchQuery(e.currentTarget.value)}
                        placeholder={t(COPY.booking.searchPlaceholder)}
                        aria-label={t(COPY.booking.searchPlaceholder)}
                        class="w-full rounded-xl border border-white/15 bg-white/10 py-2.5 pr-16 pl-10 text-sm text-white transition-colors placeholder:text-stone-400 focus:border-[#d3ff00] focus:bg-white/15 focus:outline-none"
                      />
                      <Show when={searchQuery().trim().length > 0}>
                        <div class="absolute top-1/2 right-2 flex -translate-y-1/2 items-center gap-1.5">
                          <span class="rounded-full bg-[#d3ff00]/20 px-2 py-0.5 text-[10px] font-bold text-[#d3ff00] tabular-nums">
                            {filteredTreatments().length}
                          </span>
                          <button
                            type="button"
                            onClick={() => setSearchQuery("")}
                            aria-label={t(COPY.nav.searchClose)}
                            class="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-lg bg-white/10 text-xs font-bold text-stone-200 transition-colors hover:bg-white/25 hover:text-white"
                          >
                            ×
                          </button>
                        </div>
                      </Show>
                    </div>

                    {/* Single-row horizontal category tabs */}
                    <Suspense>
                      <Show when={categoryTabs().length > 0}>
                        <div class="mt-2.5 flex items-center gap-1.5">
                          <Show when={categoryTabs().length > 4}>
                            <button
                              type="button"
                              onClick={() => scrollElementBy(categoryStripRef, -220)}
                              aria-label="Scroll categories left"
                              class="hidden h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-white/8 text-xs text-stone-200 transition-colors hover:bg-white/20 hover:text-white sm:inline-flex"
                            >
                              ‹
                            </button>
                          </Show>
                          <div
                            ref={categoryStripRef}
                            class="flex flex-1 [scrollbar-width:none] items-center gap-1.5 overflow-x-auto py-0.5 [&::-webkit-scrollbar]:hidden"
                          >
                            <button
                              type="button"
                              onClick={() => setActiveCategory("all")}
                              class={`shrink-0 cursor-pointer rounded-full px-3 py-1.5 text-xs font-semibold transition-all ${
                                activeCategory() === "all"
                                  ? "bg-[#d3ff00] text-[#111111] shadow-xs"
                                  : "border border-white/12 bg-white/8 text-stone-200 hover:bg-white/16 hover:text-white"
                              }`}
                            >
                              {t(COPY.booking.allCategories)}{" "}
                              <span class="tabular-nums opacity-75">
                                ({onlineTreatments().length})
                              </span>
                            </button>
                            <For each={categoryTabs()}>
                              {(tab) => (
                                <button
                                  type="button"
                                  onClick={() => setActiveCategory(tab.type)}
                                  class={`shrink-0 cursor-pointer rounded-full px-3 py-1.5 text-xs font-semibold transition-all ${
                                    activeCategory() === tab.type
                                      ? "bg-[#d3ff00] text-[#111111] shadow-xs"
                                      : "border border-white/12 bg-white/8 text-stone-200 hover:bg-white/16 hover:text-white"
                                  }`}
                                >
                                  {tab.displayType}{" "}
                                  <span class="tabular-nums opacity-70">({tab.count})</span>
                                </button>
                              )}
                            </For>
                          </div>
                          <Show when={categoryTabs().length > 4}>
                            <button
                              type="button"
                              onClick={() => scrollElementBy(categoryStripRef, 220)}
                              aria-label="Scroll categories right"
                              class="hidden h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-white/8 text-xs text-stone-200 transition-colors hover:bg-white/20 hover:text-white sm:inline-flex"
                            >
                              ›
                            </button>
                          </Show>
                        </div>
                      </Show>
                    </Suspense>
                  </div>

                  {/* Compact Repeat Quick-Add Strip (authenticated returning customers) */}
                  <Show when={repeatTreatments().length > 0}>
                    <div class="mt-4 flex flex-wrap items-center gap-1.5">
                      <span class="mr-1 text-[11px] font-semibold tracking-wider text-[#7d7d7d] uppercase">
                        {t(COPY.booking.repeatHeading)}:
                      </span>
                      <For each={repeatTreatments()}>
                        {(tr) => {
                          const isSelected = () => selectedIds().includes(tr.id);
                          return (
                            <button
                              type="button"
                              onClick={() => toggleTreatment(tr.id)}
                              class={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                                isSelected()
                                  ? "border-[#56ab29] bg-[#d3edc4] text-[#36671b]"
                                  : "border-stone-200 bg-[#f7f7f4] text-[#111111] hover:border-[#56ab29] hover:bg-white"
                              }`}
                            >
                              <span class="font-bold text-[#36671b]">
                                {isSelected() ? "✓" : "+"}
                              </span>
                              <span>{getLocalizedTreatmentTitle(tr, locale())}</span>
                              <span class="text-[#7d7d7d] tabular-nums">
                                {formatEuroPrice(tr.promoPrice ?? tr.price)}
                              </span>
                            </button>
                          );
                        }}
                      </For>
                    </div>
                  </Show>

                  {/* Tactile Treatment Card Grid */}
                  <Suspense>
                    <div class="mt-4 sm:mt-5">
                      <Show
                        when={visibleTreatments().length > 0}
                        fallback={
                          <div class="rounded-2xl border border-dashed border-stone-300 bg-[#f7f7f4] p-6 text-center text-sm text-[#666666]">
                            {onlineTreatments().length === 0
                              ? t(COPY.categories.loading)
                              : t(COPY.booking.noSearchMatches)}
                          </div>
                        }
                      >
                        <div class="mb-2.5 flex items-center justify-between gap-2">
                          <p class="text-[11px] font-bold tracking-wider text-[#555555] uppercase">
                            {treatmentListHeading()}
                          </p>
                          <Show when={showAllTreatments() && !hasActiveFilter()}>
                            <button
                              type="button"
                              onClick={() => setShowAllTreatments(false)}
                              class="cursor-pointer text-xs font-semibold text-[#36671b] underline-offset-2 hover:underline"
                            >
                              {t(COPY.booking.showPopularOnly)}
                            </button>
                          </Show>
                        </div>

                        <div
                          class={`grid grid-cols-1 gap-2.5 md:grid-cols-2 ${
                            visibleTreatments().length > 10
                              ? "lg:max-h-[520px] lg:overflow-y-auto lg:pr-1"
                              : ""
                          }`}
                        >
                          <For each={visibleTreatments()}>
                            {(tr) => {
                              const selected = () => selectedIds().includes(tr.id);
                              const effectivePrice = () => tr.promoPrice ?? tr.price;
                              const isPromo = () =>
                                tr.promoPrice !== undefined && tr.promoPrice < tr.price;
                              const desc = () => getLocalizedTreatmentDescription(tr, locale());
                              return (
                                <button
                                  type="button"
                                  onClick={() => toggleTreatment(tr.id)}
                                  aria-pressed={selected()}
                                  class={`group flex w-full cursor-pointer flex-col justify-between gap-3 rounded-2xl border p-3.5 text-left transition-all sm:p-4 ${
                                    selected()
                                      ? "border-[#56ab29] bg-[#eef8e6] shadow-xs ring-1 ring-[#56ab29]"
                                      : "border-black/8 bg-[#f7f7f4] hover:border-[#56ab29]/55 hover:bg-white hover:shadow-sm"
                                  }`}
                                >
                                  <div class="min-w-0">
                                    <div class="flex flex-wrap items-center gap-1.5">
                                      <span
                                        class={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                          selected()
                                            ? "bg-[#56ab29]/18 text-[#36671b]"
                                            : "bg-[#e7f3de] text-[#36671b]"
                                        }`}
                                      >
                                        {getLocalizedTreatmentType(tr, locale())}
                                      </span>
                                      <span class="rounded-full bg-black/5 px-2 py-0.5 text-[10px] font-medium text-[#555555] tabular-nums">
                                        {tr.averageDuration} {t(COPY.categories.durationMin)}
                                      </span>
                                      <Show when={isPromo()}>
                                        <span class="rounded-full bg-[#111111] px-2 py-0.5 text-[10px] font-bold tracking-wider text-[#d3ff00] uppercase">
                                          {locale() === "en" ? "Offer" : "Promo"}
                                        </span>
                                      </Show>
                                    </div>

                                    <div class="mt-2 text-sm leading-snug font-bold text-[#111111] sm:text-[15px]">
                                      {getLocalizedTreatmentTitle(tr, locale())}
                                    </div>

                                    <Show when={desc()}>
                                      {(summaryText) => (
                                        <p class="mt-1 line-clamp-1 text-xs text-[#666666]">
                                          {summaryText()}
                                        </p>
                                      )}
                                    </Show>
                                  </div>

                                  <div class="flex items-center justify-between gap-3 border-t border-black/6 pt-2.5">
                                    <div class="flex items-baseline gap-1.5">
                                      <span class="font-display text-lg font-bold text-[#111111] tabular-nums">
                                        {formatEuroPrice(effectivePrice())}
                                      </span>
                                      <Show when={isPromo()}>
                                        <span class="text-xs text-[#7d7d7d] tabular-nums line-through">
                                          {formatEuroPrice(tr.price)}
                                        </span>
                                      </Show>
                                    </div>
                                    <span
                                      class={`inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                                        selected()
                                          ? "bg-[#56ab29] text-white shadow-xs"
                                          : "bg-[#111111] text-white group-hover:bg-[#56ab29]"
                                      }`}
                                    >
                                      {selected()
                                        ? `✓ ${t(COPY.booking.addedTreatment)}`
                                        : `+ ${t(COPY.booking.addTreatment)}`}
                                    </span>
                                  </div>
                                </button>
                              );
                            }}
                          </For>
                        </div>

                        <Show
                          when={
                            !hasActiveFilter() &&
                            !showAllTreatments() &&
                            onlineTreatments().length > visibleTreatments().length
                          }
                        >
                          <div class="mt-3.5">
                            <button
                              type="button"
                              onClick={() => setShowAllTreatments(true)}
                              class="w-full cursor-pointer rounded-2xl border border-black/10 bg-[#f4f4f1] px-5 py-3 text-xs font-bold text-[#111111] transition-colors hover:border-[#111111] hover:bg-[#111111] hover:text-white"
                            >
                              {t(COPY.booking.showAllTreatments)} ({onlineTreatments().length}) →
                            </button>
                          </div>
                        </Show>
                      </Show>
                    </div>
                  </Suspense>
                </Show>
              </div>

              {/* Step 2: Studio & Date */}
              <div
                id="booking-step-2"
                class={`scroll-mt-24 rounded-3xl border border-black/8 bg-white shadow-xs transition-opacity ${
                  mobileStep() === 2 ? "block" : "hidden lg:block"
                } ${
                  selectedOnlineTreatments().length > 0
                    ? "p-4 sm:p-6 md:p-7"
                    : "p-4 opacity-80 sm:p-5 md:px-7"
                }`}
              >
                <div class="flex flex-wrap items-start justify-between gap-3">
                  <div class="flex items-center gap-3">
                    <span
                      class={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                        selectedOnlineTreatments().length > 0
                          ? "bg-[#111111] text-[#d3ff00]"
                          : "bg-stone-200 text-stone-600"
                      }`}
                    >
                      2
                    </span>
                    <div>
                      <h2 class="font-display text-xl font-bold text-[#111111] uppercase md:text-2xl">
                        {t(COPY.booking.step2Title)}
                      </h2>
                      <p class="text-xs text-[#7d7d7d]">
                        {selectedOnlineTreatments().length > 0
                          ? t(COPY.booking.step2Subtitle)
                          : t(COPY.booking.step2WaitingHint)}
                      </p>
                    </div>
                  </div>
                </div>

                <Show when={selectedOnlineTreatments().length > 0}>
                  {/* Sub-section A: Studio Cards */}
                  <div class="mt-5">
                    <p class="text-[11px] font-semibold tracking-wider text-[#7d7d7d] uppercase">
                      {t(COPY.booking.studioSubheading)}
                    </p>
                    <div class="mt-2 grid grid-cols-3 gap-2 sm:gap-3">
                      <For each={centers()}>
                        {(center) => {
                          const avail = () =>
                            availabilityData()?.centers.find((c) => c.centerId === center.id);
                          const slotCount = () => avail()?.slots.length ?? null;
                          const isClosed = () => avail()?.closed ?? false;
                          const hasData = () => Boolean(availabilityData());
                          const isDisabled = () =>
                            !availabilityLoading() &&
                            hasData() &&
                            (isClosed() || slotCount() === 0);
                          const isSelected = () => activeCenter()?.id === center.id;

                          return (
                            <button
                              type="button"
                              disabled={isDisabled()}
                              onClick={() => {
                                setSelectedCenterId(center.id);
                                setSelectedSlot(null);
                                centersStore.selectCenter(center.id);
                              }}
                              aria-pressed={isSelected()}
                              class={`flex cursor-pointer flex-col justify-between rounded-2xl border p-2.5 text-center transition-all disabled:cursor-not-allowed disabled:opacity-50 sm:p-4 sm:text-left ${
                                isSelected()
                                  ? "border-[#56ab29] bg-[#f5f9f2] ring-1 ring-[#56ab29]"
                                  : "border-black/10 bg-white hover:border-black/30"
                              }`}
                            >
                              <div>
                                <div class="flex flex-col items-center justify-between gap-1 sm:flex-row sm:gap-2">
                                  <span class="truncate text-xs font-bold text-[#111111] sm:text-sm">
                                    {getCenterDisplayName(center)}
                                  </span>
                                  <Show when={hasData()}>
                                    <span
                                      class={`rounded-full px-2 py-0.5 text-[10px] font-semibold tabular-nums transition-opacity ${
                                        availabilityLoading() ? "opacity-50" : ""
                                      } ${
                                        isClosed() || slotCount() === 0
                                          ? "bg-stone-200 text-stone-600"
                                          : "bg-[#d3edc4] text-[#36671b]"
                                      }`}
                                    >
                                      {isClosed()
                                        ? t(COPY.booking.centerClosed)
                                        : slotCount() === 0
                                          ? t(COPY.booking.centerFull)
                                          : `${slotCount()} ${slotCount() === 1 ? t(COPY.booking.slotSingle) : t(COPY.booking.slotsCount)}`}
                                    </span>
                                  </Show>
                                </div>
                                <p class="mt-1 hidden text-xs text-[#7d7d7d] sm:block">
                                  {center.address}
                                </p>
                              </div>
                            </button>
                          );
                        }}
                      </For>
                    </div>
                  </div>

                  {/* Sub-section B: Date Selection */}
                  <div class="mt-6 border-t border-stone-100 pt-5">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <p class="text-[11px] font-semibold tracking-wider text-[#7d7d7d] uppercase">
                        {t(COPY.booking.dateSubheading)}
                      </p>

                      <div class="flex items-center gap-2">
                        <label class="inline-flex items-center gap-2 rounded-xl border border-black/10 bg-[#fafafa] px-3 py-1.5 text-xs font-semibold text-[#111111]">
                          <span>{t(COPY.booking.pickDateLabel)}</span>
                          <input
                            type="date"
                            min={todayStr}
                            value={selectedDate()}
                            onChange={(e) => {
                              if (e.currentTarget.value) {
                                setSelectedDate(e.currentTarget.value);
                              }
                            }}
                            class="cursor-pointer bg-transparent text-xs font-semibold text-[#36671b] focus:outline-none"
                          />
                        </label>
                        <div class="hidden items-center gap-1 sm:flex">
                          <button
                            type="button"
                            onClick={() => scrollElementBy(dateStripRef, -260)}
                            aria-label="Scroll dates left"
                            class="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-stone-200 bg-white text-xs text-[#555555] transition-colors hover:border-stone-400 hover:text-[#111111]"
                          >
                            ‹
                          </button>
                          <button
                            type="button"
                            onClick={() => scrollElementBy(dateStripRef, 260)}
                            aria-label="Scroll dates right"
                            class="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-stone-200 bg-white text-xs text-[#555555] transition-colors hover:border-stone-400 hover:text-[#111111]"
                          >
                            ›
                          </button>
                        </div>
                      </div>
                    </div>

                    <div
                      ref={dateStripRef}
                      class="mt-3 flex [scrollbar-width:none] gap-2 overflow-x-auto pb-1 [&::-webkit-scrollbar]:hidden"
                    >
                      <For each={workingDates()}>
                        {(dateStr) => {
                          const parts = () =>
                            formatDateChipParts(dateStr, locale(), todayStr, tomorrowStr);
                          const active = () => selectedDate() === dateStr;
                          return (
                            <button
                              type="button"
                              onClick={() => setSelectedDate(dateStr)}
                              aria-pressed={active()}
                              class={`flex min-w-[78px] shrink-0 cursor-pointer flex-col items-center rounded-2xl border px-3 py-2.5 text-center transition-all ${
                                active()
                                  ? "border-[#111111] bg-[#111111] text-white shadow-sm"
                                  : "border-black/10 bg-[#fafafa] text-[#111111] hover:border-[#56ab29] hover:bg-white"
                              }`}
                            >
                              <span
                                class={`text-[10px] font-semibold uppercase ${
                                  active() ? "text-[#d3ff00]" : "text-[#7d7d7d]"
                                }`}
                              >
                                {parts().badge ? t(parts().badge!) : parts().weekday}
                              </span>
                              <span class="font-display mt-0.5 text-xl font-bold tabular-nums">
                                {parts().dayNumber}
                              </span>
                              <span
                                class={`text-[11px] capitalize ${
                                  active() ? "text-stone-300" : "text-[#7d7d7d]"
                                }`}
                              >
                                {parts().month}
                              </span>
                            </button>
                          );
                        }}
                      </For>
                    </div>
                  </div>
                </Show>
              </div>

              {/* Step 3: Available Time Slots */}
              <div
                id="booking-step-3"
                class={`scroll-mt-24 rounded-3xl border border-black/8 bg-white shadow-xs transition-opacity ${
                  mobileStep() === 2 ? "block" : "hidden lg:block"
                } ${
                  selectedOnlineTreatments().length > 0
                    ? "p-4 sm:p-6 md:p-7"
                    : "p-4 opacity-80 sm:p-5 md:px-7"
                }`}
              >
                <div class="flex flex-wrap items-start justify-between gap-3">
                  <div class="flex items-center gap-3">
                    <span
                      class={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                        selectedSlot()
                          ? "bg-[#56ab29] text-white"
                          : selectedOnlineTreatments().length > 0
                            ? "bg-[#111111] text-[#d3ff00]"
                            : "bg-stone-200 text-stone-600"
                      }`}
                    >
                      {selectedSlot() ? "✓" : "3"}
                    </span>
                    <div>
                      <h2 class="font-display text-xl font-bold text-[#111111] uppercase md:text-2xl">
                        {t(COPY.booking.step3Title)}
                      </h2>
                      <p class="text-xs text-[#7d7d7d]">
                        {selectedOnlineTreatments().length > 0
                          ? t(COPY.booking.step3Subtitle)
                          : t(COPY.booking.step3WaitingHint)}
                      </p>
                    </div>
                  </div>

                  <Show when={availabilityLoading() && selectedOnlineTreatments().length > 0}>
                    <span class="inline-flex items-center gap-2 rounded-full bg-[#eeeeee] px-3 py-1 text-xs font-medium text-[#555555]">
                      <span class="h-2 w-2 animate-pulse rounded-full bg-[#56ab29]" />
                      <span>{t(COPY.booking.loadingSlots)}</span>
                    </span>
                  </Show>

                  <Show when={!availabilityLoading() && selectedSlot()}>
                    {(slot) => (
                      <span class="rounded-full bg-[#d3edc4] px-3 py-1 text-xs font-bold text-[#36671b] tabular-nums">
                        {slot().timeLabel} – {slot().endTimeLabel} ({slot().durationMinutes}{" "}
                        {t(COPY.categories.durationMin)})
                      </span>
                    )}
                  </Show>
                </div>

                <Show when={selectedOnlineTreatments().length > 0}>
                  <div class="mt-5">
                    <Show
                      when={!(availabilityLoading() && !availabilityData())}
                      fallback={
                        <div class="space-y-3 py-2">
                          <p class="text-xs font-medium text-[#7d7d7d]">
                            {t(COPY.booking.loadingSlots)}
                          </p>
                          <div class="grid grid-cols-4 gap-2 sm:grid-cols-6">
                            <For each={[1, 2, 3, 4, 5, 6, 7, 8]}>
                              {() => <div class="h-10 animate-pulse rounded-xl bg-stone-200" />}
                            </For>
                          </div>
                        </div>
                      }
                    >
                      <Show
                        when={!availabilityError()}
                        fallback={
                          <div class="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-center">
                            <p class="text-sm text-rose-800">{t(COPY.categories.error)}</p>
                            <button
                              type="button"
                              onClick={() => refetchAvailability()}
                              class="mt-3 cursor-pointer rounded-xl bg-[#111111] px-4 py-2 text-xs font-semibold text-white hover:bg-[#56ab29]"
                            >
                              {t(COPY.categories.retry)}
                            </button>
                          </div>
                        }
                      >
                        <Show
                          when={availabilityData()?.bookingOnlineEnabled !== false}
                          fallback={
                            <div class="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
                              <p class="font-semibold">{t(COPY.booking.bookingDisabledTitle)}</p>
                              <p class="mt-1 text-xs text-amber-800">
                                {t(COPY.booking.bookingDisabledBody)}
                              </p>
                            </div>
                          }
                        >
                          <div
                            class={`transition-opacity duration-200 ${
                              availabilityLoading()
                                ? "pointer-events-none opacity-45"
                                : "opacity-100"
                            }`}
                          >
                            <Show
                              when={(activeCenterAvailability()?.slots.length ?? 0) > 0}
                              fallback={
                                <div class="rounded-2xl border border-stone-200 bg-[#fafafa] p-6 text-center">
                                  <p class="text-sm font-medium text-[#111111]">
                                    {allCentersClosed()
                                      ? t(COPY.booking.closedAllCenters)
                                      : t(COPY.booking.noSlotsDay)}
                                  </p>
                                  <div class="mt-4 flex flex-wrap justify-center gap-2">
                                    <Show when={otherAvailableCenter()}>
                                      {(other) => (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setSelectedCenterId(other().id);
                                            setSelectedSlot(null);
                                            centersStore.selectCenter(other().id);
                                          }}
                                          class="cursor-pointer rounded-xl bg-[#56ab29] px-4 py-2 text-xs font-semibold text-white hover:bg-[#36671b]"
                                        >
                                          {t(COPY.booking.tryOtherCenter)}:{" "}
                                          {getCenterDisplayName(other())}
                                        </button>
                                      )}
                                    </Show>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const dates = workingDates();
                                        const idx = dates.indexOf(selectedDate());
                                        const next =
                                          idx >= 0 && idx + 1 < dates.length
                                            ? dates[idx + 1]!
                                            : addDaysToDateStr(selectedDate(), 1);
                                        setSelectedDate(next);
                                      }}
                                      class="cursor-pointer rounded-xl border border-black/15 bg-white px-4 py-2 text-xs font-semibold text-[#111111] hover:bg-[#eeeeee]"
                                    >
                                      {t(COPY.booking.tryNextDay)} →
                                    </button>
                                  </div>
                                </div>
                              }
                            >
                              <div class="space-y-5">
                                <For
                                  each={[
                                    {
                                      heading: COPY.booking.morningHeading,
                                      slots: morningSlots,
                                    },
                                    {
                                      heading: COPY.booking.afternoonHeading,
                                      slots: afternoonSlots,
                                    },
                                  ]}
                                >
                                  {(group) => (
                                    <Show when={group.slots().length > 0}>
                                      <div>
                                        <h3 class="text-xs font-semibold tracking-wider text-[#7d7d7d] uppercase">
                                          {t(group.heading)}
                                        </h3>
                                        <div class="mt-2.5 grid grid-cols-3 gap-2 sm:grid-cols-5 md:grid-cols-6">
                                          <For each={group.slots()}>
                                            {(slot) => {
                                              const active = () =>
                                                selectedSlot()?.start === slot.start;
                                              return (
                                                <button
                                                  type="button"
                                                  onClick={() => handleSelectSlot(slot)}
                                                  aria-pressed={active()}
                                                  class={`cursor-pointer rounded-xl border py-2.5 text-center text-sm font-semibold tabular-nums transition-all ${
                                                    active()
                                                      ? "border-[#56ab29] bg-[#56ab29] text-white shadow-sm"
                                                      : "border-black/10 bg-[#fafafa] text-[#111111] hover:border-[#56ab29] hover:bg-[#f5f9f2]"
                                                  }`}
                                                >
                                                  {slot.timeLabel}
                                                </button>
                                              );
                                            }}
                                          </For>
                                        </div>
                                      </div>
                                    </Show>
                                  )}
                                </For>
                              </div>
                            </Show>
                          </div>
                        </Show>
                      </Show>
                    </Show>
                  </div>
                </Show>
              </div>

              {/* Mobile booking error alert */}
              <Show when={bookingError()}>
                {(err) => (
                  <div
                    role="alert"
                    class="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800 lg:hidden"
                  >
                    {err()}
                  </div>
                )}
              </Show>
            </div>

            {/* Right 5/4 cols: Sticky Summary Sidebar (desktop only; mobile uses sticky bottom bar) */}
            <aside
              id="booking-summary"
              class="hidden scroll-mt-24 lg:sticky lg:top-24 lg:col-span-5 lg:block xl:col-span-4"
            >
              <div class="rounded-3xl border border-black/8 bg-white p-6 shadow-md md:p-7">
                <h2 class="font-display text-xl font-bold text-[#111111] uppercase">
                  {t(COPY.booking.summaryTitle)}
                </h2>

                <Show
                  when={selectedOnlineTreatments().length > 0}
                  fallback={
                    <p class="mt-3 text-sm leading-relaxed text-[#7d7d7d]">
                      {t(COPY.booking.summaryEmpty)}
                    </p>
                  }
                >
                  <ul class="mt-4 divide-y divide-stone-100">
                    <For each={selectedOnlineTreatments()}>
                      {(tr) => (
                        <li class="flex items-start justify-between gap-3 py-2.5 text-sm">
                          <div class="min-w-0">
                            <div class="font-semibold text-[#111111]">
                              {getLocalizedTreatmentTitle(tr, locale())}
                            </div>
                            <div class="text-xs text-[#7d7d7d]">
                              {tr.averageDuration} {t(COPY.categories.durationMin)}
                            </div>
                          </div>
                          <div class="flex shrink-0 items-center gap-2">
                            <span class="font-semibold text-[#111111] tabular-nums">
                              {formatEuroPrice(tr.promoPrice ?? tr.price)}
                            </span>
                            <button
                              type="button"
                              onClick={() => removeTreatment(tr.id)}
                              aria-label={`${t(COPY.cart.remove)} ${getLocalizedTreatmentTitle(tr, locale())}`}
                              class="cursor-pointer rounded-lg px-1.5 py-0.5 text-xs text-[#7d7d7d] hover:bg-[#eeeeee] hover:text-[#111111]"
                            >
                              ×
                            </button>
                          </div>
                        </li>
                      )}
                    </For>
                  </ul>
                </Show>

                <dl class="mt-5 space-y-2.5 border-t border-stone-200 pt-4 text-xs">
                  <div class="flex items-center justify-between gap-4">
                    <dt class="text-[#7d7d7d]">{t(COPY.booking.centerLabel)}</dt>
                    <dd class="text-right font-semibold text-[#111111]">
                      {activeCenter()
                        ? getCenterDisplayName(activeCenter()!)
                        : t(COPY.booking.notSelected)}
                    </dd>
                  </div>
                  <div class="flex items-center justify-between gap-4">
                    <dt class="text-[#7d7d7d]">{t(COPY.booking.dateLabel)}</dt>
                    <dd class="text-right font-semibold text-[#111111] capitalize">
                      {
                        formatDateChipParts(selectedDate(), locale(), todayStr, tomorrowStr)
                          .fullLabel
                      }
                    </dd>
                  </div>
                  <div class="flex items-center justify-between gap-4">
                    <dt class="text-[#7d7d7d]">{t(COPY.booking.timeLabel)}</dt>
                    <dd class="text-right font-semibold text-[#111111] tabular-nums">
                      {selectedSlot()
                        ? `${selectedSlot()!.timeLabel} – ${selectedSlot()!.endTimeLabel}`
                        : t(COPY.booking.notSelected)}
                    </dd>
                  </div>
                  <Show when={estimatedDurationMinutes() > 0}>
                    <div class="flex items-center justify-between gap-4">
                      <dt class="text-[#7d7d7d]">{t(COPY.booking.durationLabel)}</dt>
                      <dd class="font-semibold text-[#111111] tabular-nums">
                        {estimatedDurationMinutes()} {t(COPY.categories.durationMin)}
                      </dd>
                    </div>
                  </Show>
                </dl>

                <Show when={selectedOnlineTreatments().length > 0}>
                  <div class="mt-5 border-t border-stone-200 pt-4">
                    <Show when={bundlePricing().discount > 0}>
                      <div class="mb-2 flex items-center justify-between text-xs text-[#36671b]">
                        <span>{t(COPY.cart.packDiscount)}</span>
                        <span class="font-semibold tabular-nums">
                          -{formatEuroPrice(bundlePricing().discount)}
                        </span>
                      </div>
                    </Show>
                    <div class="flex items-baseline justify-between">
                      <span class="text-sm font-semibold text-[#111111]">
                        {t(COPY.booking.estimatedTotal)}
                      </span>
                      <span class="font-display text-2xl font-bold text-[#111111] tabular-nums">
                        {formatEuroPrice(bundlePricing().finalTotal)}
                      </span>
                    </div>
                    <p class="mt-1 text-[11px] text-[#7d7d7d]">{t(COPY.booking.payAtStudioNote)}</p>
                  </div>
                </Show>

                {/* Authenticated customer status */}
                <Suspense>
                  <Show when={auth.authenticated() && auth.user()}>
                    {(user) => (
                      <div class="mt-5 rounded-2xl border border-[#d3edc4] bg-[#f5f9f2] px-4 py-3 text-xs text-[#36671b]">
                        <div class="flex items-center justify-between gap-2">
                          <span class="font-bold">✓ {t(COPY.booking.signedInReadyBadge)}</span>
                        </div>
                        <p class="mt-1">
                          {t(COPY.booking.bookingAsLabel)}{" "}
                          <strong>
                            {user().name} {user().surname ?? ""}
                          </strong>{" "}
                          ({user().email})
                        </p>
                      </div>
                    )}
                  </Show>
                </Suspense>

                <Show when={bookingError()}>
                  {(err) => (
                    <div
                      role="alert"
                      class="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800"
                    >
                      {err()}
                    </div>
                  )}
                </Show>

                <div class="mt-6">
                  <Suspense
                    fallback={
                      <Button
                        variant="brand"
                        disabled={!canProceedToBook() || submittingBooking()}
                        onClick={handlePrimaryAction}
                        class="w-full py-3.5 text-sm font-semibold"
                      >
                        {t(COPY.booking.continueToBook)}
                      </Button>
                    }
                  >
                    <Button
                      variant="brand"
                      disabled={!canProceedToBook() || submittingBooking()}
                      onClick={handlePrimaryAction}
                      class="w-full py-3.5 text-sm font-semibold"
                    >
                      {submittingBooking()
                        ? t(COPY.booking.confirmingBooking)
                        : auth.authenticated()
                          ? t(COPY.booking.confirmBookingCta)
                          : t(COPY.booking.continueToBook)}
                    </Button>
                  </Suspense>
                  <Show when={!canProceedToBook()}>
                    <p class="mt-2.5 text-center text-xs text-[#7d7d7d]">
                      {selectedOnlineTreatments().length === 0
                        ? t(COPY.booking.ctaHintSelectTreatment)
                        : t(COPY.booking.ctaHintSelectSlot)}
                    </p>
                  </Show>
                </div>
              </div>
            </aside>
          </div>
        </Show>
      </section>

      {/* Mobile Sticky Bottom Action Bar (sits flush above MobileBottomBar, hidden while iOS keyboard is open) */}
      <Show when={!confirmedBooking() && selectedOnlineTreatments().length > 0}>
        <div class="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 transform-gpu border-t border-black/10 bg-white/96 px-3 py-2.5 shadow-[0_-8px_24px_rgba(0,0,0,0.08)] backdrop-blur-md lg:hidden [[data-keyboard-open]_&]:hidden">
          <div class="mx-auto flex max-w-lg items-center justify-between gap-3">
            <Show
              when={mobileStep() === 1}
              fallback={
                <>
                  <div class="min-w-0">
                    <div class="truncate text-xs font-bold text-[#111111]">
                      {activeCenter() ? getCenterDisplayName(activeCenter()!) : ""}
                      <Show when={selectedSlot()}>
                        {(slot) => (
                          <span class="text-[#36671b] tabular-nums"> · {slot().timeLabel}</span>
                        )}
                      </Show>
                    </div>
                    <div class="text-[11px] text-[#7d7d7d] tabular-nums">
                      {selectedSlot()
                        ? `${formatEuroPrice(bundlePricing().finalTotal)} · ${estimatedDurationMinutes()} ${t(COPY.categories.durationMin)}`
                        : t(COPY.booking.ctaHintSelectSlot)}
                    </div>
                  </div>
                  <Button
                    variant="brand"
                    disabled={!canProceedToBook() || submittingBooking()}
                    onClick={handlePrimaryAction}
                    class="shrink-0 px-4 py-2.5 text-xs font-semibold whitespace-nowrap"
                  >
                    {submittingBooking()
                      ? t(COPY.booking.confirmingBooking)
                      : auth.authenticated()
                        ? t(COPY.booking.confirmBookingCta)
                        : t(COPY.booking.continueToBook)}
                  </Button>
                </>
              }
            >
              <div class="min-w-0">
                <div class="text-xs font-bold text-[#111111] tabular-nums">
                  {selectedOnlineTreatments().length}{" "}
                  {selectedOnlineTreatments().length === 1
                    ? locale() === "en"
                      ? "service"
                      : "servicio"
                    : locale() === "en"
                      ? "services"
                      : "servicios"}{" "}
                  · {formatEuroPrice(bundlePricing().finalTotal)}
                </div>
                <div class="text-[11px] text-[#7d7d7d] tabular-nums">
                  {estimatedDurationMinutes()} {t(COPY.categories.durationMin)}
                  <Show when={bundlePricing().discount > 0}>
                    <span class="ml-1 font-semibold text-[#36671b]">
                      (-{formatEuroPrice(bundlePricing().discount)})
                    </span>
                  </Show>
                </div>
              </div>
              <Button
                variant="brand"
                onClick={() => goToMobileStep(2)}
                class="shrink-0 px-4 py-2.5 text-xs font-semibold whitespace-nowrap"
              >
                {locale() === "en" ? "Choose time →" : "Elegir horario →"}
              </Button>
            </Show>
          </div>
        </div>
      </Show>

      {/* Branded Auth Modal triggered when an unauthenticated user proceeds to book */}
      <AuthModal
        open={authModalOpen()}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={() => {
          void handleConfirmBooking();
        }}
        redirectTarget={bookingRedirectTarget()}
        summary={modalSummary()}
      />
    </>
  );
}

/** Public interactive booking page up to the authentication modal gate. */
export function DesktopBookingPage(props: DesktopBookingPageProps) {
  const { t } = useLocale();
  return (
    <Suspense
      fallback={
        <section class="mx-auto max-w-7xl px-2 py-16 text-center text-sm text-[#7d7d7d] sm:px-6 xl:px-8">
          {t(COPY.categories.loading)}
        </section>
      }
    >
      <DesktopBookingPageContent {...props} />
    </Suspense>
  );
}
