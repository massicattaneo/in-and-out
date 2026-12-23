import type { PublicBonus, PublicTreatment } from "@in-and-out/domain";
import { calculateBonusBundlePricing } from "@in-and-out/domain/pricing";
import { createEffect, createMemo, createSignal, type Accessor } from "solid-js";
import { useCustomerPlatform } from "../../CustomerHomePage";
import { useBonuses } from "../bonusesStore";
import { useCart, type GiftDraft } from "../cartStore";
import { COPY, useLocale, type Locale, type LocalizedText } from "../i18n";
import { buildGiftPdfPreviewUrl, getTreatmentTypeTabs } from "../treatmentHelpers";
import { useTreatments } from "../treatmentsStore";
import {
  buildGiftCartItem,
  countSelectedTreatmentIds,
  filterGiftCatalog,
  formatGiftSummaryForLocale,
  groupSelectedGiftTreatments,
  scrollToGiftStep,
  type GroupedGiftTreatment,
} from "./giftDraftModel";

export interface GiftBuilderSourceProps {
  treatments?: PublicTreatment[];
}

function createGiftPricingState(params: {
  treatments: Accessor<PublicTreatment[]>;
  bonuses: Accessor<PublicBonus[]>;
  giftDraft: Accessor<GiftDraft>;
  locale: Accessor<Locale>;
}) {
  const treatmentById = createMemo(() => {
    const map = new Map<string, PublicTreatment>();
    for (const item of params.treatments()) {
      map.set(item.id, item);
    }
    return map;
  });

  const selectedCountById = createMemo(() =>
    countSelectedTreatmentIds(params.giftDraft().treatmentIds),
  );

  const groupedSelected = createMemo<GroupedGiftTreatment[]>(() =>
    groupSelectedGiftTreatments(params.giftDraft().treatmentIds, treatmentById()),
  );

  const bundlePricing = createMemo(() =>
    calculateBonusBundlePricing(
      groupedSelected().map((item) => ({
        id: item.id,
        unitPrice: item.unitPrice,
        quantity: item.quantity,
      })),
      params.bonuses(),
    ),
  );

  const treatmentsOriginalTotal = () => bundlePricing().originalTotal;
  const treatmentsDiscount = () => bundlePricing().discount;
  const appliedBonuses = () => bundlePricing().appliedBonuses;
  const treatmentsTotal = () => bundlePricing().finalTotal;

  const giftOriginalTotal = createMemo(
    () => Math.round((treatmentsOriginalTotal() + params.giftDraft().credit) * 100) / 100,
  );
  const giftTotal = createMemo(
    () => Math.round((treatmentsTotal() + params.giftDraft().credit) * 100) / 100,
  );
  const summaryText = createMemo(() =>
    formatGiftSummaryForLocale({
      groupedTreatments: groupedSelected(),
      credit: params.giftDraft().credit,
      locale: params.locale(),
    }),
  );

  return {
    selectedCountById,
    groupedSelected,
    treatmentsOriginalTotal,
    treatmentsDiscount,
    appliedBonuses,
    treatmentsTotal,
    giftOriginalTotal,
    giftTotal,
    summaryText,
  };
}

function createGiftCatalogFilterState(params: {
  treatments: Accessor<PublicTreatment[]>;
  locale: Accessor<Locale>;
}) {
  const [searchQuery, setSearchQuery] = createSignal("");
  const [selectedCategory, setSelectedCategory] = createSignal<string>("all");
  const [showAllCatalog, setShowAllCatalog] = createSignal(false);

  const categoryTabs = createMemo(() => getTreatmentTypeTabs(params.treatments(), params.locale()));
  const filteredCatalog = createMemo(() =>
    filterGiftCatalog({
      treatments: params.treatments(),
      searchQuery: searchQuery(),
      selectedCategory: selectedCategory(),
      locale: params.locale(),
    }),
  );
  const hasCatalogFilter = () => searchQuery().trim().length > 0 || selectedCategory() !== "all";
  const visibleCatalog = () =>
    hasCatalogFilter() || showAllCatalog() ? filteredCatalog() : filteredCatalog().slice(0, 6);

  return {
    searchQuery,
    setSearchQuery,
    selectedCategory,
    setSelectedCategory,
    showAllCatalog,
    setShowAllCatalog,
    categoryTabs,
    filteredCatalog,
    hasCatalogFilter,
    visibleCatalog,
  };
}

function createGiftPreviewState(params: {
  giftDraft: Accessor<GiftDraft>;
  groupedSelected: Accessor<GroupedGiftTreatment[]>;
  locale: Accessor<Locale>;
  t: (text: LocalizedText) => string;
  apiBaseUrl: Accessor<string | undefined>;
}) {
  const [previewMode, setPreviewMode] = createSignal<"card" | "pdf">("card");
  const [previewPage, setPreviewPage] = createSignal(1);

  const totalPreviewPages = createMemo(() => {
    const hasCredit = params.giftDraft().credit > 0 ? 1 : 0;
    return 1 + hasCredit + params.groupedSelected().length;
  });

  createEffect(() => {
    const max = totalPreviewPages();
    if (previewPage() > max) {
      setPreviewPage(1);
    }
  });

  const buildPdfUrl = (download: boolean) =>
    buildGiftPdfPreviewUrl(params.apiBaseUrl(), {
      giftId: "preview",
      name: params.giftDraft().name.trim() || params.t(COPY.giftPage.defaultRecipient),
      treatmentIds: params.giftDraft().treatmentIds,
      credit: params.giftDraft().credit,
      locale: params.locale(),
      message: params.giftDraft().message.trim() || undefined,
      download,
    });

  const pdfPreviewUrl = createMemo(() => buildPdfUrl(false));
  const pdfDownloadUrl = createMemo(() => buildPdfUrl(true));

  return {
    previewMode,
    setPreviewMode,
    previewPage,
    setPreviewPage,
    totalPreviewPages,
    pdfPreviewUrl,
    pdfDownloadUrl,
  };
}

function createGiftDraftFieldMutations() {
  const { giftDraft, setGiftDraft } = useCart();

  // Keep step progression valid if draft items are cleared
  createEffect(() => {
    const draft = giftDraft();
    if (draft.activeStep >= 1 && draft.treatmentIds.length === 0 && draft.credit === 0) {
      setGiftDraft((prev) => ({ ...prev, activeStep: 0 }));
    } else if (draft.activeStep >= 2 && !draft.name.trim()) {
      setGiftDraft((prev) => ({ ...prev, activeStep: 1 }));
    }
  });

  const addTreatmentId = (id: string) => {
    setGiftDraft((prev) => ({ ...prev, treatmentIds: [...prev.treatmentIds, id] }));
  };

  const decrementTreatmentId = (id: string) => {
    setGiftDraft((prev) => {
      const idx = prev.treatmentIds.indexOf(id);
      if (idx === -1) return prev;
      const next = [...prev.treatmentIds];
      next.splice(idx, 1);
      return { ...prev, treatmentIds: next };
    });
  };

  const removeTreatmentAll = (id: string) => {
    setGiftDraft((prev) => ({
      ...prev,
      treatmentIds: prev.treatmentIds.filter((entry) => entry !== id),
    }));
  };

  const setCreditAmount = (credit: number) => {
    setGiftDraft((prev) => ({ ...prev, credit }));
  };

  const setRecipientName = (name: string) => {
    setGiftDraft((prev) => ({ ...prev, name }));
  };

  const setDedicationMessage = (message: string) => {
    setGiftDraft((prev) => ({ ...prev, message }));
  };

  return {
    addTreatmentId,
    decrementTreatmentId,
    removeTreatmentAll,
    setCreditAmount,
    setRecipientName,
    setDedicationMessage,
  };
}

function createGiftStepAndCartActions(params: {
  stepCardRefs: Array<HTMLDivElement | undefined>;
  stepHeaderRefs: Array<HTMLDivElement | undefined>;
  pricing: ReturnType<typeof createGiftPricingState>;
  preview: ReturnType<typeof createGiftPreviewState>;
}) {
  const { giftDraft, setGiftDraft, resetGiftDraft, addItem } = useCart();

  const setStep = (step: number) => {
    setGiftDraft((prev) => ({ ...prev, activeStep: step }));
    scrollToGiftStep({
      step,
      stepCardRefs: params.stepCardRefs,
      stepHeaderRefs: params.stepHeaderRefs,
    });
  };

  const handleAddGiftToCart = () => {
    const draft = giftDraft();
    if (!draft.name.trim() || params.pricing.giftTotal() <= 0) return;

    addItem(
      buildGiftCartItem({
        draft,
        groupedTreatments: params.pricing.groupedSelected(),
        giftTotal: params.pricing.giftTotal(),
        giftOriginalTotal: params.pricing.giftOriginalTotal(),
        treatmentsDiscount: params.pricing.treatmentsDiscount(),
        appliedBonuses: params.pricing.appliedBonuses(),
      }),
    );
    resetGiftDraft();
    params.preview.setPreviewMode("card");
    params.preview.setPreviewPage(1);
  };

  return { setStep, handleAddGiftToCart };
}

export function createGiftBuilderState(props: GiftBuilderSourceProps) {
  const { locale, t } = useLocale();
  const platform = useCustomerPlatform();
  const treatmentsStore = useTreatments();
  const { bonuses } = useBonuses();
  const { giftDraft } = useCart();

  const stepCardRefs: Array<HTMLDivElement | undefined> = [];
  const stepHeaderRefs: Array<HTMLDivElement | undefined> = [];

  const treatments = () => props.treatments ?? treatmentsStore.treatments();
  const isLoading = () => (props.treatments ? false : treatmentsStore.loading());

  const pricing = createGiftPricingState({ treatments, bonuses, giftDraft, locale });
  const catalog = createGiftCatalogFilterState({ treatments, locale });
  const preview = createGiftPreviewState({
    giftDraft,
    groupedSelected: pricing.groupedSelected,
    locale,
    t,
    apiBaseUrl: () => platform().apiBaseUrl,
  });
  const fieldMutations = createGiftDraftFieldMutations();
  const stepAndCartActions = createGiftStepAndCartActions({
    stepCardRefs,
    stepHeaderRefs,
    pricing,
    preview,
  });

  const registerStepCardRef = (index: number, el: HTMLDivElement) => {
    stepCardRefs[index] = el;
  };
  const registerStepHeaderRef = (index: number, el: HTMLDivElement) => {
    stepHeaderRefs[index] = el;
  };

  return {
    treatments,
    isLoading,
    giftDraft,
    registerStepCardRef,
    registerStepHeaderRef,
    ...pricing,
    ...catalog,
    ...preview,
    ...fieldMutations,
    ...stepAndCartActions,
  };
}

export type GiftBuilderState = ReturnType<typeof createGiftBuilderState>;
