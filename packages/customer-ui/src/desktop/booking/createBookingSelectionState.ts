import type { CustomerAccountOverview, PublicTreatment } from "@in-and-out/domain";
import { createEffect, createMemo, createSignal, type Accessor } from "solid-js";
import { isServer } from "solid-js/web";
import { COPY, type Locale, type LocalizedText } from "../i18n";
import { getTreatmentTypeTabs, type TreatmentTypeTab } from "../treatmentHelpers";
import {
  DEFAULT_PREVIEW_TREATMENTS_COUNT,
  extractRepeatTreatments,
  filterOnlineTreatments,
  isMobileViewport,
  scrollToSectionAfterPaint,
  scrollWindowToTop,
} from "./bookingSchedule";

export interface BookingSelectionOptions {
  initialTreatmentIds: string[];
  allTreatments: Accessor<PublicTreatment[]>;
  mostRequested: Accessor<PublicTreatment[]>;
  locale: Accessor<Locale>;
  t: (copy: LocalizedText) => string;
  isAuthenticated: Accessor<boolean>;
  fetchAccountOverview: () => Promise<CustomerAccountOverview> | null;
}

export interface BookingSelectionState {
  selectedIds: Accessor<string[]>;
  step1Expanded: Accessor<boolean>;
  setStep1Expanded: (expanded: boolean) => void;
  mobileStep: Accessor<1 | 2>;
  searchQuery: Accessor<string>;
  setSearchQuery: (query: string) => void;
  activeCategory: Accessor<string>;
  setActiveCategory: (category: string) => void;
  showAllTreatments: Accessor<boolean>;
  setShowAllTreatments: (showAll: boolean) => void;
  onlineTreatments: Accessor<PublicTreatment[]>;
  repeatTreatments: Accessor<PublicTreatment[]>;
  selectedOnlineTreatments: Accessor<PublicTreatment[]>;
  selectedOfflineTreatments: Accessor<PublicTreatment[]>;
  selectedOnlineIds: Accessor<string[]>;
  categoryTabs: Accessor<TreatmentTypeTab[]>;
  filteredTreatments: Accessor<PublicTreatment[]>;
  hasActiveFilter: Accessor<boolean>;
  visibleTreatments: Accessor<PublicTreatment[]>;
  treatmentListHeading: Accessor<string>;
  goToMobileStep: (step: 1 | 2) => void;
  collapseAndScrollToStep2: () => void;
  toggleTreatment: (id: string) => void;
  removeTreatment: (id: string) => void;
  clearSelectedTreatments: () => void;
}

function resolveTreatmentHeading(params: {
  searchQuery: string;
  activeCategory: string;
  showAllTreatments: boolean;
  filteredCount: number;
  onlineCount: number;
  hasMostRequested: boolean;
  categoryTabs: readonly TreatmentTypeTab[];
  t: (copy: LocalizedText) => string;
}): string {
  if (params.searchQuery.trim().length > 0) {
    return `${params.t(COPY.booking.searchResultsHeading)} (${params.filteredCount})`;
  }
  if (params.activeCategory !== "all") {
    const catLabel =
      params.categoryTabs.find((tab) => tab.type === params.activeCategory)?.displayType ?? "";
    return `${catLabel} (${params.filteredCount})`;
  }
  if (params.showAllTreatments) {
    return `${params.t(COPY.booking.catalogHeading)} (${params.onlineCount})`;
  }
  return params.hasMostRequested
    ? params.t(COPY.booking.popularHeading)
    : params.t(COPY.booking.catalogHeading);
}

function createAccountOverviewSignal(
  isAuthenticated: Accessor<boolean>,
  fetchAccountOverview: () => Promise<CustomerAccountOverview> | null,
): Accessor<CustomerAccountOverview | null> {
  const [accountOverview, setAccountOverview] = createSignal<CustomerAccountOverview | null>(null);

  createEffect(() => {
    if (isServer || !isAuthenticated()) {
      setAccountOverview(null);
      return;
    }
    const request = fetchAccountOverview();
    if (!request) return;
    let cancelled = false;
    void request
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

  return accountOverview;
}

function createSelectedTreatmentViews(
  allTreatments: Accessor<PublicTreatment[]>,
  selectedIds: Accessor<string[]>,
) {
  const onlineTreatments = createMemo(() => allTreatments().filter((tr) => tr.canBookOnline));
  const treatmentById = createMemo(
    () => new Map<string, PublicTreatment>(allTreatments().map((tr) => [tr.id, tr])),
  );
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

  return {
    onlineTreatments,
    selectedOnlineTreatments,
    selectedOfflineTreatments,
    selectedOnlineIds,
  };
}

function createCatalogFilterViews(params: {
  onlineTreatments: Accessor<PublicTreatment[]>;
  mostRequested: Accessor<PublicTreatment[]>;
  searchQuery: Accessor<string>;
  activeCategory: Accessor<string>;
  showAllTreatments: Accessor<boolean>;
  locale: Accessor<Locale>;
  t: (copy: LocalizedText) => string;
}) {
  const mostRequestedOnline = createMemo(() =>
    params
      .mostRequested()
      .filter((tr) => tr.canBookOnline)
      .slice(0, 4),
  );
  const categoryTabs = createMemo(() =>
    getTreatmentTypeTabs(params.onlineTreatments(), params.locale()),
  );
  const filteredTreatments = createMemo(() =>
    filterOnlineTreatments({
      treatments: params.onlineTreatments(),
      searchQuery: params.searchQuery(),
      activeCategory: params.activeCategory(),
      locale: params.locale(),
    }),
  );
  const hasActiveFilter = () =>
    params.searchQuery().trim().length > 0 || params.activeCategory() !== "all";
  const visibleTreatments = createMemo(() => {
    if (hasActiveFilter() || params.showAllTreatments()) return filteredTreatments();
    const popular = mostRequestedOnline();
    return popular.length > 0
      ? popular
      : params.onlineTreatments().slice(0, DEFAULT_PREVIEW_TREATMENTS_COUNT);
  });
  const treatmentListHeading = () =>
    resolveTreatmentHeading({
      searchQuery: params.searchQuery(),
      activeCategory: params.activeCategory(),
      showAllTreatments: params.showAllTreatments(),
      filteredCount: filteredTreatments().length,
      onlineCount: params.onlineTreatments().length,
      hasMostRequested: mostRequestedOnline().length > 0,
      categoryTabs: categoryTabs(),
      t: params.t,
    });

  return {
    categoryTabs,
    filteredTreatments,
    hasActiveFilter,
    visibleTreatments,
    treatmentListHeading,
  };
}

function createSelectionNavigation(params: {
  selectedIds: Accessor<string[]>;
  setSelectedIds: (updater: string[] | ((prev: string[]) => string[])) => void;
  selectedOnlineTreatments: Accessor<PublicTreatment[]>;
  setStep1Expanded: (expanded: boolean) => void;
  setMobileStep: (step: 1 | 2) => void;
}) {
  createEffect(() => {
    if (params.selectedOnlineTreatments().length === 0) {
      params.setStep1Expanded(true);
      params.setMobileStep(1);
    }
  });

  const goToMobileStep = (step: 1 | 2) => {
    if (step === 2 && params.selectedOnlineTreatments().length === 0) return;
    params.setMobileStep(step);
    if (step === 1) params.setStep1Expanded(true);
    scrollWindowToTop();
  };

  const collapseAndScrollToStep2 = () => {
    if (isMobileViewport()) {
      goToMobileStep(2);
      return;
    }
    params.setStep1Expanded(false);
    params.setMobileStep(2);
    scrollToSectionAfterPaint("booking-step-2");
  };

  const toggleTreatment = (id: string) => {
    const prevOnlineCount = params.selectedOnlineTreatments().length;
    const wasSelected = params.selectedIds().includes(id);
    params.setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
    if (!wasSelected && prevOnlineCount === 0 && !isMobileViewport()) {
      collapseAndScrollToStep2();
    }
  };

  return {
    goToMobileStep,
    collapseAndScrollToStep2,
    toggleTreatment,
    removeTreatment: (id: string) =>
      params.setSelectedIds((prev) => prev.filter((item) => item !== id)),
    clearSelectedTreatments: () => params.setSelectedIds([]),
  };
}

export function createBookingSelectionState(
  options: BookingSelectionOptions,
): BookingSelectionState {
  const [selectedIds, setSelectedIds] = createSignal<string[]>(options.initialTreatmentIds);
  const [step1Expanded, setStep1Expanded] = createSignal(options.initialTreatmentIds.length === 0);
  const [mobileStep, setMobileStep] = createSignal<1 | 2>(
    options.initialTreatmentIds.length > 0 ? 2 : 1,
  );
  const [searchQuery, setSearchQuery] = createSignal("");
  const [activeCategory, setActiveCategory] = createSignal<string>("all");
  const [showAllTreatments, setShowAllTreatments] = createSignal(false);

  const accountOverview = createAccountOverviewSignal(
    options.isAuthenticated,
    options.fetchAccountOverview,
  );
  const selectedViews = createSelectedTreatmentViews(options.allTreatments, selectedIds);
  const filterViews = createCatalogFilterViews({
    onlineTreatments: selectedViews.onlineTreatments,
    mostRequested: options.mostRequested,
    searchQuery,
    activeCategory,
    showAllTreatments,
    locale: options.locale,
    t: options.t,
  });
  const repeatTreatments = createMemo(() =>
    extractRepeatTreatments(accountOverview(), selectedViews.onlineTreatments()),
  );
  const navigation = createSelectionNavigation({
    selectedIds,
    setSelectedIds,
    selectedOnlineTreatments: selectedViews.selectedOnlineTreatments,
    setStep1Expanded,
    setMobileStep,
  });

  return {
    ...selectedViews,
    ...filterViews,
    ...navigation,
    selectedIds,
    step1Expanded,
    setStep1Expanded,
    mobileStep,
    searchQuery,
    setSearchQuery,
    activeCategory,
    setActiveCategory,
    showAllTreatments,
    setShowAllTreatments,
    repeatTreatments,
  };
}
