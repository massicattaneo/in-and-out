import type { PublicTreatment } from "@in-and-out/domain";
import type { AppliedBonusDiscount } from "@in-and-out/domain/pricing";
import { isServer } from "solid-js/web";
import type { CartItem, GiftDraft } from "../cartStore";
import { COPY, type Locale } from "../i18n";
import { rankSmartSearchItems, type WeightedSearchField } from "../smartSearch";
import {
  formatEuroPrice,
  getLocalizedTreatmentDescription,
  getLocalizedTreatmentTitle,
  getLocalizedTreatmentType,
} from "../treatmentHelpers";

export interface GroupedGiftTreatment {
  id: string;
  quantity: number;
  treatment: PublicTreatment;
  unitPrice: number;
  lineTotal: number;
}

export const GIFT_CREDIT_OPTIONS = [0, 50, 60, 70, 80, 90, 100, 110, 120, 130, 140, 150] as const;

export function countSelectedTreatmentIds(treatmentIds: readonly string[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const id of treatmentIds) {
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return counts;
}

export function groupSelectedGiftTreatments(
  treatmentIds: readonly string[],
  treatmentById: ReadonlyMap<string, PublicTreatment>,
): GroupedGiftTreatment[] {
  const counts = new Map<string, number>();
  for (const id of treatmentIds) {
    if (!treatmentById.has(id)) continue;
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  const result: GroupedGiftTreatment[] = [];
  for (const [id, quantity] of counts.entries()) {
    const treatment = treatmentById.get(id);
    if (!treatment) continue;
    const unitPrice = treatment.promoPrice ?? treatment.price;
    result.push({
      id,
      quantity,
      treatment,
      unitPrice,
      lineTotal: Math.round(unitPrice * quantity * 100) / 100,
    });
  }
  return result;
}

export interface FilterGiftCatalogParams {
  treatments: readonly PublicTreatment[];
  searchQuery: string;
  selectedCategory: string;
  locale: Locale;
}

function buildGiftTreatmentSearchFields(
  treatment: PublicTreatment,
  locale: Locale,
): WeightedSearchField[] {
  return [
    { text: getLocalizedTreatmentTitle(treatment, locale), weight: 3 },
    { text: treatment.title, weight: 2.8 },
    { text: treatment.translations?.en.title, weight: 2.4 },
    { text: getLocalizedTreatmentType(treatment, locale), weight: 1.8 },
    { text: treatment.type, weight: 1.6 },
    { text: treatment.translations?.en.type, weight: 1.4 },
    { text: getLocalizedTreatmentDescription(treatment, locale), weight: 1 },
  ];
}

export function filterGiftCatalog(params: FilterGiftCatalogParams): PublicTreatment[] {
  const categoryFiltered =
    params.selectedCategory === "all"
      ? params.treatments
      : params.treatments.filter((treatment) => treatment.type === params.selectedCategory);

  return rankSmartSearchItems({
    items: categoryFiltered,
    query: params.searchQuery,
    getFields: (treatment) => buildGiftTreatmentSearchFields(treatment, params.locale),
  });
}

export interface FormatGiftSummaryParams {
  groupedTreatments: readonly GroupedGiftTreatment[];
  credit: number;
  locale: Locale;
}

export function formatGiftSummaryForLocale(params: FormatGiftSummaryParams): string {
  const parts: string[] = [];
  const totalSessions = params.groupedTreatments.reduce((sum, item) => sum + item.quantity, 0);
  if (totalSessions > 0) {
    const unit =
      totalSessions === 1
        ? COPY.giftPage.sessionSingle[params.locale]
        : COPY.giftPage.sessionPlural[params.locale];
    parts.push(`${totalSessions} ${unit}`);
  }
  if (params.credit > 0) {
    parts.push(`${COPY.giftPage.cartCreditLabel[params.locale]} ${formatEuroPrice(params.credit)}`);
  }
  return parts.join(" · ");
}

export interface BuildGiftCartItemParams {
  draft: GiftDraft;
  groupedTreatments: readonly GroupedGiftTreatment[];
  giftTotal: number;
  giftOriginalTotal: number;
  treatmentsDiscount: number;
  appliedBonuses: AppliedBonusDiscount[];
}

export function buildGiftCartItem(params: BuildGiftCartItemParams): Omit<CartItem, "quantity"> {
  const recipient = params.draft.name.trim();
  const uniqueId = `gift-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const summaryEs = formatGiftSummaryForLocale({
    groupedTreatments: params.groupedTreatments,
    credit: params.draft.credit,
    locale: "es",
  });
  const summaryEn = formatGiftSummaryForLocale({
    groupedTreatments: params.groupedTreatments,
    credit: params.draft.credit,
    locale: "en",
  });

  return {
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
    price: params.giftTotal,
    originalPrice: params.treatmentsDiscount > 0 ? params.giftOriginalTotal : undefined,
    appliedBonuses: params.appliedBonuses.length > 0 ? params.appliedBonuses : undefined,
    image: "/assets/images/promo-editorial.jpg",
    giftConfig: {
      name: recipient,
      treatmentIds: [...params.draft.treatmentIds],
      credit: params.draft.credit,
      message: params.draft.message.trim() || undefined,
    },
  };
}

function parseCssPixels(raw: string): number {
  return Number.parseFloat(raw || "0");
}

function measureCardVerticalChrome(card: HTMLDivElement): number {
  const styles = window.getComputedStyle(card);
  return (
    parseCssPixels(styles.paddingTop) +
    parseCssPixels(styles.paddingBottom) +
    parseCssPixels(styles.borderTopWidth) +
    parseCssPixels(styles.borderBottomWidth)
  );
}

export interface ScrollToGiftStepParams {
  step: number;
  stepCardRefs: ReadonlyArray<HTMLDivElement | undefined>;
  stepHeaderRefs: ReadonlyArray<HTMLDivElement | undefined>;
}

export function scrollToGiftStep(params: ScrollToGiftStepParams): void {
  if (isServer || typeof window === "undefined") return;

  const prefersReducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const behavior: ScrollBehavior = prefersReducedMotion ? "auto" : "smooth";
  if (window.innerWidth < 1024) {
    window.scrollTo({ top: 0, behavior });
    return;
  }

  const firstStepEl = params.stepCardRefs[0];
  if (!firstStepEl) return;

  const firstStepTop = firstStepEl.getBoundingClientRect().top + window.scrollY;
  const stepGap = 20;
  let offsetAbove = 0;

  for (let i = 0; i < params.step; i += 1) {
    const card = params.stepCardRefs[i];
    const header = params.stepHeaderRefs[i];
    if (!card || !header) continue;
    offsetAbove += header.offsetHeight + measureCardVerticalChrome(card) + stepGap;
  }

  const stickyHeaderClearance = 92;
  const destinationTop = Math.max(0, firstStepTop + offsetAbove - stickyHeaderClearance);
  window.scrollTo({ top: destinationTop, behavior });
}
