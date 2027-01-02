import {
  roundCurrency,
  sumCurrency,
  type AdminPromotionDetail,
  type AdminPromotionTargetOption,
} from "@in-and-out/domain";
import { createMemo, createSignal } from "solid-js";
import type { AdminEditorLocale } from "../../components/shared/LocaleTabs";

export type PromotionStatusFilter = "all" | "active" | "expired";
export type PromotionOperator = "and" | "or";
export type PromotionDiscountRule = AdminPromotionDetail["discounts"][number];

export interface PromotionDraftValues {
  title: string;
  fromDate: string;
  toDate: string;
  operator: PromotionOperator;
  discounts: PromotionDiscountRule[];
  photo: string;
  description: string;
  enTitle: string;
  enDescription: string;
}

export function todayIsoMadrid(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Madrid",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function formatErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

export function readPromotionDraftValues(promo: AdminPromotionDetail | null): PromotionDraftValues {
  const today = todayIsoMadrid();
  if (!promo) {
    return {
      title: "",
      fromDate: today,
      toDate: today,
      operator: "and",
      discounts: [],
      photo: "",
      description: "",
      enTitle: "",
      enDescription: "",
    };
  }
  return {
    title: promo.title,
    fromDate: promo.fromDate,
    toDate: promo.toDate,
    operator: promo.discounts[0]?.operator ?? "and",
    discounts: promo.discounts.map((discount) => ({ ...discount })),
    photo: promo.photo,
    description: promo.description,
    enTitle: promo.translations?.en.title ?? "",
    enDescription: promo.translations?.en.description ?? "",
  };
}

export function matchesPromotionFilter(
  promo: AdminPromotionDetail,
  query: string,
  filter: PromotionStatusFilter,
  nowMs: number,
): boolean {
  if (filter === "active" && (promo.from > nowMs || promo.to < nowMs)) return false;
  if (filter === "expired" && promo.to >= nowMs) return false;
  if (!query) return true;
  return promo.title.toLowerCase().includes(query) || promo.id.toLowerCase().includes(query);
}

export function filterTargetOptions(
  targets: AdminPromotionTargetOption[],
  discounts: PromotionDiscountRule[],
  targetSearch: string,
): AdminPromotionTargetOption[] {
  const query = targetSearch.trim().toLowerCase();
  const chosen = new Set(discounts.map((discount) => discount.id));
  return targets
    .filter((target) => !chosen.has(target.id))
    .filter((target) =>
      !query
        ? true
        : target.label.toLowerCase().includes(query) ||
          target.groupLabel.toLowerCase().includes(query) ||
          target.id.toLowerCase().includes(query),
    )
    .slice(0, 30);
}

export function computeDiscountedUnitPrice(basePrice: number, multiplier: number): number {
  return roundCurrency(basePrice * multiplier);
}

export function computeMultiplierFromDiscountedPrice(
  basePrice: number,
  discountedPrice: number,
): number {
  if (!Number.isFinite(basePrice) || basePrice <= 0) return 1;
  if (!Number.isFinite(discountedPrice)) return 1;
  return Math.min(10, Math.max(0, discountedPrice / basePrice));
}

export function computeDiscountPercent(multiplier: number): number {
  if (!Number.isFinite(multiplier) || multiplier < 0 || multiplier >= 1) return 0;
  return Math.round((1 - multiplier) * 100);
}

export interface EstimatedPromotionDiscount {
  amountEur: number;
  percent: number;
}

export function calculateEstimatedTotal(
  targets: AdminPromotionTargetOption[],
  discounts: PromotionDiscountRule[],
): number {
  return sumCurrency(
    discounts.map((rule) => {
      const target = targets.find((candidate) => candidate.id === rule.id);
      if (!target) return 0;
      return roundCurrency(target.price * rule.quantity * rule.multiplier);
    }),
  );
}

export function calculateEstimatedDiscount(
  targets: AdminPromotionTargetOption[],
  discounts: PromotionDiscountRule[],
): EstimatedPromotionDiscount {
  const originalTotal = sumCurrency(
    discounts.map((rule) => {
      const target = targets.find((candidate) => candidate.id === rule.id);
      if (!target) return 0;
      return roundCurrency(target.price * rule.quantity);
    }),
  );
  const promoTotal = calculateEstimatedTotal(targets, discounts);
  if (originalTotal <= 0 || promoTotal >= originalTotal) {
    return { amountEur: 0, percent: 0 };
  }
  const amountEur = roundCurrency(originalTotal - promoTotal);
  return {
    amountEur,
    percent: Math.round((amountEur / originalTotal) * 100),
  };
}

export function buildPromotionPayload(values: PromotionDraftValues, hasEnglishContent: boolean) {
  const translations = hasEnglishContent
    ? {
        en: {
          title: values.enTitle.trim() || values.title.trim(),
          description: values.enDescription,
        },
      }
    : undefined;

  return {
    title: values.title.trim(),
    description: values.description,
    translations,
    photo: values.photo.trim(),
    fromDate: values.fromDate,
    toDate: values.toDate,
    discounts: values.discounts.map((discount) => ({ ...discount, operator: values.operator })),
  };
}

export function sortPromotionsByStartDesc(
  promotions: AdminPromotionDetail[],
): AdminPromotionDetail[] {
  return [...promotions].sort((a, b) => b.from - a.from);
}

function createPromotionTextFields() {
  const [locale, setLocale] = createSignal<AdminEditorLocale>("es");
  const [title, setTitle] = createSignal("");
  const [fromDate, setFromDate] = createSignal(todayIsoMadrid());
  const [toDate, setToDate] = createSignal(todayIsoMadrid());
  const [photo, setPhoto] = createSignal("");
  const [description, setDescription] = createSignal("");
  const [enTitle, setEnTitle] = createSignal("");
  const [enDescription, setEnDescription] = createSignal("");

  const hasEnglishContent = createMemo(() => Boolean(enTitle().trim() || enDescription().trim()));

  const applyValues = (values: PromotionDraftValues) => {
    setLocale("es");
    setTitle(values.title);
    setFromDate(values.fromDate);
    setToDate(values.toDate);
    setPhoto(values.photo);
    setDescription(values.description);
    setEnTitle(values.enTitle);
    setEnDescription(values.enDescription);
  };

  return {
    locale,
    setLocale,
    title,
    setTitle,
    fromDate,
    setFromDate,
    toDate,
    setToDate,
    photo,
    setPhoto,
    description,
    setDescription,
    enTitle,
    setEnTitle,
    enDescription,
    setEnDescription,
    hasEnglishContent,
    applyValues,
  };
}

function createPromotionDiscountFields() {
  const [operator, setOperator] = createSignal<PromotionOperator>("and");
  const [discounts, setDiscounts] = createSignal<PromotionDiscountRule[]>([]);
  const [targetSearch, setTargetSearch] = createSignal("");

  const handleOperatorChange = (nextOp: PromotionOperator) => {
    setOperator(nextOp);
    setDiscounts((prev) => prev.map((discount) => ({ ...discount, operator: nextOp })));
  };

  const addDiscountTarget = (id: string) => {
    setDiscounts((prev) =>
      prev.some((discount) => discount.id === id)
        ? prev
        : [...prev, { id, quantity: 1, multiplier: 1, operator: operator() }],
    );
    setTargetSearch("");
  };

  const updateDiscountMultiplier = (id: string, percentValue: number) => {
    const safe = Number.isFinite(percentValue) ? Math.min(10, Math.max(0, percentValue) / 100) : 1;
    setDiscounts((prev) =>
      prev.map((discount) => (discount.id === id ? { ...discount, multiplier: safe } : discount)),
    );
  };

  const updateDiscountPrice = (id: string, discountedPrice: number, basePrice: number) => {
    const multiplier = computeMultiplierFromDiscountedPrice(basePrice, discountedPrice);
    setDiscounts((prev) =>
      prev.map((discount) => (discount.id === id ? { ...discount, multiplier } : discount)),
    );
  };

  const updateDiscountQty = (id: string, delta: number) => {
    setDiscounts((prev) =>
      prev.map((discount) =>
        discount.id === id
          ? { ...discount, quantity: Math.max(1, discount.quantity + delta) }
          : discount,
      ),
    );
  };

  const removeDiscount = (id: string) => {
    setDiscounts((prev) => prev.filter((discount) => discount.id !== id));
  };

  const applyValues = (values: PromotionDraftValues) => {
    setOperator(values.operator);
    setDiscounts(values.discounts);
    setTargetSearch("");
  };

  return {
    operator,
    discounts,
    targetSearch,
    setTargetSearch,
    handleOperatorChange,
    addDiscountTarget,
    updateDiscountMultiplier,
    updateDiscountPrice,
    updateDiscountQty,
    removeDiscount,
    applyValues,
  };
}

export function createPromotionDraft() {
  const text = createPromotionTextFields();
  const discount = createPromotionDiscountFields();

  const readValues = (): PromotionDraftValues => ({
    title: text.title(),
    fromDate: text.fromDate(),
    toDate: text.toDate(),
    operator: discount.operator(),
    discounts: discount.discounts(),
    photo: text.photo(),
    description: text.description(),
    enTitle: text.enTitle(),
    enDescription: text.enDescription(),
  });

  const applyFromPromotion = (promo: AdminPromotionDetail | null) => {
    const values = readPromotionDraftValues(promo);
    text.applyValues(values);
    discount.applyValues(values);
  };

  return {
    text,
    discount,
    applyFromPromotion,
    serialize: () => JSON.stringify(readValues()),
    toPayload: () => buildPromotionPayload(readValues(), text.hasEnglishContent()),
  };
}

export type PromotionDraft = ReturnType<typeof createPromotionDraft>;
