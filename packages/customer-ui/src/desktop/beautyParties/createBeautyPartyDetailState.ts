import type { PublicBeautyParty } from "@in-and-out/domain";
import { createEffect, createMemo, createSignal, type Accessor } from "solid-js";
import { useCustomerPlatform } from "../../CustomerHomePage";
import { useBeautyParties } from "../beautyPartiesStore";
import {
  extractBeautyPartyInclusions,
  findBeautyPartyBySlug,
  getBeautyPartiesBasePath,
  getBeautyPartyHref,
  getLocalizedBeautyPartyDescription,
  getLocalizedBeautyPartyTitle,
  resolveBeautyPartyImage,
} from "../beautyPartyHelpers";
import { beautyPartyToCartItem } from "../cartHelpers";
import { useCart } from "../cartStore";
import { COPY, useLocale, type Locale, type LocalizedText } from "../i18n";
import { formatTreatmentDescription } from "../treatmentHelpers";
import {
  buildBeautyPartySeoDescription,
  buildBeautyPartyServiceJsonLd,
  DEFAULT_BEAUTY_PARTY_IMAGE,
} from "./beautyPartyDetailSeo";

export interface BeautyPartyDetailStateSourceProps {
  partySlug?: string;
  beautyParties?: PublicBeautyParty[];
}

function createBeautyPartyImageState(params: {
  party: Accessor<PublicBeautyParty | undefined>;
  apiBaseUrl: Accessor<string | undefined>;
}) {
  const resolvedSrc = () => {
    const current = params.party();
    return current
      ? resolveBeautyPartyImage(current, params.apiBaseUrl())
      : DEFAULT_BEAUTY_PARTY_IMAGE;
  };
  const [imgSrc, setImgSrc] = createSignal(resolvedSrc());

  createEffect(() => {
    setImgSrc(resolvedSrc());
  });

  const handleImageError = () => {
    if (imgSrc() !== DEFAULT_BEAUTY_PARTY_IMAGE) {
      setImgSrc(DEFAULT_BEAUTY_PARTY_IMAGE);
    }
  };

  return { resolvedSrc, imgSrc, handleImageError };
}

function createBeautyPartyCopyMemos(params: {
  party: Accessor<PublicBeautyParty | undefined>;
  locale: Accessor<Locale>;
}) {
  const displayTitle = () => {
    const current = params.party();
    return current ? getLocalizedBeautyPartyTitle(current, params.locale()) : "";
  };
  const inclusions = () => {
    const current = params.party();
    return current
      ? extractBeautyPartyInclusions(getLocalizedBeautyPartyDescription(current, params.locale()))
      : [];
  };
  const cleanDescription = () => {
    const current = params.party();
    return current
      ? formatTreatmentDescription(getLocalizedBeautyPartyDescription(current, params.locale()))
      : "";
  };

  return { displayTitle, inclusions, cleanDescription };
}

function createBeautyPartySeoMemos(params: {
  party: Accessor<PublicBeautyParty | undefined>;
  parties: Accessor<PublicBeautyParty[]>;
  partySlug: Accessor<string>;
  displayTitle: Accessor<string>;
  inclusions: Accessor<string[]>;
  cleanDescription: Accessor<string>;
  resolvedSrc: Accessor<string>;
  locale: Accessor<Locale>;
  t: (text: LocalizedText) => string;
}) {
  const seoDescription = () => {
    const current = params.party();
    if (!current) return params.t(COPY.partiesPage.seoDesc);
    return buildBeautyPartySeoDescription({
      party: current,
      title: params.displayTitle(),
      inclusions: params.inclusions(),
      cleanDescription: params.cleanDescription(),
      locale: params.locale(),
    });
  };

  const canonicalPath = () => {
    const current = params.party();
    if (!current) return `${getBeautyPartiesBasePath(params.locale())}/${params.partySlug()}`;
    return getBeautyPartyHref(current, params.parties(), params.locale());
  };

  const jsonLd = createMemo(() => {
    const current = params.party();
    if (!current) return undefined;
    return buildBeautyPartyServiceJsonLd({
      party: current,
      title: params.displayTitle(),
      description: seoDescription(),
      image: params.resolvedSrc(),
    });
  });

  return { seoDescription, canonicalPath, jsonLd };
}

export function createBeautyPartyDetailState(props: BeautyPartyDetailStateSourceProps) {
  const { locale, t } = useLocale();
  const { addItem, items } = useCart();
  const beautyPartiesStore = useBeautyParties();
  const platform = useCustomerPlatform();

  const parties = () => props.beautyParties ?? beautyPartiesStore.beautyParties();
  const isLoading = () => (props.beautyParties ? false : beautyPartiesStore.loading());
  const hasError = () => (props.beautyParties ? false : Boolean(beautyPartiesStore.error()));
  const partySlug = () => props.partySlug ?? "";

  const party = createMemo(() => findBeautyPartyBySlug(parties(), partySlug(), locale()));
  const otherParties = createMemo(() => {
    const current = party();
    return current ? parties().filter((item) => item.id !== current.id) : [];
  });

  const copyState = createBeautyPartyCopyMemos({ party, locale });
  const imageState = createBeautyPartyImageState({
    party,
    apiBaseUrl: () => platform().apiBaseUrl,
  });
  const seoState = createBeautyPartySeoMemos({
    party,
    parties,
    partySlug,
    ...copyState,
    resolvedSrc: imageState.resolvedSrc,
    locale,
    t,
  });

  const isInCart = () => {
    const current = party();
    return current ? items().some((item) => item.id === current.id) : false;
  };
  const handleAddToCart = () => {
    const current = party();
    if (!current) return;
    addItem(beautyPartyToCartItem(current, platform().apiBaseUrl, imageState.imgSrc()));
  };

  return {
    parties,
    isLoading,
    hasError,
    refetch: () => beautyPartiesStore.refetch(),
    party,
    otherParties,
    displayTitle: copyState.displayTitle,
    inclusions: copyState.inclusions,
    ...imageState,
    ...seoState,
    isInCart,
    handleAddToCart,
  };
}

export type BeautyPartyDetailState = ReturnType<typeof createBeautyPartyDetailState>;
