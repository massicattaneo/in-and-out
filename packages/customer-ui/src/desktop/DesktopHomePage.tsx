import { stripTrailingSlashes } from "@in-and-out/domain";
import { Button, InOutLogo } from "@in-and-out/ui";
import { RouterContext } from "@solidjs/router";
import { createEffect, createSignal, For, Show, Suspense, useContext } from "solid-js";
import { useCustomerPlatform } from "../CustomerHomePage";
import { useBeautyParties } from "./beautyPartiesStore";
import {
  getBeautyPartiesBasePath,
  getBeautyPartyHref,
  getLocalizedBeautyPartyTitle,
} from "./beautyPartyHelpers";
import { useCart } from "./cartStore";
import {
  getCenterNextOpeningLabel,
  getCenterSectionHref,
  getCenterTodayHours,
  isCenterOpenToday,
} from "./centerHelpers";
import { useCenters } from "./centersStore";
import { DesktopCentersSection } from "./DesktopCentersSection";
import { DesktopGallerySection } from "./DesktopGallerySection";
import { DesktopHighlightsSection } from "./DesktopHighlightsSection";
import { DesktopTreatmentsSection } from "./DesktopTreatmentsSection";
import { COPY, useLocale } from "./i18n";
import { PARTNER_BRANDS, SHOP_PRODUCTS } from "./mockCatalog";
import { ProductCard } from "./ProductCard";
import { getProductsBasePath } from "./productHelpers";
import { useProducts } from "./productsStore";
import { SeoHead } from "./seo";
import {
  formatEuroPrice,
  getBookingHref,
  getCommentsBasePath,
  getGiftBasePath,
  getLocaleBasePath,
  getLocalizedTreatmentTitle,
  getTreatmentHref,
  getTreatmentsBasePath,
  navigateInternalUrl,
} from "./treatmentHelpers";
import { useTreatments } from "./treatmentsStore";

export interface DesktopHomePageProps {
  onBookClick?: (context?: string) => void;
  onGiftClick?: () => void;
}

interface MosaicTileItem {
  src: string;
  fallback: string;
  alt: string;
  href?: string;
}

const MOSAIC_FALLBACK_IMAGES = [
  { fallback: "/assets/images/beauty-party.jpg", alt: "In&Out Beauty Parties Málaga" },
  { fallback: "/assets/images/treatment-facial.jpg", alt: "Facial cabin" },
  { fallback: "/assets/images/treatment-indiba.jpg", alt: "Indiba suite" },
] as const;

function resolveDbPhotoUrl(rawPhoto: string, apiBaseUrl?: string): string | null {
  const photo = rawPhoto.trim();
  if (!photo) return null;
  if (photo.startsWith("http://") || photo.startsWith("https://") || photo.startsWith("/assets/")) {
    return photo;
  }
  if (
    photo.startsWith("/google/drive/") ||
    photo.startsWith("/uploads/") ||
    photo.startsWith("/wp-uploads/")
  ) {
    const base = apiBaseUrl ? stripTrailingSlashes(apiBaseUrl.trim()) : undefined;
    return base ? `${base}${photo}` : photo;
  }
  return null;
}

function MosaicTile(props: { item: MosaicTileItem; containerClass: string; aspectClass: string }) {
  const [errored, setErrored] = createSignal(false);

  createEffect(() => {
    void props.item.src;
    setErrored(false);
  });

  const img = () => (
    <img
      src={errored() ? props.item.fallback : props.item.src}
      alt={props.item.alt}
      loading="lazy"
      decoding="async"
      onError={() => {
        if (!errored() && props.item.src !== props.item.fallback) {
          setErrored(true);
        }
      }}
      class={`card-photo-zoom w-full object-cover ${props.aspectClass}`}
    />
  );

  return (
    <Show
      when={props.item.href}
      fallback={
        <div class={`group overflow-hidden rounded-3xl ${props.containerClass}`}>{img()}</div>
      }
    >
      {(href) => (
        <a href={href()} class={`group block overflow-hidden rounded-3xl ${props.containerClass}`}>
          {img()}
        </a>
      )}
    </Show>
  );
}

/** Editorial desktop web home page tailored for widescreen viewports (distinct from mobile UI). */
export function DesktopHomePage(props: DesktopHomePageProps) {
  const { locale, t } = useLocale();
  const platform = useCustomerPlatform();
  const { addItem, items } = useCart();
  const { centers, selectedCenterId, selectCenter } = useCenters();
  const productsStore = useProducts();
  const beautyPartiesStore = useBeautyParties();
  const treatmentsStore = useTreatments();
  const router = useContext(RouterContext);

  const handleBookClick = (context?: string) => {
    if (props.onBookClick) {
      props.onBookClick(context);
      return;
    }
    const isTreatment = Boolean(context?.startsWith("TRT-"));
    const isCenter = Boolean(context && centers().some((c) => c.id === context));
    navigateInternalUrl(
      router,
      getBookingHref(locale(), {
        treatmentIds: isTreatment && context ? [context] : undefined,
        centerId: isCenter ? context : selectedCenterId(),
      }),
    );
  };

  const liveShowcaseProducts = () => {
    const best = productsStore.bestSellers();
    if (best.length > 0) return best.slice(0, 4);
    return productsStore.products().slice(0, 4);
  };

  const isInCart = (id: string) => items().some((item) => item.id === id);

  const getBeautyMosaicSlots = (): [MosaicTileItem, MosaicTileItem, MosaicTileItem] => {
    const apiBaseUrl = platform().apiBaseUrl;
    const activeLocale = locale();
    const seen = new Set<string>();
    const result: MosaicTileItem[] = [];

    const parties = beautyPartiesStore.beautyParties();
    for (const party of parties) {
      if (result.length >= 3) break;
      const resolved = resolveDbPhotoUrl(party.photo, apiBaseUrl);
      if (!resolved || seen.has(resolved)) continue;
      seen.add(resolved);
      result.push({
        src: resolved,
        fallback: MOSAIC_FALLBACK_IMAGES[result.length]!.fallback,
        alt: getLocalizedBeautyPartyTitle(party, activeLocale),
        href: getBeautyPartyHref(party, parties, activeLocale),
      });
    }

    if (result.length < 3) {
      const treatments = treatmentsStore.treatments();
      for (const tr of treatments) {
        if (result.length >= 3) break;
        const resolved = resolveDbPhotoUrl(tr.photo, apiBaseUrl);
        if (!resolved || seen.has(resolved)) continue;
        seen.add(resolved);
        result.push({
          src: resolved,
          fallback: MOSAIC_FALLBACK_IMAGES[result.length]!.fallback,
          alt: getLocalizedTreatmentTitle(tr, activeLocale),
          href: getTreatmentHref(tr, treatments, activeLocale),
        });
      }
    }

    while (result.length < 3) {
      const fb = MOSAIC_FALLBACK_IMAGES[result.length]!;
      result.push({ src: fb.fallback, fallback: fb.fallback, alt: fb.alt });
    }

    return [result[0]!, result[1]!, result[2]!];
  };

  return (
    <div class="bg-[#eeeeee] text-[#111111]">
      <SeoHead
        title={t(COPY.categories.seoHomeTitle)}
        description={t(COPY.categories.seoHomeDesc)}
        canonicalPath={getLocaleBasePath(locale())}
        alternates={{ es: "/es", en: "/en" }}
        image="/assets/images/hero-beauty.jpg"
      />
      {/* 1. HERO FULL-SCREEN EDITORIAL WITH OVERLAY & MANZANA */}
      <section class="relative flex min-h-[calc(100dvh-4.5rem)] flex-col justify-between overflow-hidden bg-[#111111] text-white">
        {/* Full-bleed background portrait */}
        <picture>
          <source srcset="/assets/images/hero-beauty.webp" type="image/webp" />
          <img
            src="/assets/images/hero-beauty.jpg"
            alt="In&Out Belleza Málaga — Rostro y piel luminosa"
            width="1376"
            height="768"
            fetchpriority="high"
            decoding="sync"
            class="animate-hero-zoom pointer-events-none absolute inset-0 h-full w-full object-cover object-[75%_20%]"
          />
        </picture>

        {/* Editorial gradient scrims for crisp contrast */}
        <div
          class="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#111111]/92 via-[#111111]/55 to-transparent"
          aria-hidden="true"
        />
        <div
          class="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#111111]/85 via-transparent to-[#111111]/25"
          aria-hidden="true"
        />

        {/* Subtle oversized brand manzana watermark on left */}
        <picture>
          <source srcset="/assets/images/manzana.webp" type="image/webp" />
          <img
            src="/assets/images/manzana.png"
            alt=""
            aria-hidden="true"
            width="451"
            height="519"
            decoding="async"
            class="pointer-events-none absolute top-1/2 -left-16 h-[440px] w-[440px] -translate-y-1/2 object-contain opacity-[0.09] blur-[1px] select-none"
          />
        </picture>

        {/* Main overlaid content */}
        <div class="relative z-10 mx-auto flex w-full max-w-[1440px] flex-1 items-center px-2 py-16 sm:px-6 xl:px-8">
          <div class="max-w-2xl">
            <div class="flex items-center gap-4">
              <div class="animate-float flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-white/15 bg-white/10 p-2.5 shadow-lg backdrop-blur-md">
                <picture class="h-full w-full">
                  <source srcset="/assets/images/manzana.webp" type="image/webp" />
                  <img
                    src="/assets/images/manzana.png"
                    alt="Manzana In&Out Belleza"
                    width="451"
                    height="519"
                    decoding="async"
                    class="h-full w-full object-contain drop-shadow-[0_4px_12px_rgba(86,171,41,0.45)]"
                  />
                </picture>
              </div>

              <a
                href={getCommentsBasePath(locale())}
                class="inline-flex items-center gap-2.5 rounded-full border border-white/15 bg-black/40 px-4 py-2 text-xs font-semibold text-stone-100 backdrop-blur-md transition-colors hover:border-[#d3ff00]/50 hover:text-white"
              >
                <span class="relative flex h-2 w-2">
                  <span class="animate-pulse-ring absolute inline-flex h-full w-full rounded-full bg-[#56ab29]" />
                  <span class="relative inline-flex h-2 w-2 rounded-full bg-[#56ab29]" />
                </span>
                <span>{t(COPY.hero.pill)}</span>
              </a>
            </div>

            <h1 class="font-display mt-7 text-5xl leading-[0.94] font-bold tracking-tight text-white uppercase sm:text-6xl xl:text-7xl">
              {t(COPY.hero.headlineLine1)}
              <br />
              <span class="text-[#d3ff00]">{t(COPY.hero.headlineLine2)}</span>
            </h1>

            <p class="mt-6 max-w-xl text-base leading-relaxed text-stone-200 md:text-lg">
              {t(COPY.hero.subtitle)}
            </p>

            <div class="mt-9 flex flex-wrap items-center gap-4">
              <Button variant="brand" class="px-7 py-3 text-sm" onClick={() => handleBookClick()}>
                {t(COPY.hero.ctaPrimary)}
              </Button>
              <a
                href={getTreatmentsBasePath(locale())}
                class="inline-flex min-h-11 items-center justify-center rounded-xl border border-white/30 bg-white/10 px-6 py-3 text-sm font-medium text-white backdrop-blur-md transition-colors hover:bg-white/20"
              >
                {t(COPY.hero.ctaSecondary)}
              </a>
            </div>
          </div>
        </div>

        {/* Bottom glass strip: Málaga studios from DB */}
        <Suspense>
          <Show when={centers().length > 0}>
            <div class="relative z-10 border-t border-white/15 bg-black/45 backdrop-blur-md">
              <div class="mx-auto grid max-w-[1440px] grid-cols-1 divide-y divide-white/10 px-2 sm:grid-cols-3 sm:divide-x sm:divide-y-0 sm:px-6 xl:px-8">
                <For each={centers()}>
                  {(center) => {
                    const todayHours = () => getCenterTodayHours(center, locale());
                    const openToday = () => isCenterOpenToday(center);
                    const nextOpening = () =>
                      openToday() === false ? getCenterNextOpeningLabel(center, locale()) : null;
                    return (
                      <a
                        href={getCenterSectionHref(center.id, locale())}
                        onClick={() => selectCenter(center.id, { syncUrl: true })}
                        class="group flex items-center justify-between gap-4 py-4 transition-colors hover:bg-white/5 sm:px-6 first:sm:pl-0 last:sm:pr-0"
                      >
                        <div>
                          <div class="flex items-center gap-2 text-xs font-bold tracking-wide text-white uppercase group-hover:text-[#d3ff00]">
                            <span
                              class={`h-1.5 w-1.5 rounded-full ${
                                openToday() === false ? "bg-stone-400" : "bg-[#56ab29]"
                              }`}
                            />
                            <span>{center.label}</span>
                          </div>
                          <div class="mt-0.5 text-xs text-stone-300">{center.address}</div>
                        </div>
                        <div class="shrink-0 text-right">
                          <div class="text-[11px] text-stone-400">
                            {todayHours() ? t(COPY.hero.todayHoursLabel) : t(COPY.centers.phone)}
                          </div>
                          <div
                            class={`font-display text-base leading-tight font-bold tabular-nums ${
                              openToday() === false ? "text-stone-300" : "text-[#d3ff00]"
                            }`}
                          >
                            {todayHours() ?? center.phone}
                          </div>
                          <Show when={nextOpening()}>
                            {(label) => (
                              <div class="text-[10px] leading-tight text-stone-400">{label()}</div>
                            )}
                          </Show>
                        </div>
                      </a>
                    );
                  }}
                </For>
              </div>
            </div>
          </Show>
        </Suspense>
      </section>

      {/* 2. BENTO PROMOTIONS & NEW ARRIVALS */}
      <DesktopHighlightsSection onBookClick={handleBookClick} />

      {/* 3. TREATMENT CATEGORIES & LIVE CATALOG */}
      <DesktopTreatmentsSection onBookTreatment={(id) => handleBookClick(id)} />

      {/* 4. REGALA BELLEZA SHOWCASE (50/50 DARK CONTRAST) */}
      <section id="gift" class="relative overflow-hidden bg-[#111111] py-20 text-[#eeeeee]">
        <div
          class="pointer-events-none absolute -top-24 -right-24 h-96 w-96 rounded-full bg-[#56ab29]/20 blur-3xl"
          aria-hidden="true"
        />
        <div
          class="pointer-events-none absolute -bottom-28 left-1/4 h-72 w-72 rounded-full bg-[#feaeff]/12 blur-3xl"
          aria-hidden="true"
        />

        <div class="relative mx-auto grid max-w-7xl grid-cols-1 items-center gap-12 px-2 sm:px-6 lg:grid-cols-12 xl:px-8">
          <div class="lg:col-span-6">
            <span class="inline-block rounded-full border border-[#feaeff]/30 bg-[#feaeff]/10 px-3.5 py-1 text-xs font-semibold tracking-wider text-[#feaeff] uppercase">
              {t(COPY.gift.eyebrow)}
            </span>
            <h2 class="font-display mt-5 text-4xl leading-none font-bold tracking-tight uppercase md:text-5xl">
              {t(COPY.gift.title)}
            </h2>
            <p class="mt-4 max-w-lg text-sm leading-relaxed text-stone-300 md:text-base">
              {t(COPY.gift.subtitle)}
            </p>
            <div class="mt-8 flex flex-wrap items-center gap-3.5">
              <Show
                when={props.onGiftClick}
                fallback={
                  <a
                    href={getGiftBasePath(locale())}
                    class="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#56ab29] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#36671b]"
                  >
                    {t(COPY.gift.ctaPrimary)}
                  </a>
                }
              >
                <Button variant="brand" onClick={() => props.onGiftClick?.()}>
                  {t(COPY.gift.ctaPrimary)}
                </Button>
              </Show>
            </div>
          </div>

          <div class="lg:col-span-6">
            <div class="group relative mx-auto max-w-lg rounded-3xl border border-white/15 bg-gradient-to-br from-stone-900 via-[#1a1a1a] to-black p-8 shadow-2xl transition-transform duration-500 hover:-translate-y-1.5">
              <div class="flex items-start justify-between">
                <InOutLogo tone="light" size="sm" />
                <span class="rounded-full bg-[#d3ff00] px-3 py-1 text-[10px] font-bold tracking-wider text-[#111111] uppercase">
                  80 €
                </span>
              </div>

              <div class="mt-10 border-t border-white/10 pt-6">
                <div class="text-[11px] font-semibold tracking-[0.2em] text-[#56ab29] uppercase">
                  {t(COPY.gift.previewLabel)}
                </div>
                <div class="mt-2 text-sm text-stone-400">
                  {t(COPY.gift.previewTo)}:{" "}
                  <span class="font-semibold text-white">{t(COPY.gift.previewSampleName)}</span>
                </div>
                <div class="font-display mt-1 text-xl font-bold text-white uppercase">
                  {t(COPY.gift.previewSampleTreatment)}
                </div>
              </div>

              <div class="mt-8 flex items-center justify-between text-xs text-stone-400">
                <span>{t(COPY.gift.validFor)}</span>
                <span class="font-mono text-stone-500">INOUT-MLG-2026</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 5. SHOP & BRANDS MARQUEE */}
      <section id="shop" class="py-20">
        <div class="mx-auto max-w-7xl px-2 sm:px-6 xl:px-8">
          <div class="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <p class="text-xs font-semibold tracking-[0.2em] text-[#36671b] uppercase">
                {t(COPY.shop.eyebrow)}
              </p>
              <h2 class="font-display mt-2 text-3xl font-bold tracking-tight uppercase md:text-4xl">
                {t(COPY.shop.title)}
              </h2>
            </div>
            <div class="flex flex-col items-start gap-2 md:items-end">
              <p class="max-w-md text-sm text-[#7d7d7d] md:text-right">{t(COPY.shop.subtitle)}</p>
              <a
                href={getProductsBasePath(locale())}
                class="text-sm font-semibold text-[#111111] underline decoration-[#56ab29] decoration-2 underline-offset-4 hover:text-[#36671b]"
              >
                {t(COPY.shop.viewAllCta)} →
              </a>
            </div>
          </div>
        </div>

        {/* Continuous CSS Marquee */}
        <div class="mt-10 overflow-hidden border-y border-black/8 bg-white py-5">
          <div class="animate-marquee items-center gap-12">
            <For each={[...PARTNER_BRANDS, ...PARTNER_BRANDS]}>
              {(brand) => (
                <span class="font-display text-xl font-bold tracking-wider text-stone-400 uppercase transition-colors hover:text-[#111111]">
                  {brand}
                </span>
              )}
            </For>
          </div>
        </div>

        <Suspense>
          <Show
            when={liveShowcaseProducts().length > 0}
            fallback={
              <div class="mx-auto mt-8 flex max-w-7xl snap-x snap-mandatory scroll-px-2 [scrollbar-width:none] gap-3 overflow-x-auto overscroll-x-contain px-2 pb-2 sm:mt-10 sm:grid sm:grid-cols-2 sm:gap-6 sm:overflow-visible sm:px-6 sm:pb-0 lg:grid-cols-4 xl:px-8 [&::-webkit-scrollbar]:hidden">
                <For each={SHOP_PRODUCTS}>
                  {(product) => (
                    <article class="group flex w-[78vw] max-w-[310px] shrink-0 snap-start flex-col overflow-hidden rounded-3xl border border-black/8 bg-white shadow-xs transition-shadow hover:shadow-md sm:w-auto sm:max-w-none sm:shrink">
                      <div class="relative aspect-square overflow-hidden bg-[#eeeeee]">
                        <img
                          src={product.image}
                          alt={t(product.title)}
                          loading="lazy"
                          decoding="async"
                          class="card-photo-zoom h-full w-full object-cover"
                        />
                        <Show when={product.badge}>
                          {(badge) => (
                            <span class="absolute top-3 left-3 rounded-full bg-[#111111] px-2.5 py-1 text-[10px] font-bold tracking-wider text-[#d3ff00] uppercase">
                              {t(badge())}
                            </span>
                          )}
                        </Show>
                      </div>

                      <div class="flex flex-1 flex-col justify-between p-5">
                        <div>
                          <div class="text-[11px] font-semibold tracking-wider text-[#36671b] uppercase">
                            {product.brand}
                          </div>
                          <h3 class="mt-1 text-base font-bold text-[#111111]">
                            {t(product.title)}
                          </h3>
                          <p class="mt-0.5 text-xs text-[#7d7d7d]">{t(product.subtitle)}</p>
                        </div>

                        <div class="mt-5 flex items-center justify-between border-t border-stone-100 pt-4">
                          <div class="flex items-baseline gap-2">
                            <span class="font-display text-xl font-bold text-[#111111] tabular-nums">
                              {formatEuroPrice(product.price)}
                            </span>
                            <Show when={product.originalPrice}>
                              {(orig) => (
                                <span class="text-xs text-[#7d7d7d] tabular-nums line-through">
                                  {formatEuroPrice(orig())}
                                </span>
                              )}
                            </Show>
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              addItem({
                                id: product.id,
                                kind: "product",
                                title: product.title,
                                subtitle: { es: product.brand, en: product.brand },
                                price: product.price,
                                image: product.image,
                              })
                            }
                            class={`cursor-pointer rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
                              isInCart(product.id)
                                ? "bg-[#d3edc4] text-[#36671b]"
                                : "bg-[#111111] text-white hover:bg-[#56ab29]"
                            }`}
                          >
                            {isInCart(product.id) ? t(COPY.shop.added) : t(COPY.shop.addToCart)}
                          </button>
                        </div>
                      </div>
                    </article>
                  )}
                </For>
              </div>
            }
          >
            <div class="mx-auto mt-8 flex max-w-7xl snap-x snap-mandatory scroll-px-2 [scrollbar-width:none] gap-3 overflow-x-auto overscroll-x-contain px-2 pb-2 sm:mt-10 sm:grid sm:grid-cols-2 sm:gap-6 sm:overflow-visible sm:px-6 sm:pb-0 lg:grid-cols-4 xl:px-8 [&::-webkit-scrollbar]:hidden">
              <For each={liveShowcaseProducts()}>
                {(product, index) => (
                  <div class="flex w-[78vw] max-w-[310px] shrink-0 snap-start sm:w-auto sm:max-w-none sm:shrink [&>*]:w-full">
                    <ProductCard product={product} rank={index() + 1} />
                  </div>
                )}
              </For>
            </div>
          </Show>
        </Suspense>
      </section>

      {/* 6. BEAUTY PARTIES & STUDIOS MOSAIC */}
      <section id="beauty-parties" class="bg-white py-20">
        <div class="mx-auto grid max-w-7xl grid-cols-1 items-center gap-12 px-2 sm:px-6 lg:grid-cols-12 xl:px-8">
          <div class="grid grid-cols-2 gap-4 lg:col-span-7">
            <Suspense
              fallback={
                <>
                  <MosaicTile
                    item={{
                      src: MOSAIC_FALLBACK_IMAGES[0].fallback,
                      fallback: MOSAIC_FALLBACK_IMAGES[0].fallback,
                      alt: MOSAIC_FALLBACK_IMAGES[0].alt,
                    }}
                    containerClass="col-span-2"
                    aspectClass="aspect-[16/9]"
                  />
                  <MosaicTile
                    item={{
                      src: MOSAIC_FALLBACK_IMAGES[1].fallback,
                      fallback: MOSAIC_FALLBACK_IMAGES[1].fallback,
                      alt: MOSAIC_FALLBACK_IMAGES[1].alt,
                    }}
                    containerClass=""
                    aspectClass="aspect-[4/3]"
                  />
                  <MosaicTile
                    item={{
                      src: MOSAIC_FALLBACK_IMAGES[2].fallback,
                      fallback: MOSAIC_FALLBACK_IMAGES[2].fallback,
                      alt: MOSAIC_FALLBACK_IMAGES[2].alt,
                    }}
                    containerClass=""
                    aspectClass="aspect-[4/3]"
                  />
                </>
              }
            >
              {(() => {
                const slots = () => getBeautyMosaicSlots();
                return (
                  <>
                    <MosaicTile
                      item={slots()[0]}
                      containerClass="col-span-2"
                      aspectClass="aspect-[16/9]"
                    />
                    <MosaicTile item={slots()[1]} containerClass="" aspectClass="aspect-[4/3]" />
                    <MosaicTile item={slots()[2]} containerClass="" aspectClass="aspect-[4/3]" />
                  </>
                );
              })()}
            </Suspense>
          </div>

          <div class="lg:col-span-5">
            <span class="inline-block rounded-full bg-[#feaeff]/35 px-3.5 py-1 text-xs font-semibold tracking-wider text-[#111111] uppercase">
              {t(COPY.parties.eyebrow)}
            </span>
            <h2 class="font-display mt-4 text-3xl leading-tight font-bold tracking-tight uppercase md:text-4xl">
              {t(COPY.parties.title)}
            </h2>
            <p class="mt-4 text-sm leading-relaxed text-[#7d7d7d] md:text-base">
              {t(COPY.parties.subtitle)}
            </p>
            <p class="mt-4 text-xs font-medium tracking-wider text-[#36671b] uppercase">
              {t(COPY.parties.galleryCaption)}
            </p>
            <Suspense>
              <Show when={beautyPartiesStore.beautyParties().length > 0}>
                <div class="mt-4 flex flex-wrap gap-2">
                  <For each={beautyPartiesStore.beautyParties()}>
                    {(party) => (
                      <a
                        href={getBeautyPartyHref(
                          party,
                          beautyPartiesStore.beautyParties(),
                          locale(),
                        )}
                        class="inline-flex items-center gap-1.5 rounded-full border border-black/10 bg-[#f7f7f6] px-3 py-1.5 text-xs font-semibold text-[#111111] transition-colors hover:border-[#56ab29] hover:bg-[#d3edc4]/45 hover:text-[#36671b]"
                      >
                        <span>{getLocalizedBeautyPartyTitle(party, locale())}</span>
                        <span class="text-[#36671b] tabular-nums">
                          · {formatEuroPrice(party.price)}
                        </span>
                      </a>
                    )}
                  </For>
                </div>
              </Show>
            </Suspense>
            <div class="mt-7">
              <a
                href={getBeautyPartiesBasePath(locale())}
                class="inline-flex items-center justify-center rounded-xl bg-[#111111] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#56ab29]"
              >
                {t(COPY.parties.cta)} →
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* 7. EDITORIAL PHOTO GALLERY SHOWCASE */}
      <DesktopGallerySection />

      {/* 8. 3 MÁLAGA CENTERS SWITCHER */}
      <DesktopCentersSection onBookCenter={(slug) => handleBookClick(slug)} />
    </div>
  );
}
