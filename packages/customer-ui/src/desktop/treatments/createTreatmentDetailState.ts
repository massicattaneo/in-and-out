import type { PublicTreatment } from "@in-and-out/domain";
import { createMemo, type Accessor } from "solid-js";
import { treatmentToCartItem } from "../cartHelpers";
import { useCart } from "../cartStore";
import { useCenters } from "../centersStore";
import { COPY, useLocale, type Locale, type LocalizedText } from "../i18n";
import {
  findCategoryBySlug,
  findTreatmentBySlugs,
  formatTreatmentDescription,
  getLocalizedTreatmentDescription,
  getLocalizedTreatmentTitle,
  getLocalizedTreatmentType,
  getTreatmentHref,
  getTreatmentsBasePath,
  type TreatmentTypeTab,
} from "../treatmentHelpers";
import { useTreatments } from "../treatmentsStore";
import {
  buildTreatmentSeoDescription,
  buildTreatmentSeoTitle,
  buildTreatmentServiceJsonLd,
} from "./treatmentDetailSeo";

export interface TreatmentDetailStateSourceProps {
  categorySlug?: string;
  treatmentSlug?: string;
  treatments?: PublicTreatment[];
}

function createTreatmentCopyMemos(params: {
  treatment: Accessor<PublicTreatment | undefined>;
  category: Accessor<TreatmentTypeTab | undefined>;
  locale: Accessor<Locale>;
}) {
  const displayTitle = () => {
    const current = params.treatment();
    return current ? getLocalizedTreatmentTitle(current, params.locale()) : "";
  };

  const displayType = () => {
    const current = params.treatment();
    return current
      ? getLocalizedTreatmentType(current, params.locale())
      : (params.category()?.displayType ?? "");
  };

  const cleanDescription = () => {
    const current = params.treatment();
    if (!current) return "";
    return formatTreatmentDescription(getLocalizedTreatmentDescription(current, params.locale()));
  };

  const effectivePrice = () => {
    const current = params.treatment();
    if (!current) return 0;
    return current.promoPrice ?? current.price;
  };

  return { displayTitle, displayType, cleanDescription, effectivePrice };
}

function createTreatmentSeoMemos(params: {
  treatment: Accessor<PublicTreatment | undefined>;
  treatments: Accessor<PublicTreatment[]>;
  categorySlug: Accessor<string>;
  treatmentSlug: Accessor<string>;
  displayTitle: Accessor<string>;
  displayType: Accessor<string>;
  cleanDescription: Accessor<string>;
  effectivePrice: Accessor<number>;
  locale: Accessor<Locale>;
  centers: Accessor<import("@in-and-out/domain").PublicCenter[]>;
  t: (text: LocalizedText) => string;
}) {
  const seoTitle = () => {
    const current = params.treatment();
    if (!current) return params.t(COPY.categories.seoMenuTitle);
    return buildTreatmentSeoTitle({
      title: params.displayTitle(),
      effectivePrice: params.effectivePrice(),
      locale: params.locale(),
    });
  };

  const seoDescription = () => {
    const current = params.treatment();
    if (!current) return params.t(COPY.categories.menuSubtitle);
    return buildTreatmentSeoDescription({
      treatment: current,
      cleanDescription: params.cleanDescription(),
      title: params.displayTitle(),
      type: params.displayType(),
      effectivePrice: params.effectivePrice(),
      locale: params.locale(),
    });
  };

  const canonicalPath = () => {
    const current = params.treatment();
    if (!current) {
      return `${getTreatmentsBasePath(params.locale())}/${params.categorySlug()}/${params.treatmentSlug()}`;
    }
    return getTreatmentHref(current, params.treatments(), params.locale());
  };

  const jsonLd = createMemo(() => {
    const current = params.treatment();
    if (!current) return undefined;
    return buildTreatmentServiceJsonLd({
      treatment: current,
      title: params.displayTitle(),
      serviceType: params.displayType(),
      description: seoDescription(),
      effectivePrice: params.effectivePrice(),
      canonicalPath: canonicalPath(),
      locale: params.locale(),
      centers: params.centers(),
    });
  });

  return { seoTitle, seoDescription, canonicalPath, jsonLd };
}

export function createTreatmentDetailState(props: TreatmentDetailStateSourceProps) {
  const { locale, t } = useLocale();
  const { addItem, items } = useCart();
  const { centers } = useCenters();
  const treatmentsStore = useTreatments();

  const treatments = () => props.treatments ?? treatmentsStore.treatments();
  const isLoading = () => (props.treatments ? false : treatmentsStore.loading());
  const hasError = () => (props.treatments ? false : Boolean(treatmentsStore.error()));
  const categorySlug = () => props.categorySlug ?? "";
  const treatmentSlug = () => props.treatmentSlug ?? "";

  const treatment = createMemo(() =>
    findTreatmentBySlugs(treatments(), categorySlug(), treatmentSlug(), locale()),
  );
  const category = createMemo(() => findCategoryBySlug(treatments(), categorySlug(), locale()));

  const relatedTreatments = createMemo(() => {
    const current = treatment();
    if (!current) return [];
    return treatments()
      .filter((tr) => tr.type === current.type && tr.id !== current.id)
      .slice(0, 3);
  });

  const copyState = createTreatmentCopyMemos({ treatment, category, locale });
  const seoState = createTreatmentSeoMemos({
    treatment,
    treatments,
    categorySlug,
    treatmentSlug,
    ...copyState,
    locale,
    centers,
    t,
  });

  const isInCart = () => {
    const current = treatment();
    if (!current) return false;
    return items().some((item) => item.id === current.id);
  };

  const handleAddToCart = () => {
    const current = treatment();
    if (!current) return;
    addItem(treatmentToCartItem(current));
  };

  return {
    treatments,
    isLoading,
    hasError,
    refetch: () => treatmentsStore.refetch(),
    treatment,
    category,
    relatedTreatments,
    ...copyState,
    ...seoState,
    isInCart,
    handleAddToCart,
  };
}

export type TreatmentDetailState = ReturnType<typeof createTreatmentDetailState>;
