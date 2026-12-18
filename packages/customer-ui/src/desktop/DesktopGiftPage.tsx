import type { PublicTreatment } from "@in-and-out/domain";
import { calculateBonusBundlePricing } from "@in-and-out/domain/pricing";
import { Button, InOutLogo } from "@in-and-out/ui";
import { createEffect, createMemo, createSignal, For, Show, Suspense } from "solid-js";
import { isServer } from "solid-js/web";
import { useCustomerPlatform } from "../CustomerHomePage";
import { useBonuses } from "./bonusesStore";
import { useCart } from "./cartStore";
import { COPY, useLocale } from "./i18n";
import { SeoHead } from "./seo";
import {
  buildGiftPdfPreviewUrl,
  formatEuroPrice,
  formatTreatmentDescription,
  getGiftBasePath,
  getLocaleBasePath,
  getLocalizedBonusTitle,
  getLocalizedTreatmentDescription,
  getLocalizedTreatmentTitle,
  getLocalizedTreatmentType,
  getTreatmentTypeTabs,
} from "./treatmentHelpers";
import { useTreatments } from "./treatmentsStore";

export interface DesktopGiftPageProps {
  treatments?: PublicTreatment[];
}

interface GroupedGiftTreatment {
  id: string;
  quantity: number;
  treatment: PublicTreatment;
  unitPrice: number;
  lineTotal: number;
}

const CREDIT_OPTIONS = [0, 50, 60, 70, 80, 90, 100, 110, 120, 130, 140, 150] as const;

function DecorativeQrMatrix() {
  const cells = [
    1, 1, 1, 0, 1, 0, 1, 1, 1, 1, 0, 1, 0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 0, 1, 1, 1, 0, 0, 0, 0, 1,
    0, 0, 0, 0, 1, 0, 1, 1, 0, 1, 1, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0, 1, 1, 1, 0, 1, 0, 1, 1, 1, 1,
    0, 1, 0, 1, 1, 0, 0, 1, 1, 1, 1, 0, 0, 1, 1, 0, 1,
  ];
  return (
    <div
      class="grid grid-cols-9 gap-[2px] rounded-xl bg-white p-2.5 shadow-inner"
      aria-hidden="true"
    >
      <For each={cells}>
        {(filled) => (
          <span class={`h-2 w-2 rounded-[1px] ${filled ? "bg-[#111111]" : "bg-transparent"}`} />
        )}
      </For>
    </div>
  );
}

function DesktopGiftPageContent(props: DesktopGiftPageProps) {
  const { locale, t } = useLocale();
  const platform = useCustomerPlatform();
  const treatmentsStore = useTreatments();
  const { bonuses } = useBonuses();
  const { giftDraft, setGiftDraft, resetGiftDraft, addItem } = useCart();

  const [searchQuery, setSearchQuery] = createSignal("");
  const [selectedCategory, setSelectedCategory] = createSignal<string>("all");
  const [showAllCatalog, setShowAllCatalog] = createSignal(false);
  const [previewMode, setPreviewMode] = createSignal<"card" | "pdf">("card");
  const [previewPage, setPreviewPage] = createSignal(1);

  const stepCardRefs: Array<HTMLDivElement | undefined> = [];
  const stepHeaderRefs: Array<HTMLDivElement | undefined> = [];

  const treatments = () => props.treatments ?? treatmentsStore.treatments();
  const isLoading = () => (props.treatments ? false : treatmentsStore.loading());

  const treatmentById = createMemo(() => {
    const map = new Map<string, PublicTreatment>();
    for (const item of treatments()) {
      map.set(item.id, item);
    }
    return map;
  });

  const groupedSelected = createMemo<GroupedGiftTreatment[]>(() => {
    const counts = new Map<string, number>();
    for (const id of giftDraft().treatmentIds) {
      if (!treatmentById().has(id)) continue;
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    const result: GroupedGiftTreatment[] = [];
    for (const [id, quantity] of counts.entries()) {
      const tr = treatmentById().get(id);
      if (!tr) continue;
      const unitPrice = tr.promoPrice ?? tr.price;
      result.push({
        id,
        quantity,
        treatment: tr,
        unitPrice,
        lineTotal: Math.round(unitPrice * quantity * 100) / 100,
      });
    }
    return result;
  });

  const bundlePricing = createMemo(() =>
    calculateBonusBundlePricing(
      groupedSelected().map((item) => ({
        id: item.id,
        unitPrice: item.unitPrice,
        quantity: item.quantity,
      })),
      bonuses(),
    ),
  );

  const treatmentsOriginalTotal = () => bundlePricing().originalTotal;
  const treatmentsDiscount = () => bundlePricing().discount;
  const appliedBonuses = () => bundlePricing().appliedBonuses;
  const treatmentsTotal = () => bundlePricing().finalTotal;

  const giftOriginalTotal = createMemo(
    () => Math.round((treatmentsOriginalTotal() + giftDraft().credit) * 100) / 100,
  );

  const giftTotal = createMemo(
    () => Math.round((treatmentsTotal() + giftDraft().credit) * 100) / 100,
  );

  // Keep step progression valid if draft items are cleared
  createEffect(() => {
    const draft = giftDraft();
    if (draft.activeStep >= 1 && draft.treatmentIds.length === 0 && draft.credit === 0) {
      setGiftDraft((prev) => ({ ...prev, activeStep: 0 }));
    } else if (draft.activeStep >= 2 && !draft.name.trim()) {
      setGiftDraft((prev) => ({ ...prev, activeStep: 1 }));
    }
  });

  const totalPreviewPages = createMemo(() => {
    const hasCredit = giftDraft().credit > 0 ? 1 : 0;
    return 1 + hasCredit + groupedSelected().length;
  });

  createEffect(() => {
    const max = totalPreviewPages();
    if (previewPage() > max) {
      setPreviewPage(1);
    }
  });

  const categoryTabs = createMemo(() => getTreatmentTypeTabs(treatments(), locale()));

  const filteredCatalog = createMemo(() => {
    const query = searchQuery().trim().toLowerCase();
    const cat = selectedCategory();
    const activeLocale = locale();

    return treatments().filter((tr) => {
      if (cat !== "all" && tr.type !== cat) return false;
      if (!query) return true;
      const title = getLocalizedTreatmentTitle(tr, activeLocale).toLowerCase();
      const type = getLocalizedTreatmentType(tr, activeLocale).toLowerCase();
      const desc = getLocalizedTreatmentDescription(tr, activeLocale).toLowerCase();
      return (
        title.includes(query) ||
        type.includes(query) ||
        desc.includes(query) ||
        tr.title.toLowerCase().includes(query)
      );
    });
  });

  const addTreatmentId = (id: string) => {
    setGiftDraft((prev) => ({
      ...prev,
      treatmentIds: [...prev.treatmentIds, id],
    }));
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

  const setStep = (step: number) => {
    setGiftDraft((prev) => ({ ...prev, activeStep: step }));
    if (isServer || typeof window === "undefined") return;

    const prefersReducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (window.innerWidth < 1024) {
      window.scrollTo({ top: 0, behavior: prefersReducedMotion ? "auto" : "smooth" });
      return;
    }

    const firstStepEl = stepCardRefs[0];
    if (!firstStepEl) return;

    const firstStepTop = firstStepEl.getBoundingClientRect().top + window.scrollY;
    const stepGap = 20;
    let offsetAbove = 0;

    for (let i = 0; i < step; i += 1) {
      const card = stepCardRefs[i];
      const header = stepHeaderRefs[i];
      if (card && header) {
        const styles = window.getComputedStyle(card);
        const verticalChrome =
          Number.parseFloat(styles.paddingTop || "0") +
          Number.parseFloat(styles.paddingBottom || "0") +
          Number.parseFloat(styles.borderTopWidth || "0") +
          Number.parseFloat(styles.borderBottomWidth || "0");
        offsetAbove += header.offsetHeight + verticalChrome + stepGap;
      }
    }

    const stickyHeaderClearance = 92;
    const destinationTop = Math.max(0, firstStepTop + offsetAbove - stickyHeaderClearance);

    window.scrollTo({
      top: destinationTop,
      behavior: prefersReducedMotion ? "auto" : "smooth",
    });
  };

  const summaryText = createMemo(() => {
    const parts: string[] = [];
    const totalSessions = groupedSelected().reduce((sum, item) => sum + item.quantity, 0);
    if (totalSessions > 0) {
      parts.push(
        `${totalSessions} ${
          totalSessions === 1 ? t(COPY.giftPage.sessionSingle) : t(COPY.giftPage.sessionPlural)
        }`,
      );
    }
    if (giftDraft().credit > 0) {
      parts.push(`${t(COPY.giftPage.cartCreditLabel)} ${formatEuroPrice(giftDraft().credit)}`);
    }
    return parts.join(" · ");
  });

  const pdfPreviewUrl = createMemo(() =>
    buildGiftPdfPreviewUrl(platform().apiBaseUrl, {
      giftId: "preview",
      name: giftDraft().name.trim() || t(COPY.giftPage.defaultRecipient),
      treatmentIds: giftDraft().treatmentIds,
      credit: giftDraft().credit,
      locale: locale(),
      message: giftDraft().message.trim() || undefined,
    }),
  );

  const pdfDownloadUrl = createMemo(() =>
    buildGiftPdfPreviewUrl(platform().apiBaseUrl, {
      giftId: "preview",
      name: giftDraft().name.trim() || t(COPY.giftPage.defaultRecipient),
      treatmentIds: giftDraft().treatmentIds,
      credit: giftDraft().credit,
      locale: locale(),
      message: giftDraft().message.trim() || undefined,
      download: true,
    }),
  );

  const handleAddGiftToCart = () => {
    const draft = giftDraft();
    const recipient = draft.name.trim();
    if (!recipient || giftTotal() <= 0) return;

    const uniqueId = `gift-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const summaryEs = (() => {
      const parts: string[] = [];
      const sessions = groupedSelected().reduce((sum, item) => sum + item.quantity, 0);
      if (sessions > 0) {
        parts.push(
          `${sessions} ${sessions === 1 ? COPY.giftPage.sessionSingle.es : COPY.giftPage.sessionPlural.es}`,
        );
      }
      if (draft.credit > 0) {
        parts.push(`${COPY.giftPage.cartCreditLabel.es} ${formatEuroPrice(draft.credit)}`);
      }
      return parts.join(" · ");
    })();

    const summaryEn = (() => {
      const parts: string[] = [];
      const sessions = groupedSelected().reduce((sum, item) => sum + item.quantity, 0);
      if (sessions > 0) {
        parts.push(
          `${sessions} ${sessions === 1 ? COPY.giftPage.sessionSingle.en : COPY.giftPage.sessionPlural.en}`,
        );
      }
      if (draft.credit > 0) {
        parts.push(`${COPY.giftPage.cartCreditLabel.en} ${formatEuroPrice(draft.credit)}`);
      }
      return parts.join(" · ");
    })();

    addItem({
      id: uniqueId,
      kind: "gift",
      title: {
        es: `${COPY.giftPage.cartGiftPrefix.es} ${recipient}`,
        en: `${COPY.giftPage.cartGiftPrefix.en} ${recipient}`,
      },
      subtitle: {
        es: summaryEs || COPY.gift.previewLabel.es,
        en: summaryEn || COPY.gift.previewLabel.en,
      },
      price: giftTotal(),
      originalPrice: treatmentsDiscount() > 0 ? giftOriginalTotal() : undefined,
      appliedBonuses: appliedBonuses().length > 0 ? appliedBonuses() : undefined,
      image: "/assets/images/promo-editorial.jpg",
      giftConfig: {
        name: recipient,
        treatmentIds: [...draft.treatmentIds],
        credit: draft.credit,
        message: draft.message.trim() || undefined,
      },
    });

    resetGiftDraft();
    setPreviewMode("card");
    setPreviewPage(1);
  };

  const renderPreviewSlide = (page: number) => {
    const draft = giftDraft();
    const recipient = draft.name.trim() || t(COPY.giftPage.defaultRecipient);
    const hasCredit = draft.credit > 0;

    if (page === 1) {
      return (
        <div class="relative overflow-hidden rounded-3xl border border-white/15 bg-gradient-to-br from-[#161616] via-[#111111] to-black p-6 text-white shadow-2xl sm:p-8">
          <div
            class="pointer-events-none absolute -top-20 -right-16 h-56 w-56 rounded-full bg-[#56ab29]/20 blur-3xl"
            aria-hidden="true"
          />
          <div
            class="pointer-events-none absolute -bottom-16 left-10 h-44 w-44 rounded-full bg-[#feaeff]/12 blur-3xl"
            aria-hidden="true"
          />

          <div class="relative flex items-start justify-between gap-4">
            <InOutLogo tone="light" size="sm" />
            <span class="rounded-full bg-[#d3ff00] px-3 py-1 text-[10px] font-bold tracking-wider text-[#111111] uppercase">
              {t(COPY.gift.previewLabel)}
            </span>
          </div>

          <div class="relative mt-7 grid grid-cols-1 items-end gap-3 sm:grid-cols-12 sm:gap-6">
            <div class="sm:col-span-8">
              <p class="text-[10px] font-semibold tracking-[0.22em] text-[#56ab29] uppercase">
                {t(COPY.giftPage.coverTagline)}
              </p>
              <p class="mt-2 text-xs text-stone-400">{t(COPY.gift.previewTo)}</p>
              <h3 class="font-display mt-0.5 truncate text-3xl font-bold tracking-tight text-white uppercase">
                {recipient}
              </h3>

              <p class="mt-3 border-l-2 border-[#56ab29] pl-3 text-xs leading-relaxed text-stone-300">
                {draft.message.trim() || t(COPY.giftPage.defaultDedication)}
              </p>

              <div class="mt-5 flex flex-wrap items-center gap-2 text-xs">
                <Show
                  when={summaryText()}
                  fallback={<span class="text-stone-400">{t(COPY.giftPage.emptyPreviewHint)}</span>}
                >
                  {(summary) => (
                    <span class="rounded-full bg-[#d3edc4]/15 px-3 py-1 font-semibold text-[#d3edc4]">
                      {summary()}
                    </span>
                  )}
                </Show>
                <Show when={giftTotal() > 0}>
                  <span class="rounded-full bg-white/10 px-3 py-1 font-bold text-[#d3ff00] tabular-nums">
                    {formatEuroPrice(giftTotal())}
                  </span>
                </Show>
              </div>
            </div>

            <div class="flex flex-col items-center sm:col-span-4">
              <DecorativeQrMatrix />
              <span class="mt-2 text-[10px] font-semibold tracking-wider text-stone-400 uppercase">
                {t(COPY.giftPage.scanToRedeem)}
              </span>
            </div>
          </div>

          <div class="relative mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-4 text-[11px]">
            <span class="text-stone-400">{t(COPY.gift.validFor)}</span>
            <span class="font-semibold text-[#d3ff00]">{t(COPY.giftPage.openGiftLink)}</span>
          </div>
        </div>
      );
    }

    if (hasCredit && page === 2) {
      return (
        <div class="grid overflow-hidden rounded-3xl border border-black/10 bg-white shadow-xl sm:grid-cols-12">
          <div class="flex flex-col justify-between bg-[#111111] p-6 text-white sm:col-span-4">
            <div>
              <InOutLogo tone="light" size="sm" />
              <span class="mt-5 inline-block rounded-full bg-[#d3ff00] px-3 py-1 text-[10px] font-bold tracking-wider text-[#111111] uppercase">
                {t(COPY.giftPage.creditLabel)}
              </span>
            </div>
            <div class="mt-8">
              <p class="text-[11px] text-stone-400">{t(COPY.gift.previewTo)}</p>
              <p class="truncate text-sm font-bold text-white">{recipient}</p>
            </div>
          </div>
          <div class="flex flex-col justify-between p-6 sm:col-span-8 sm:p-8">
            <div>
              <p class="text-[11px] font-semibold tracking-[0.18em] text-[#36671b] uppercase">
                {t(COPY.giftPage.creditLabel)}
              </p>
              <div class="font-display mt-2 text-5xl font-bold tracking-tight text-[#111111] tabular-nums">
                {formatEuroPrice(draft.credit)}
              </div>
              <div class="mt-3 h-1 w-14 rounded-full bg-[#56ab29]" />
              <p class="mt-4 text-sm leading-relaxed text-[#555555]">
                {t(COPY.giftPage.creditCardSubtitle)}
              </p>
            </div>
            <p class="mt-6 border-t border-stone-100 pt-3 text-xs text-[#7d7d7d]">
              Salitre · Buenaventura · Puertanueva — Málaga
            </p>
          </div>
        </div>
      );
    }

    const treatmentIndex = page - 2 - (hasCredit ? 1 : 0);
    const item = groupedSelected()[treatmentIndex];
    if (!item) return null;

    const localizedTitle = getLocalizedTreatmentTitle(item.treatment, locale());
    const localizedType = getLocalizedTreatmentType(item.treatment, locale());
    const cleanDesc = formatTreatmentDescription(
      getLocalizedTreatmentDescription(item.treatment, locale()),
    );

    return (
      <div class="grid overflow-hidden rounded-3xl border border-black/10 bg-white shadow-xl sm:grid-cols-12">
        <div class="flex flex-col justify-between bg-[#111111] p-6 text-white sm:col-span-4">
          <div>
            <InOutLogo tone="light" size="sm" />
            <span class="mt-5 inline-block rounded-full bg-[#d3ff00] px-3 py-1 text-[10px] font-bold tracking-wider text-[#111111] uppercase">
              {item.quantity}{" "}
              {item.quantity === 1
                ? t(COPY.giftPage.sessionSingle)
                : t(COPY.giftPage.sessionPlural)}
            </span>
            <p class="mt-2.5 text-xs text-stone-300 tabular-nums">
              {item.treatment.averageDuration} {t(COPY.categories.minutesFull)}
            </p>
          </div>
          <div class="mt-8">
            <p class="text-[11px] text-stone-400">{t(COPY.gift.previewTo)}</p>
            <p class="truncate text-sm font-bold text-white">{recipient}</p>
          </div>
        </div>
        <div class="flex flex-col justify-between p-6 sm:col-span-8 sm:p-8">
          <div>
            <span class="inline-block rounded-full bg-[#d3edc4] px-3 py-1 text-[11px] font-semibold text-[#36671b] uppercase">
              {localizedType}
            </span>
            <h4 class="font-display mt-3 text-2xl font-bold tracking-tight text-[#111111] uppercase">
              {localizedTitle}
            </h4>
            <p class="mt-3 line-clamp-3 text-sm leading-relaxed text-[#555555]">
              {cleanDesc || t(COPY.categories.defaultTreatmentDesc)}
            </p>
          </div>
          <div class="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 pt-3">
            <span class="rounded-full bg-[#56ab29] px-3.5 py-1.5 text-xs font-semibold text-white">
              {t(COPY.giftCardPage.bookAppointment)} →
            </span>
            <span class="text-xs font-bold text-[#111111] tabular-nums">
              {formatEuroPrice(item.lineTotal)}
            </span>
          </div>
        </div>
      </div>
    );
  };

  return (
    <>
      <SeoHead
        title={t(COPY.giftPage.seoTitle)}
        description={t(COPY.giftPage.seoDesc)}
        canonicalPath={getGiftBasePath(locale())}
        alternates={{ es: "/es/regala-belleza", en: "/en/gift-beauty" }}
        image="/assets/images/promo-editorial.jpg"
      />

      {/* Hero Editorial Banner (compact 3-step wizard bar on mobile) */}
      <section class="relative overflow-hidden bg-[#111111] py-4 text-white lg:py-16">
        <div
          class="pointer-events-none absolute -top-24 -right-24 h-80 w-80 rounded-full bg-[#56ab29]/20 blur-3xl"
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
            <span class="text-[#d3ff00]">{t(COPY.nav.gift)}</span>
          </nav>

          <div class="flex flex-col justify-between gap-3 lg:mt-5 lg:flex-row lg:items-end lg:gap-6">
            <div class="max-w-2xl">
              <span class="hidden rounded-full border border-[#feaeff]/30 bg-[#feaeff]/10 px-3.5 py-1 text-xs font-semibold tracking-wider text-[#feaeff] uppercase lg:inline-block">
                {t(COPY.giftPage.heroBadge)}
              </span>
              <h1 class="font-display text-xl font-bold tracking-tight uppercase sm:text-2xl lg:mt-4 lg:text-5xl">
                {t(COPY.giftPage.heroTitle)}
              </h1>
              <p class="mt-3 hidden text-sm leading-relaxed text-stone-300 lg:block lg:text-base">
                {t(COPY.giftPage.heroSubtitle)}
              </p>
            </div>

            {/* Mobile 3-step segmented bar */}
            <div class="grid grid-cols-3 gap-1 rounded-2xl border border-white/12 bg-white/6 p-1 lg:hidden">
              <button
                type="button"
                onClick={() => setStep(0)}
                class={`flex cursor-pointer items-center justify-center gap-1 rounded-xl px-2 py-2 text-[11px] font-semibold transition-all ${
                  giftDraft().activeStep === 0
                    ? "bg-[#56ab29] text-white shadow-sm"
                    : "text-stone-300 hover:text-white"
                }`}
              >
                <span
                  class={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                    giftTotal() > 0 && giftDraft().activeStep > 0
                      ? "bg-[#d3ff00] text-[#111111]"
                      : giftDraft().activeStep === 0
                        ? "bg-white/25 text-white"
                        : "bg-white/15 text-stone-300"
                  }`}
                >
                  {giftTotal() > 0 && giftDraft().activeStep > 0 ? "✓" : "1"}
                </span>
                <span class="truncate">{locale() === "en" ? "Gift" : "Regalo"}</span>
              </button>
              <button
                type="button"
                disabled={giftTotal() <= 0}
                onClick={() => setStep(1)}
                class={`flex cursor-pointer items-center justify-center gap-1 rounded-xl px-2 py-2 text-[11px] font-semibold transition-all disabled:cursor-not-allowed disabled:opacity-40 ${
                  giftDraft().activeStep === 1
                    ? "bg-[#56ab29] text-white shadow-sm"
                    : "text-stone-300 hover:text-white"
                }`}
              >
                <span
                  class={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                    giftDraft().name.trim().length > 0 && giftDraft().activeStep > 1
                      ? "bg-[#d3ff00] text-[#111111]"
                      : giftDraft().activeStep === 1
                        ? "bg-white/25 text-white"
                        : "bg-white/15 text-stone-300"
                  }`}
                >
                  {giftDraft().name.trim().length > 0 && giftDraft().activeStep > 1 ? "✓" : "2"}
                </span>
                <span class="truncate">{locale() === "en" ? "Message" : "Mensaje"}</span>
              </button>
              <button
                type="button"
                disabled={giftTotal() <= 0 || !giftDraft().name.trim()}
                onClick={() => {
                  setPreviewPage(1);
                  setStep(2);
                }}
                class={`flex cursor-pointer items-center justify-center gap-1 rounded-xl px-2 py-2 text-[11px] font-semibold transition-all disabled:cursor-not-allowed disabled:opacity-40 ${
                  giftDraft().activeStep === 2
                    ? "bg-[#56ab29] text-white shadow-sm"
                    : "text-stone-300 hover:text-white"
                }`}
              >
                <span
                  class={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                    giftDraft().activeStep === 2
                      ? "bg-white/25 text-white"
                      : "bg-white/15 text-stone-300"
                  }`}
                >
                  3
                </span>
                <span class="truncate">{locale() === "en" ? "Preview" : "Tarjeta"}</span>
              </button>
            </div>

            <div class="hidden flex-wrap gap-2 lg:flex">
              <span class="rounded-full border border-white/15 bg-white/8 px-3.5 py-1.5 text-xs font-medium text-stone-200">
                ✓ {t(COPY.giftPage.pillPdf)}
              </span>
              <span class="rounded-full border border-white/15 bg-white/8 px-3.5 py-1.5 text-xs font-medium text-stone-200">
                ✓ {t(COPY.giftPage.pillQr)}
              </span>
              <span class="rounded-full border border-white/15 bg-white/8 px-3.5 py-1.5 text-xs font-medium text-stone-200">
                ✓ {t(COPY.giftPage.pillValid)}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Main 2-Column Gift Studio */}
      <section class="mx-auto max-w-7xl px-2 pt-4 pb-40 sm:px-6 lg:py-12 xl:px-8">
        <div class="grid grid-cols-1 items-start gap-3 sm:gap-8 lg:grid-cols-12">
          {/* Left Column: 3-Step Interactive Builder */}
          <div class="space-y-4 lg:col-span-7 lg:space-y-5">
            {/* STEP 1: CHOOSE CREDIT & TREATMENTS */}
            <div
              ref={(el) => {
                stepCardRefs[0] = el;
              }}
              class={`rounded-3xl border bg-white p-4 transition-[border-color,box-shadow] duration-300 sm:p-6 md:p-8 ${
                giftDraft().activeStep === 0
                  ? "block border-[#56ab29]/45 shadow-md"
                  : "hidden border-black/8 shadow-xs lg:block"
              }`}
            >
              <div
                ref={(el) => {
                  stepHeaderRefs[0] = el;
                }}
                class="flex flex-wrap items-center justify-between gap-3"
              >
                <div class="flex items-center gap-3.5">
                  <span
                    class={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-bold transition-colors duration-300 ${
                      giftDraft().activeStep > 0
                        ? "bg-[#d3edc4] text-[#36671b]"
                        : "bg-[#111111] text-[#d3ff00]"
                    }`}
                  >
                    {giftDraft().activeStep > 0 ? "✓" : "01"}
                  </span>
                  <div>
                    <p class="text-[11px] font-semibold tracking-wider text-[#36671b] uppercase">
                      {t(COPY.giftPage.step1Num)}
                    </p>
                    <h2 class="font-display text-xl font-bold tracking-tight text-[#111111] uppercase md:text-2xl">
                      {t(COPY.giftPage.step1Title)}
                    </h2>
                  </div>
                </div>

                <Show when={giftDraft().activeStep !== 0}>
                  <button
                    type="button"
                    onClick={() => setStep(0)}
                    class="cursor-pointer rounded-xl border border-black/15 px-3.5 py-1.5 text-xs font-semibold text-[#111111] transition-colors hover:bg-[#eeeeee]"
                  >
                    {t(COPY.giftPage.editStep)}
                  </button>
                </Show>
              </div>

              <div
                class={`grid transition-[grid-template-rows,opacity,visibility] duration-350 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  giftDraft().activeStep === 0
                    ? "visible grid-rows-[1fr] opacity-100"
                    : "pointer-events-none invisible grid-rows-[0fr] opacity-0"
                }`}
                aria-hidden={giftDraft().activeStep !== 0}
              >
                <div class="overflow-hidden">
                  <div
                    class={`space-y-7 pt-6 transition-transform duration-350 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                      giftDraft().activeStep === 0 ? "translate-y-0" : "-translate-y-2"
                    }`}
                  >
                    <p class="text-sm text-[#7d7d7d]">{t(COPY.giftPage.step1Desc)}</p>

                    {/* Credit Amount Pills (0 or 50..150) */}
                    <div>
                      <div class="flex items-center justify-between gap-2">
                        <label class="text-xs font-bold tracking-wider text-[#111111] uppercase">
                          {t(COPY.giftPage.creditLabel)}
                        </label>
                        <Show when={giftDraft().credit > 0}>
                          <span class="rounded-full bg-[#d3edc4] px-2.5 py-0.5 text-xs font-bold text-[#36671b] tabular-nums">
                            {formatEuroPrice(giftDraft().credit)}
                          </span>
                        </Show>
                      </div>
                      <div class="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6">
                        <For each={CREDIT_OPTIONS}>
                          {(amount) => {
                            const selected = () => giftDraft().credit === amount;
                            return (
                              <button
                                type="button"
                                aria-pressed={selected()}
                                onClick={() => setCreditAmount(amount)}
                                class={`cursor-pointer rounded-xl border px-3 py-2 text-xs font-bold tabular-nums transition-all ${
                                  selected()
                                    ? "border-[#111111] bg-[#111111] text-[#d3ff00] shadow-xs"
                                    : "border-black/10 bg-[#f7f7f6] text-[#111111] hover:border-[#56ab29]/50 hover:bg-white"
                                }`}
                              >
                                {amount === 0
                                  ? t(COPY.giftPage.creditNone)
                                  : formatEuroPrice(amount)}
                              </button>
                            );
                          }}
                        </For>
                      </div>
                    </div>

                    {/* Treatments Search & Catalog Picker */}
                    <div class="border-t border-stone-100 pt-5">
                      <label
                        for="gift-treatment-search"
                        class="block text-xs font-bold tracking-wider text-[#111111] uppercase"
                      >
                        {t(COPY.giftPage.treatmentsLabel)}
                      </label>

                      {/* Dark Search & Category Filter Dock */}
                      <div class="mt-3 rounded-2xl bg-[#111111] p-3 text-white shadow-sm sm:p-3.5">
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
                            id="gift-treatment-search"
                            type="search"
                            value={searchQuery()}
                            onInput={(e) => setSearchQuery(e.currentTarget.value)}
                            placeholder={t(COPY.giftPage.treatmentsSearchPlaceholder)}
                            class="w-full rounded-xl border border-white/15 bg-white/10 py-2.5 pr-16 pl-10 text-sm text-white transition-colors placeholder:text-stone-400 focus:border-[#d3ff00] focus:bg-white/15 focus:outline-none"
                          />
                          <Show when={searchQuery().trim().length > 0}>
                            <div class="absolute top-1/2 right-2 flex -translate-y-1/2 items-center gap-1.5">
                              <span class="rounded-full bg-[#d3ff00]/20 px-2 py-0.5 text-[10px] font-bold text-[#d3ff00] tabular-nums">
                                {filteredCatalog().length}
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

                        {/* Horizontal Category Filter Pills */}
                        <Show when={categoryTabs().length > 0}>
                          <div class="mt-2.5 flex [scrollbar-width:none] items-center gap-1.5 overflow-x-auto py-0.5 [&::-webkit-scrollbar]:hidden">
                            <button
                              type="button"
                              onClick={() => setSelectedCategory("all")}
                              class={`shrink-0 cursor-pointer rounded-full px-3 py-1.5 text-xs font-semibold transition-all ${
                                selectedCategory() === "all"
                                  ? "bg-[#d3ff00] text-[#111111] shadow-xs"
                                  : "border border-white/12 bg-white/8 text-stone-200 hover:bg-white/16 hover:text-white"
                              }`}
                            >
                              {t(COPY.categories.allFilter)}{" "}
                              <span class="tabular-nums opacity-75">({treatments().length})</span>
                            </button>
                            <For each={categoryTabs().slice(0, 8)}>
                              {(cat) => (
                                <button
                                  type="button"
                                  onClick={() => setSelectedCategory(cat.type)}
                                  class={`shrink-0 cursor-pointer rounded-full px-3 py-1.5 text-xs font-semibold transition-all ${
                                    selectedCategory() === cat.type
                                      ? "bg-[#d3ff00] text-[#111111] shadow-xs"
                                      : "border border-white/12 bg-white/8 text-stone-200 hover:bg-white/16 hover:text-white"
                                  }`}
                                >
                                  {cat.displayType}{" "}
                                  <span class="tabular-nums opacity-70">({cat.count})</span>
                                </button>
                              )}
                            </For>
                          </div>
                        </Show>
                      </div>

                      {/* Available treatments tactile cards */}
                      <div class="mt-3">
                        <Show
                          when={!isLoading() || treatments().length > 0}
                          fallback={
                            <div class="rounded-2xl border border-dashed border-stone-300 bg-[#f7f7f4] p-6 text-center text-xs text-[#666666]">
                              {t(COPY.categories.loading)}
                            </div>
                          }
                        >
                          <Show
                            when={filteredCatalog().length > 0}
                            fallback={
                              <div class="rounded-2xl border border-dashed border-stone-300 bg-[#f7f7f4] p-6 text-center text-xs text-[#666666]">
                                {t(COPY.categories.empty)}
                              </div>
                            }
                          >
                            {(() => {
                              const hasFilter = () =>
                                searchQuery().trim().length > 0 || selectedCategory() !== "all";
                              const visibleList = () =>
                                hasFilter() || showAllCatalog()
                                  ? filteredCatalog()
                                  : filteredCatalog().slice(0, 6);
                              const selectedCountById = createMemo(() => {
                                const m = new Map<string, number>();
                                for (const id of giftDraft().treatmentIds) {
                                  m.set(id, (m.get(id) ?? 0) + 1);
                                }
                                return m;
                              });
                              return (
                                <>
                                  <div
                                    class={`grid grid-cols-1 gap-2 sm:grid-cols-2 ${
                                      visibleList().length > 8
                                        ? "lg:max-h-[420px] lg:overflow-y-auto lg:pr-1"
                                        : ""
                                    }`}
                                  >
                                    <For each={visibleList()}>
                                      {(tr) => {
                                        const effective = tr.promoPrice ?? tr.price;
                                        const isPromo =
                                          tr.promoPrice !== undefined && tr.promoPrice < tr.price;
                                        const title = () =>
                                          getLocalizedTreatmentTitle(tr, locale());
                                        const type = () => getLocalizedTreatmentType(tr, locale());
                                        const qty = () => selectedCountById().get(tr.id) ?? 0;
                                        return (
                                          <div
                                            class={`flex flex-col justify-between gap-2.5 rounded-2xl border p-3.5 transition-all ${
                                              qty() > 0
                                                ? "border-[#56ab29] bg-[#eef8e6] ring-1 ring-[#56ab29]/60"
                                                : "border-black/8 bg-[#f7f7f4] hover:border-[#56ab29]/50 hover:bg-white hover:shadow-xs"
                                            }`}
                                          >
                                            <div class="min-w-0">
                                              <div class="flex flex-wrap items-center gap-1.5">
                                                <span class="rounded-full bg-[#e7f3de] px-2 py-0.5 text-[10px] font-semibold text-[#36671b]">
                                                  {type()}
                                                </span>
                                                <span class="rounded-full bg-black/5 px-2 py-0.5 text-[10px] font-medium text-[#555555] tabular-nums">
                                                  {tr.averageDuration}{" "}
                                                  {t(COPY.categories.durationMin)}
                                                </span>
                                                <Show when={isPromo}>
                                                  <span class="rounded-full bg-[#111111] px-2 py-0.5 text-[10px] font-bold tracking-wider text-[#d3ff00] uppercase">
                                                    {locale() === "en" ? "Offer" : "Promo"}
                                                  </span>
                                                </Show>
                                              </div>
                                              <div class="mt-1.5 text-sm leading-snug font-bold text-[#111111]">
                                                {title()}
                                              </div>
                                            </div>

                                            <div class="flex items-center justify-between gap-2 border-t border-black/6 pt-2">
                                              <div class="flex items-baseline gap-1.5">
                                                <span class="font-display text-base font-bold text-[#111111] tabular-nums">
                                                  {formatEuroPrice(effective)}
                                                </span>
                                                <Show when={isPromo}>
                                                  <span class="text-[11px] text-[#7d7d7d] tabular-nums line-through">
                                                    {formatEuroPrice(tr.price)}
                                                  </span>
                                                </Show>
                                              </div>
                                              <button
                                                type="button"
                                                onClick={() => addTreatmentId(tr.id)}
                                                aria-label={`${t(COPY.giftPage.addTreatment)} ${title()}`}
                                                class={`cursor-pointer rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                                                  qty() > 0
                                                    ? "bg-[#56ab29] text-white hover:bg-[#36671b]"
                                                    : "bg-[#111111] text-white hover:bg-[#56ab29]"
                                                }`}
                                              >
                                                {qty() > 0
                                                  ? `+ ${t(COPY.giftPage.addTreatment)} (${qty()})`
                                                  : `+ ${t(COPY.giftPage.addTreatment)}`}
                                              </button>
                                            </div>
                                          </div>
                                        );
                                      }}
                                    </For>
                                  </div>

                                  <Show
                                    when={
                                      !hasFilter() &&
                                      !showAllCatalog() &&
                                      filteredCatalog().length > 6
                                    }
                                  >
                                    <button
                                      type="button"
                                      onClick={() => setShowAllCatalog(true)}
                                      class="mt-3 w-full cursor-pointer rounded-2xl border border-black/10 bg-[#f4f4f1] px-4 py-2.5 text-xs font-bold text-[#111111] transition-colors hover:border-[#111111] hover:bg-[#111111] hover:text-white"
                                    >
                                      {t(COPY.booking.showAllTreatments)} (
                                      {filteredCatalog().length}) →
                                    </button>
                                  </Show>
                                </>
                              );
                            })()}
                          </Show>
                        </Show>
                      </div>
                    </div>

                    {/* Selected treatments summary with quantity steppers */}
                    <div class="border-t border-stone-100 pt-5">
                      <h3 class="text-xs font-bold tracking-wider text-[#111111] uppercase">
                        {t(COPY.giftPage.selectedTreatmentsTitle)}
                      </h3>
                      <Show
                        when={groupedSelected().length > 0}
                        fallback={
                          <p class="mt-2 rounded-2xl border border-dashed border-stone-200 bg-[#fafaf9] px-4 py-4 text-xs text-[#7d7d7d]">
                            {t(COPY.giftPage.noTreatmentsSelected)}
                          </p>
                        }
                      >
                        <ul class="mt-3 space-y-2.5">
                          <For each={groupedSelected()}>
                            {(entry) => {
                              const title = () =>
                                getLocalizedTreatmentTitle(entry.treatment, locale());
                              const type = () =>
                                getLocalizedTreatmentType(entry.treatment, locale());
                              return (
                                <li class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#56ab29]/25 bg-[#d3edc4]/25 px-4 py-3">
                                  <div class="min-w-0 flex-1">
                                    <span class="text-[10px] font-semibold tracking-wider text-[#36671b] uppercase">
                                      {type()}
                                    </span>
                                    <p class="truncate text-sm font-bold text-[#111111]">
                                      {title()}
                                    </p>
                                  </div>

                                  <div class="flex items-center gap-3">
                                    <div class="inline-flex items-center rounded-xl border border-stone-300 bg-white">
                                      <button
                                        type="button"
                                        aria-label={`Remove one ${title()}`}
                                        onClick={() => decrementTreatmentId(entry.id)}
                                        class="cursor-pointer px-2.5 py-1 text-sm font-semibold text-[#111111] hover:bg-stone-100"
                                      >
                                        −
                                      </button>
                                      <span class="px-2 text-xs font-bold tabular-nums">
                                        {entry.quantity}
                                      </span>
                                      <button
                                        type="button"
                                        aria-label={`Add one ${title()}`}
                                        onClick={() => addTreatmentId(entry.id)}
                                        class="cursor-pointer px-2.5 py-1 text-sm font-semibold text-[#111111] hover:bg-stone-100"
                                      >
                                        +
                                      </button>
                                    </div>
                                    <span class="font-display min-w-[64px] text-right text-base font-bold text-[#111111] tabular-nums">
                                      {formatEuroPrice(entry.lineTotal)}
                                    </span>
                                    <button
                                      type="button"
                                      aria-label={`Delete ${title()}`}
                                      onClick={() => removeTreatmentAll(entry.id)}
                                      class="cursor-pointer rounded-lg p-1 text-xs text-[#7d7d7d] transition-colors hover:bg-white hover:text-[#111111]"
                                    >
                                      ✕
                                    </button>
                                  </div>
                                </li>
                              );
                            }}
                          </For>
                        </ul>
                      </Show>
                    </div>

                    {/* Step 1 footer */}
                    <div class="flex flex-wrap items-center justify-between gap-4 border-t border-stone-200 pt-5">
                      <div>
                        <p class="text-xs text-[#7d7d7d]">{t(COPY.giftPage.giftPriceLabel)}</p>
                        <div class="flex flex-wrap items-baseline gap-2.5">
                          <p class="font-display text-3xl font-bold text-[#111111] tabular-nums">
                            {formatEuroPrice(giftTotal())}
                          </p>
                          <Show when={treatmentsDiscount() > 0}>
                            <span class="text-sm text-[#7d7d7d] tabular-nums line-through">
                              {formatEuroPrice(giftOriginalTotal())}
                            </span>
                          </Show>
                        </div>
                        <Show when={treatmentsDiscount() > 0}>
                          <div class="mt-1.5 flex flex-wrap items-center gap-1.5">
                            <span class="rounded-full bg-[#d3edc4] px-2.5 py-0.5 text-[11px] font-semibold text-[#36671b] tabular-nums">
                              {t(COPY.cart.packDiscount)}: −{formatEuroPrice(treatmentsDiscount())}
                            </span>
                            <For each={appliedBonuses()}>
                              {(bonus) => (
                                <span class="rounded-full bg-[#eeeeee] px-2.5 py-0.5 text-[11px] font-medium text-[#111111]">
                                  {bonus.quantity > 1 ? `${bonus.quantity}× ` : ""}
                                  {getLocalizedBonusTitle(bonus, locale())}
                                </span>
                              )}
                            </For>
                          </div>
                        </Show>
                      </div>
                      <Button
                        variant="brand"
                        disabled={giftTotal() <= 0}
                        onClick={() => setStep(1)}
                      >
                        {t(COPY.giftPage.nextStep)} →
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* STEP 2: RECIPIENT PERSONALIZATION */}
            <div
              ref={(el) => {
                stepCardRefs[1] = el;
              }}
              class={`rounded-3xl border bg-white p-4 transition-[border-color,box-shadow] duration-300 sm:p-6 md:p-8 ${
                giftDraft().activeStep === 1
                  ? "block border-[#56ab29]/45 shadow-md"
                  : "hidden border-black/8 shadow-xs lg:block"
              }`}
            >
              <div
                ref={(el) => {
                  stepHeaderRefs[1] = el;
                }}
                class="flex flex-wrap items-center justify-between gap-3"
              >
                <div class="flex items-center gap-3.5">
                  <span
                    class={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-bold transition-colors duration-300 ${
                      giftDraft().activeStep > 1
                        ? "bg-[#d3edc4] text-[#36671b]"
                        : giftDraft().activeStep === 1
                          ? "bg-[#111111] text-[#d3ff00]"
                          : "bg-[#eeeeee] text-[#7d7d7d]"
                    }`}
                  >
                    {giftDraft().activeStep > 1 ? "✓" : "02"}
                  </span>
                  <div>
                    <p class="text-[11px] font-semibold tracking-wider text-[#36671b] uppercase">
                      {t(COPY.giftPage.step2Num)}
                    </p>
                    <h2 class="font-display text-xl font-bold tracking-tight text-[#111111] uppercase md:text-2xl">
                      {t(COPY.giftPage.step2Title)}
                    </h2>
                  </div>
                </div>

                <Show when={giftDraft().activeStep > 1}>
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    class="cursor-pointer rounded-xl border border-black/15 px-3.5 py-1.5 text-xs font-semibold text-[#111111] transition-colors hover:bg-[#eeeeee]"
                  >
                    {t(COPY.giftPage.editStep)}
                  </button>
                </Show>
              </div>

              <div
                class={`grid transition-[grid-template-rows,opacity,visibility] duration-350 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  giftDraft().activeStep === 1
                    ? "visible grid-rows-[1fr] opacity-100"
                    : "pointer-events-none invisible grid-rows-[0fr] opacity-0"
                }`}
                aria-hidden={giftDraft().activeStep !== 1}
              >
                <div class="overflow-hidden">
                  <div
                    class={`space-y-5 pt-6 transition-transform duration-350 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                      giftDraft().activeStep === 1 ? "translate-y-0" : "-translate-y-2"
                    }`}
                  >
                    <p class="text-sm text-[#7d7d7d]">{t(COPY.giftPage.step2Desc)}</p>

                    <div>
                      <label
                        for="gift-recipient-name"
                        class="block text-xs font-bold tracking-wider text-[#111111] uppercase"
                      >
                        {t(COPY.giftPage.recipientNameLabel)} *
                      </label>
                      <input
                        id="gift-recipient-name"
                        type="text"
                        autocomplete="off"
                        value={giftDraft().name}
                        onInput={(e) =>
                          setGiftDraft((prev) => ({ ...prev, name: e.currentTarget.value }))
                        }
                        placeholder={t(COPY.giftPage.recipientNamePlaceholder)}
                        class="mt-2 w-full rounded-2xl border border-black/15 bg-[#f7f7f6] px-4 py-3 text-sm text-[#111111] placeholder:text-[#7d7d7d] focus:border-[#56ab29] focus:bg-white focus:outline-none"
                      />
                    </div>

                    <div>
                      <div class="flex items-center justify-between">
                        <label
                          for="gift-dedication"
                          class="block text-xs font-bold tracking-wider text-[#111111] uppercase"
                        >
                          {t(COPY.giftPage.dedicationLabel)}
                        </label>
                        <span class="text-[11px] text-[#7d7d7d] tabular-nums">
                          {giftDraft().message.length}/140
                        </span>
                      </div>
                      <textarea
                        id="gift-dedication"
                        rows={3}
                        maxLength={140}
                        value={giftDraft().message}
                        onInput={(e) =>
                          setGiftDraft((prev) => ({ ...prev, message: e.currentTarget.value }))
                        }
                        placeholder={t(COPY.giftPage.dedicationPlaceholder)}
                        class="mt-2 w-full rounded-2xl border border-black/15 bg-[#f7f7f6] px-4 py-3 text-sm text-[#111111] placeholder:text-[#7d7d7d] focus:border-[#56ab29] focus:bg-white focus:outline-none"
                      />
                    </div>

                    <div class="flex flex-wrap items-center justify-between gap-3 border-t border-stone-200 pt-5">
                      <Button variant="ghost" onClick={() => setStep(0)}>
                        ← {t(COPY.giftPage.prevStep)}
                      </Button>
                      <Button
                        variant="brand"
                        disabled={!giftDraft().name.trim()}
                        onClick={() => {
                          setPreviewPage(1);
                          setStep(2);
                        }}
                      >
                        {t(COPY.giftPage.nextStep)} →
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* STEP 3: PREVIEW, PDF & ADD TO CART */}
            <div
              ref={(el) => {
                stepCardRefs[2] = el;
              }}
              class={`rounded-3xl border bg-white p-4 transition-[border-color,box-shadow] duration-300 sm:p-6 md:p-8 ${
                giftDraft().activeStep === 2
                  ? "block border-[#56ab29]/45 shadow-md"
                  : "hidden border-black/8 shadow-xs lg:block"
              }`}
            >
              <div
                ref={(el) => {
                  stepHeaderRefs[2] = el;
                }}
                class="flex items-center gap-3.5"
              >
                <span
                  class={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-bold transition-colors duration-300 ${
                    giftDraft().activeStep === 2
                      ? "bg-[#111111] text-[#d3ff00]"
                      : "bg-[#eeeeee] text-[#7d7d7d]"
                  }`}
                >
                  03
                </span>
                <div>
                  <p class="text-[11px] font-semibold tracking-wider text-[#36671b] uppercase">
                    {t(COPY.giftPage.step3Num)}
                  </p>
                  <h2 class="font-display text-xl font-bold tracking-tight text-[#111111] uppercase md:text-2xl">
                    {t(COPY.giftPage.step3Title)}
                  </h2>
                </div>
              </div>

              <div
                class={`grid transition-[grid-template-rows,opacity,visibility] duration-350 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  giftDraft().activeStep === 2
                    ? "visible grid-rows-[1fr] opacity-100"
                    : "pointer-events-none invisible grid-rows-[0fr] opacity-0"
                }`}
                aria-hidden={giftDraft().activeStep !== 2}
              >
                <div class="overflow-hidden">
                  <div
                    class={`space-y-6 pt-6 transition-transform duration-350 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                      giftDraft().activeStep === 2 ? "translate-y-0" : "-translate-y-2"
                    }`}
                  >
                    <p class="text-sm text-[#7d7d7d]">{t(COPY.giftPage.step3Desc)}</p>

                    {/* Preview mode switcher */}
                    <div class="flex flex-wrap items-center justify-between gap-3">
                      <div
                        class="inline-flex rounded-xl border border-black/10 bg-[#eeeeee] p-1 text-xs font-semibold"
                        role="tablist"
                      >
                        <button
                          type="button"
                          role="tab"
                          aria-selected={previewMode() === "card"}
                          onClick={() => setPreviewMode("card")}
                          class={`cursor-pointer rounded-lg px-3.5 py-1.5 transition-colors ${
                            previewMode() === "card"
                              ? "bg-[#111111] text-white"
                              : "text-[#555555] hover:text-[#111111]"
                          }`}
                        >
                          {t(COPY.giftPage.tabCardPreview)}
                        </button>
                        <button
                          type="button"
                          role="tab"
                          aria-selected={previewMode() === "pdf"}
                          onClick={() => setPreviewMode("pdf")}
                          class={`cursor-pointer rounded-lg px-3.5 py-1.5 transition-colors ${
                            previewMode() === "pdf"
                              ? "bg-[#111111] text-white"
                              : "text-[#555555] hover:text-[#111111]"
                          }`}
                        >
                          {t(COPY.giftPage.tabPdfPreview)}
                        </button>
                      </div>

                      <div class="flex flex-wrap items-center gap-3 text-xs font-semibold">
                        <a
                          href={pdfPreviewUrl()}
                          target="_blank"
                          rel="noopener noreferrer"
                          class="text-[#36671b] underline decoration-[#56ab29] underline-offset-4 hover:text-[#111111]"
                        >
                          {t(COPY.giftPage.openPdfNewTab)} ↗
                        </a>
                        <a
                          href={pdfDownloadUrl()}
                          download="tarjeta-regalo-inandout.pdf"
                          class="rounded-xl border border-black/15 bg-white px-3 py-1.5 text-[#111111] transition-colors hover:bg-[#eeeeee]"
                        >
                          ↓ {t(COPY.giftPage.downloadPdf)}
                        </a>
                      </div>
                    </div>

                    <Show
                      when={previewMode() === "card"}
                      fallback={
                        <div class="animate-card-swap space-y-3">
                          <iframe
                            title={t(COPY.giftPage.tabPdfPreview)}
                            src={giftDraft().activeStep === 2 ? pdfPreviewUrl() : undefined}
                            class="h-[380px] w-full rounded-2xl border border-black/10 bg-[#111111]"
                          />
                          <p class="text-center text-xs text-[#7d7d7d]">
                            <a
                              href={pdfPreviewUrl()}
                              target="_blank"
                              rel="noopener noreferrer"
                              class="font-semibold text-[#36671b] underline"
                            >
                              {t(COPY.giftPage.openPdfNewTab)}
                            </a>
                          </p>
                        </div>
                      }
                    >
                      <div>
                        <Show when={previewPage()} keyed>
                          {(page) => (
                            <div class="animate-card-swap">{renderPreviewSlide(page)}</div>
                          )}
                        </Show>

                        <div class="mt-4 flex items-center justify-between rounded-2xl border border-black/8 bg-[#f7f7f6] px-4 py-2.5">
                          <button
                            type="button"
                            disabled={previewPage() <= 1}
                            onClick={() => setPreviewPage((p) => Math.max(1, p - 1))}
                            class="cursor-pointer rounded-xl px-3 py-1.5 text-xs font-semibold text-[#111111] transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            ← {t(COPY.giftPage.prevStep)}
                          </button>
                          <span class="text-xs font-bold text-[#111111] tabular-nums">
                            {t(COPY.giftPage.pageCounterPrefix)} {previewPage()}{" "}
                            {t(COPY.giftPage.pageCounterOf)} {totalPreviewPages()}
                          </span>
                          <button
                            type="button"
                            disabled={previewPage() >= totalPreviewPages()}
                            onClick={() =>
                              setPreviewPage((p) => Math.min(totalPreviewPages(), p + 1))
                            }
                            class="cursor-pointer rounded-xl px-3 py-1.5 text-xs font-semibold text-[#111111] transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            {t(COPY.giftPage.nextStep)} →
                          </button>
                        </div>
                      </div>
                    </Show>

                    <div class="flex flex-wrap items-center justify-between gap-3 border-t border-stone-200 pt-5">
                      <Button variant="ghost" onClick={() => setStep(1)}>
                        ← {t(COPY.giftPage.prevStep)}
                      </Button>
                      <Button
                        variant="brand"
                        disabled={!giftDraft().name.trim() || giftTotal() <= 0}
                        onClick={handleAddGiftToCart}
                      >
                        {t(COPY.giftPage.addGiftToCart)} · {formatEuroPrice(giftTotal())}
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Sticky Live Gift Card Showcase (desktop only; mobile shows full preview on Step 3) */}
          <aside class="hidden space-y-5 lg:sticky lg:top-24 lg:col-span-5 lg:block">
            <div class="rounded-3xl border border-black/8 bg-white p-5 shadow-xs">
              <div class="mb-4 flex items-center justify-between">
                <span class="inline-flex items-center gap-2 text-xs font-semibold tracking-wider text-[#36671b] uppercase">
                  <span class="h-2 w-2 rounded-full bg-[#56ab29]" />
                  <span>{t(COPY.giftPage.livePreviewBadge)}</span>
                </span>
                <span class="font-display text-lg font-bold text-[#111111] tabular-nums">
                  {formatEuroPrice(giftTotal())}
                </span>
              </div>

              {renderPreviewSlide(1)}

              <div class="mt-5 space-y-2.5 border-t border-stone-100 pt-4 text-xs">
                <div class="flex items-center justify-between text-[#555555]">
                  <span>{t(COPY.giftPage.creditLabel)}</span>
                  <span class="font-bold text-[#111111] tabular-nums">
                    {formatEuroPrice(giftDraft().credit)}
                  </span>
                </div>
                <div class="flex items-center justify-between text-[#555555]">
                  <span>{t(COPY.giftPage.selectedTreatmentsTitle)}</span>
                  <div class="flex items-baseline gap-1.5">
                    <Show when={treatmentsDiscount() > 0}>
                      <span class="text-[11px] text-[#7d7d7d] tabular-nums line-through">
                        {formatEuroPrice(treatmentsOriginalTotal())}
                      </span>
                    </Show>
                    <span class="font-bold text-[#111111] tabular-nums">
                      {formatEuroPrice(treatmentsTotal())}
                    </span>
                  </div>
                </div>
                <Show when={treatmentsDiscount() > 0}>
                  <div class="rounded-xl border border-[#56ab29]/30 bg-[#d3edc4]/40 px-3 py-2">
                    <div class="flex items-center justify-between text-[11px] font-semibold text-[#36671b]">
                      <span>{t(COPY.cart.packDiscount)}</span>
                      <span class="tabular-nums">−{formatEuroPrice(treatmentsDiscount())}</span>
                    </div>
                    <div class="mt-1 flex flex-wrap gap-1">
                      <For each={appliedBonuses()}>
                        {(bonus) => (
                          <span class="rounded-full bg-white/85 px-2 py-0.5 text-[10px] font-semibold text-[#36671b]">
                            {bonus.quantity > 1 ? `${bonus.quantity}× ` : ""}
                            {getLocalizedBonusTitle(bonus, locale())}
                          </span>
                        )}
                      </For>
                    </div>
                  </div>
                </Show>
                <div class="flex items-center justify-between border-t border-stone-100 pt-2.5 text-sm font-bold text-[#111111]">
                  <span>{t(COPY.giftPage.giftPriceLabel)}</span>
                  <span class="font-display text-xl tabular-nums">
                    {formatEuroPrice(giftTotal())}
                  </span>
                </div>
              </div>

              <Show when={giftTotal() > 0 && giftDraft().name.trim().length > 0}>
                <div class="mt-4 flex flex-wrap gap-2">
                  <a
                    href={pdfPreviewUrl()}
                    target="_blank"
                    rel="noopener noreferrer"
                    class="inline-flex flex-1 items-center justify-center rounded-xl border border-black/15 px-4 py-2 text-xs font-semibold text-[#111111] transition-colors hover:bg-[#eeeeee]"
                  >
                    {t(COPY.giftPage.openPdfNewTab)} ↗
                  </a>
                </div>
              </Show>
            </div>
          </aside>
        </div>

        {/* How it works editorial strip */}
        <div class="mt-10 rounded-3xl border border-black/8 bg-white p-6 sm:mt-16 sm:p-8 md:p-10">
          <h2 class="font-display text-2xl font-bold tracking-tight text-[#111111] uppercase md:text-3xl">
            {t(COPY.giftPage.howItWorksTitle)}
          </h2>
          <div class="mt-6 grid grid-cols-1 gap-3 sm:gap-6 md:grid-cols-3">
            <div class="rounded-2xl bg-[#f7f7f6] p-5">
              <h3 class="font-display text-lg font-bold text-[#111111] uppercase">
                {t(COPY.giftPage.how1Title)}
              </h3>
              <p class="mt-2 text-sm leading-relaxed text-[#555555]">{t(COPY.giftPage.how1Desc)}</p>
            </div>
            <div class="rounded-2xl bg-[#f7f7f6] p-5">
              <h3 class="font-display text-lg font-bold text-[#111111] uppercase">
                {t(COPY.giftPage.how2Title)}
              </h3>
              <p class="mt-2 text-sm leading-relaxed text-[#555555]">{t(COPY.giftPage.how2Desc)}</p>
            </div>
            <div class="rounded-2xl bg-[#f7f7f6] p-5">
              <h3 class="font-display text-lg font-bold text-[#111111] uppercase">
                {t(COPY.giftPage.how3Title)}
              </h3>
              <p class="mt-2 text-sm leading-relaxed text-[#555555]">{t(COPY.giftPage.how3Desc)}</p>
            </div>
          </div>
        </div>
      </section>

      {/* Mobile Sticky Bottom Action Bar (flush above MobileBottomBar, hidden while iOS keyboard is open) */}
      <div class="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 transform-gpu border-t border-black/10 bg-white/96 px-3 py-2.5 shadow-[0_-8px_24px_rgba(0,0,0,0.08)] backdrop-blur-md lg:hidden [[data-keyboard-open]_&]:hidden">
        <div class="mx-auto flex max-w-lg items-center justify-between gap-3">
          <Show when={giftDraft().activeStep === 0}>
            <div class="min-w-0">
              <div class="font-display text-base font-bold text-[#111111] tabular-nums">
                {formatEuroPrice(giftTotal())}
              </div>
              <div class="truncate text-[11px] text-[#7d7d7d]">
                {giftTotal() > 0
                  ? summaryText()
                  : locale() === "en"
                    ? "Pick credit or treatments"
                    : "Elige cheque o tratamientos"}
              </div>
            </div>
            <Button
              variant="brand"
              disabled={giftTotal() <= 0}
              onClick={() => setStep(1)}
              class="shrink-0 px-4 py-2.5 text-xs font-semibold whitespace-nowrap"
            >
              {locale() === "en" ? "Personalize →" : "Personalizar →"}
            </Button>
          </Show>

          <Show when={giftDraft().activeStep === 1}>
            <button
              type="button"
              onClick={() => setStep(0)}
              class="shrink-0 cursor-pointer rounded-xl border border-black/12 px-3 py-2 text-xs font-semibold text-[#111111] hover:bg-[#f4f4f1]"
            >
              ← {t(COPY.giftPage.prevStep)}
            </button>
            <div class="min-w-0 flex-1 text-center">
              <div class="truncate text-xs font-bold text-[#111111]">
                {giftDraft().name.trim() ||
                  (locale() === "en" ? "Recipient name" : "Nombre del destinatario")}
              </div>
              <div class="text-[11px] text-[#7d7d7d] tabular-nums">
                {formatEuroPrice(giftTotal())}
              </div>
            </div>
            <Button
              variant="brand"
              disabled={!giftDraft().name.trim()}
              onClick={() => {
                setPreviewPage(1);
                setStep(2);
              }}
              class="shrink-0 px-4 py-2.5 text-xs font-semibold whitespace-nowrap"
            >
              {locale() === "en" ? "Preview →" : "Ver tarjeta →"}
            </Button>
          </Show>

          <Show when={giftDraft().activeStep === 2}>
            <button
              type="button"
              onClick={() => setStep(1)}
              class="shrink-0 cursor-pointer rounded-xl border border-black/12 px-3 py-2 text-xs font-semibold text-[#111111] hover:bg-[#f4f4f1]"
            >
              ← {t(COPY.giftPage.prevStep)}
            </button>
            <Button
              variant="brand"
              disabled={!giftDraft().name.trim() || giftTotal() <= 0}
              onClick={handleAddGiftToCart}
              class="flex-1 px-4 py-2.5 text-xs font-semibold whitespace-nowrap"
            >
              {t(COPY.giftPage.addGiftToCart)} · {formatEuroPrice(giftTotal())}
            </Button>
          </Show>
        </div>
      </div>
    </>
  );
}

/** Dedicated Gift Card Creator studio page allowing users to compose treatment & credit gifts with live PDF preview. */
export function DesktopGiftPage(props: DesktopGiftPageProps) {
  const { t } = useLocale();
  return (
    <div class="bg-[#eeeeee] text-[#111111]">
      <Suspense
        fallback={
          <div class="mx-auto max-w-7xl px-2 py-16 text-center text-sm text-[#7d7d7d] sm:px-6 xl:px-8">
            {t(COPY.categories.loading)}
          </div>
        }
      >
        <DesktopGiftPageContent {...props} />
      </Suspense>
    </div>
  );
}
