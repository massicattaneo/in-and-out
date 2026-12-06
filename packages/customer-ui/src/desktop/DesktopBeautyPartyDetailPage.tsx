import type { PublicBeautyParty } from "@in-and-out/domain";
import { useParams } from "@solidjs/router";
import { createEffect, createMemo, createSignal, For, Show, Suspense } from "solid-js";
import { useCustomerPlatform } from "../CustomerHomePage";
import { useBeautyParties } from "./beautyPartiesStore";
import { BeautyPartyCard } from "./BeautyPartyCard";
import {
  extractBeautyPartyInclusions,
  findBeautyPartyBySlug,
  getBeautyPartiesBasePath,
  getBeautyPartyHref,
  getLocalizedBeautyPartyDescription,
  getLocalizedBeautyPartyTitle,
  resolveBeautyPartyImage,
} from "./beautyPartyHelpers";
import { useCart } from "./cartStore";
import { COPY, useLocale } from "./i18n";
import { SeoHead } from "./seo";
import { formatEuroPrice, formatTreatmentDescription, getLocaleBasePath } from "./treatmentHelpers";

export interface DesktopBeautyPartyDetailPageProps {
  partySlug?: string;
  beautyParties?: PublicBeautyParty[];
  onBookParty?: (partyId: string) => void;
}

const DEFAULT_BEAUTY_PARTY_IMAGE = "/assets/images/beauty-party.jpg";

function DesktopBeautyPartyDetailPageContent(props: DesktopBeautyPartyDetailPageProps) {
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
    if (!current) return [];
    return parties().filter((item) => item.id !== current.id);
  });

  const displayTitle = () => {
    const current = party();
    return current ? getLocalizedBeautyPartyTitle(current, locale()) : "";
  };

  const inclusions = () => {
    const current = party();
    if (!current) return [];
    return extractBeautyPartyInclusions(getLocalizedBeautyPartyDescription(current, locale()));
  };

  const cleanDescription = () => {
    const current = party();
    if (!current) return "";
    return formatTreatmentDescription(getLocalizedBeautyPartyDescription(current, locale()));
  };

  const seoDescription = () => {
    const current = party();
    if (!current) return t(COPY.partiesPage.seoDesc);
    const list = inclusions();
    if (list.length > 0) {
      const joined = list.join(" · ");
      const prefix =
        locale() === "en"
          ? `${displayTitle()} (${formatEuroPrice(current.price)} / guest): `
          : `${displayTitle()} (${formatEuroPrice(current.price)} / persona): `;
      const full = `${prefix}${joined}`;
      return full.length > 160 ? `${full.slice(0, 157).trimEnd()}...` : full;
    }
    const cleaned = cleanDescription();
    return cleaned.length > 160 ? `${cleaned.slice(0, 157).trimEnd()}...` : cleaned;
  };

  const canonicalPath = () => {
    const current = party();
    if (!current) return `${getBeautyPartiesBasePath(locale())}/${partySlug()}`;
    return getBeautyPartyHref(current, parties(), locale());
  };

  const resolvedSrc = () => {
    const current = party();
    return current
      ? resolveBeautyPartyImage(current, platform().apiBaseUrl)
      : DEFAULT_BEAUTY_PARTY_IMAGE;
  };
  const [imgSrc, setImgSrc] = createSignal(resolvedSrc());
  createEffect(() => {
    setImgSrc(resolvedSrc());
  });

  const isInCart = () => {
    const current = party();
    if (!current) return false;
    return items().some((item) => item.id === current.id);
  };

  const handleAddToCart = () => {
    const current = party();
    if (!current) return;
    const countEs = extractBeautyPartyInclusions(
      getLocalizedBeautyPartyDescription(current, "es"),
    ).length;
    const countEn = extractBeautyPartyInclusions(
      getLocalizedBeautyPartyDescription(current, "en"),
    ).length;
    addItem({
      id: current.id,
      kind: "beautyParty",
      title: { es: current.title, en: getLocalizedBeautyPartyTitle(current, "en") },
      subtitle: {
        es: `Beauty Party · ${countEs} ${countEs === 1 ? COPY.partiesPage.includedSingle.es : COPY.partiesPage.includedPlural.es}`,
        en: `Beauty Party · ${countEn} ${countEn === 1 ? COPY.partiesPage.includedSingle.en : COPY.partiesPage.includedPlural.en}`,
      },
      price: current.price,
      image: imgSrc(),
    });
  };

  const jsonLd = createMemo(() => {
    const current = party();
    if (!current) return undefined;
    return {
      "@context": "https://schema.org",
      "@type": "Service",
      name: displayTitle(),
      serviceType: "Beauty Party",
      description: seoDescription(),
      image: resolvedSrc(),
      areaServed: {
        "@type": "City",
        name: "Málaga",
      },
      provider: {
        "@type": "BeautySalon",
        name: "In&Out Belleza",
      },
      offers: {
        "@type": "Offer",
        price: current.price,
        priceCurrency: "EUR",
        availability: "https://schema.org/InStock",
      },
    };
  });

  return (
    <>
      <Show when={party()}>
        {(current) => (
          <SeoHead
            title={`${displayTitle()} · Beauty Parties | In&Out Belleza Málaga`}
            description={seoDescription()}
            canonicalPath={canonicalPath()}
            alternates={{
              es: getBeautyPartyHref(current(), parties(), "es"),
              en: getBeautyPartyHref(current(), parties(), "en"),
            }}
            image={resolvedSrc()}
            ogType="product"
            jsonLd={jsonLd()}
          />
        )}
      </Show>

      <section class="relative overflow-hidden bg-[#111111] py-10 text-white md:py-12">
        <div
          class="pointer-events-none absolute -top-24 -right-24 h-80 w-80 rounded-full bg-[#feaeff]/18 blur-3xl"
          aria-hidden="true"
        />
        <div class="relative mx-auto max-w-7xl px-6 xl:px-8">
          <nav
            aria-label="Breadcrumb"
            class="flex flex-wrap items-center gap-2 text-xs text-stone-400"
          >
            <a href={getLocaleBasePath(locale())} class="transition-colors hover:text-white">
              {t(COPY.categories.homeBreadcrumb)}
            </a>
            <span aria-hidden="true">/</span>
            <a href={getBeautyPartiesBasePath(locale())} class="transition-colors hover:text-white">
              Beauty Parties
            </a>
            <Show when={party()}>
              <>
                <span aria-hidden="true">/</span>
                <span class="text-[#d3ff00]">{displayTitle()}</span>
              </>
            </Show>
          </nav>
        </div>
      </section>

      <section class="mx-auto max-w-7xl px-6 py-12 xl:px-8">
        <Show
          when={!hasError()}
          fallback={
            <div class="rounded-3xl border border-black/8 bg-white p-10 text-center">
              <p class="text-sm text-[#7d7d7d]">{t(COPY.partiesPage.error)}</p>
              <button
                type="button"
                onClick={() => beautyPartiesStore.refetch()}
                class="mt-4 cursor-pointer rounded-xl bg-[#111111] px-4 py-2 text-xs font-semibold text-white hover:bg-[#56ab29]"
              >
                {t(COPY.partiesPage.retry)}
              </button>
            </div>
          }
        >
          <Show
            when={!isLoading() || parties().length > 0}
            fallback={
              <div class="rounded-3xl border border-black/8 bg-white p-10 text-center text-sm text-[#7d7d7d]">
                {t(COPY.partiesPage.loading)}
              </div>
            }
          >
            <Show
              when={party()}
              fallback={
                <div class="rounded-3xl border border-black/8 bg-white p-10 text-center">
                  <h1 class="font-display text-2xl font-bold text-[#111111] uppercase">
                    {t(COPY.partiesPage.notFoundTitle)}
                  </h1>
                  <p class="mt-2 text-sm text-[#7d7d7d]">{t(COPY.partiesPage.notFoundDesc)}</p>
                  <div class="mt-6 flex justify-center">
                    <a
                      href={getBeautyPartiesBasePath(locale())}
                      class="inline-flex items-center gap-2 rounded-xl bg-[#111111] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#56ab29]"
                    >
                      <span aria-hidden="true">←</span>
                      <span>{t(COPY.partiesPage.backToParties)}</span>
                    </a>
                  </div>
                </div>
              }
            >
              {(current) => (
                <>
                  <article class="grid grid-cols-1 gap-8 overflow-hidden rounded-3xl border border-black/8 bg-white p-6 shadow-xs md:p-10 lg:grid-cols-12">
                    <div class="relative overflow-hidden rounded-2xl bg-[#111111] lg:col-span-5">
                      <img
                        src={imgSrc()}
                        alt={displayTitle()}
                        onError={() => {
                          if (imgSrc() !== DEFAULT_BEAUTY_PARTY_IMAGE) {
                            setImgSrc(DEFAULT_BEAUTY_PARTY_IMAGE);
                          }
                        }}
                        class="aspect-[4/3] h-full w-full object-cover"
                      />
                      <div class="absolute top-4 left-4 flex flex-wrap gap-2">
                        <span class="rounded-full bg-[#feaeff] px-3 py-1 text-xs font-bold text-[#111111]">
                          Beauty Party
                        </span>
                      </div>
                    </div>

                    <div class="flex flex-col justify-between lg:col-span-7">
                      <div>
                        <a
                          href={getBeautyPartiesBasePath(locale())}
                          class="inline-flex items-center gap-1.5 text-xs font-semibold text-[#36671b] transition-colors hover:text-[#111111]"
                        >
                          <span aria-hidden="true">←</span>
                          <span>Beauty Parties</span>
                        </a>

                        <h1 class="font-display mt-3 text-3xl font-bold tracking-tight text-[#111111] uppercase md:text-5xl">
                          {displayTitle()}
                        </h1>

                        <p class="mt-4 text-sm leading-relaxed text-[#555555] md:text-base">
                          {t(COPY.partiesPage.detailIntro)}
                        </p>

                        <Show when={inclusions().length > 0}>
                          <div class="mt-6 rounded-2xl border border-black/8 bg-[#f7f7f6] p-5">
                            <h2 class="text-xs font-bold tracking-wider text-[#36671b] uppercase">
                              {t(COPY.partiesPage.includesDetailTitle)}
                            </h2>
                            <ul class="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                              <For each={inclusions()}>
                                {(item) => (
                                  <li class="flex items-start gap-2.5 text-sm text-[#111111]">
                                    <span
                                      class="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#56ab29]"
                                      aria-hidden="true"
                                    />
                                    <span class="leading-snug font-medium">{item}</span>
                                  </li>
                                )}
                              </For>
                            </ul>
                          </div>
                        </Show>

                        <dl class="mt-6 grid grid-cols-1 gap-4 rounded-2xl border border-black/8 bg-[#f7f7f6] p-5 sm:grid-cols-3">
                          <div>
                            <dt class="text-[11px] font-semibold tracking-wider text-[#7d7d7d] uppercase">
                              {t(COPY.partiesPage.pricePerGuestLabel)}
                            </dt>
                            <dd class="mt-1 text-sm font-bold text-[#111111] tabular-nums">
                              {formatEuroPrice(current().price)}
                            </dd>
                          </div>
                          <div>
                            <dt class="text-[11px] font-semibold tracking-wider text-[#7d7d7d] uppercase">
                              {t(COPY.partiesPage.formatLabel)}
                            </dt>
                            <dd class="mt-1 text-sm font-bold text-[#111111]">
                              {t(COPY.partiesPage.formatValue)}
                            </dd>
                          </div>
                          <div>
                            <dt class="text-[11px] font-semibold tracking-wider text-[#7d7d7d] uppercase">
                              {t(COPY.categories.studiosLabel)}
                            </dt>
                            <dd class="mt-1 text-sm font-bold text-[#111111]">
                              {t(COPY.categories.studiosAvailableList)}
                            </dd>
                          </div>
                        </dl>
                      </div>

                      <div class="mt-8 flex flex-col justify-between gap-4 border-t border-stone-200 pt-6 sm:flex-row sm:items-center">
                        <div>
                          <div class="flex items-baseline gap-2">
                            <span class="font-display text-3xl font-bold text-[#111111] tabular-nums md:text-4xl">
                              {formatEuroPrice(current().price)}
                            </span>
                            <span class="text-xs font-medium text-[#7d7d7d]">
                              / {t(COPY.partiesPage.perGuestShort)}
                            </span>
                          </div>
                          <p class="mt-1 text-xs text-[#7d7d7d]">{t(COPY.partiesPage.groupNote)}</p>
                        </div>

                        <div class="flex flex-wrap items-center gap-3">
                          <Show
                            when={props.onBookParty}
                            fallback={
                              <a
                                href={`${getLocaleBasePath(locale())}#centers`}
                                class="rounded-xl border border-black/15 bg-white px-5 py-3 text-sm font-semibold text-[#111111] transition-colors hover:bg-[#eeeeee]"
                              >
                                {t(COPY.partiesPage.requestEvent)}
                              </a>
                            }
                          >
                            {(handler) => (
                              <button
                                type="button"
                                onClick={() => handler()(current().id)}
                                class="cursor-pointer rounded-xl border border-black/15 bg-white px-5 py-3 text-sm font-semibold text-[#111111] transition-colors hover:bg-[#eeeeee]"
                              >
                                {t(COPY.partiesPage.requestEvent)}
                              </button>
                            )}
                          </Show>

                          <button
                            type="button"
                            onClick={handleAddToCart}
                            class={`cursor-pointer rounded-xl px-6 py-3 text-sm font-semibold transition-colors ${
                              isInCart()
                                ? "bg-[#d3edc4] text-[#36671b]"
                                : "bg-[#56ab29] text-white hover:bg-[#36671b]"
                            }`}
                          >
                            {isInCart() ? t(COPY.partiesPage.added) : t(COPY.partiesPage.addToCart)}
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>

                  <Show when={otherParties().length > 0}>
                    <div class="mt-14">
                      <div class="flex flex-col justify-between gap-2 md:flex-row md:items-end">
                        <div>
                          <p class="text-xs font-semibold tracking-[0.2em] text-[#36671b] uppercase">
                            {t(COPY.partiesPage.relatedEyebrow)}
                          </p>
                          <h2 class="font-display mt-2 text-2xl font-bold tracking-tight text-[#111111] uppercase md:text-3xl">
                            {t(COPY.partiesPage.relatedTitle)}
                          </h2>
                        </div>
                        <a
                          href={getBeautyPartiesBasePath(locale())}
                          class="text-sm font-semibold text-[#111111] underline decoration-[#56ab29] decoration-2 underline-offset-4 hover:text-[#36671b]"
                        >
                          {t(COPY.partiesPage.viewAll)} →
                        </a>
                      </div>

                      <div class="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
                        <For each={otherParties()}>
                          {(other) => <BeautyPartyCard party={other} allParties={parties()} />}
                        </For>
                      </div>
                    </div>
                  </Show>
                </>
              )}
            </Show>
          </Show>
        </Show>
      </section>
    </>
  );
}

function RoutedBeautyPartyDetailPageContent(
  props: Omit<DesktopBeautyPartyDetailPageProps, "partySlug">,
) {
  const params = useParams<{ partySlug: string }>();
  return (
    <DesktopBeautyPartyDetailPageContent
      partySlug={params.partySlug ?? ""}
      beautyParties={props.beautyParties}
      onBookParty={props.onBookParty}
    />
  );
}

/** SEO-ready individual beauty party detail page displaying DB photo, included treatments, pricing, bag action, and Schema.org Service JSON-LD. */
export function DesktopBeautyPartyDetailPage(props: DesktopBeautyPartyDetailPageProps) {
  const { t } = useLocale();
  return (
    <div class="bg-[#eeeeee] text-[#111111]">
      <Suspense
        fallback={
          <div class="mx-auto max-w-7xl px-6 py-16 text-center text-sm text-[#7d7d7d] xl:px-8">
            {t(COPY.partiesPage.loading)}
          </div>
        }
      >
        <Show
          when={props.partySlug !== undefined}
          fallback={
            <RoutedBeautyPartyDetailPageContent
              beautyParties={props.beautyParties}
              onBookParty={props.onBookParty}
            />
          }
        >
          <DesktopBeautyPartyDetailPageContent
            partySlug={props.partySlug}
            beautyParties={props.beautyParties}
            onBookParty={props.onBookParty}
          />
        </Show>
      </Suspense>
    </div>
  );
}
