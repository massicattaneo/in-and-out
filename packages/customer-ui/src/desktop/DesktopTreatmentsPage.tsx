import type { PublicTreatment } from "@in-and-out/domain";
import { RouterContext } from "@solidjs/router";
import { createMemo, createSignal, For, Show, Suspense, useContext } from "solid-js";
import { useCustomerPlatform } from "../CustomerHomePage";
import { treatmentToCartItem } from "./cartHelpers";
import { useCart } from "./cartStore";
import { useCenters } from "./centersStore";
import { getLocalizedItemPromotionTitle } from "./highlightHelpers";
import { COPY, useLocale } from "./i18n";
import { SeoHead } from "./seo";
import { TreatmentCard } from "./TreatmentCard";
import {
  formatEuroPrice,
  formatTreatmentDescription,
  getBookingHref,
  getCategoryHref,
  getLocaleBasePath,
  getLocalizedTreatmentDescription,
  getLocalizedTreatmentTitle,
  getLocalizedTreatmentType,
  getTreatmentFallbackImage,
  getTreatmentHref,
  getTreatmentTypeTabs,
  getTreatmentsBasePath,
  navigateInternalUrl,
  resolveTreatmentImage,
  type TreatmentTypeTab,
} from "./treatmentHelpers";
import { useTreatments } from "./treatmentsStore";

export interface DesktopTreatmentsPageProps {
  treatments?: PublicTreatment[];
  mostRequested?: PublicTreatment[];
  onBookTreatment?: (treatmentId: string) => void;
}

function PromoTreatmentSpotlightCard(props: {
  treatment: PublicTreatment;
  allTreatments: readonly PublicTreatment[];
  featured: boolean;
  onBookTreatment?: (treatmentId: string) => void;
}) {
  const { locale, t } = useLocale();
  const { addItem, items } = useCart();
  const { selectedCenterId } = useCenters();
  const platform = useCustomerPlatform();
  const router = useContext(RouterContext);

  const displayTitle = () => getLocalizedTreatmentTitle(props.treatment, locale());
  const displayType = () => getLocalizedTreatmentType(props.treatment, locale());
  const cleanDescription = () =>
    formatTreatmentDescription(getLocalizedTreatmentDescription(props.treatment, locale()));
  const categoryHref = () => getCategoryHref(props.treatment, locale());
  const treatmentHref = () => getTreatmentHref(props.treatment, props.allTreatments, locale());
  const resolvedPhoto = () => resolveTreatmentImage(props.treatment, platform().apiBaseUrl);
  const fallbackPhoto = () => getTreatmentFallbackImage(props.treatment.type);
  const [failedPhoto, setFailedPhoto] = createSignal<string | null>(null);
  const imgSrc = () => (failedPhoto() === resolvedPhoto() ? fallbackPhoto() : resolvedPhoto());
  const promoPrice = () => props.treatment.promoPrice ?? props.treatment.price;
  const discountPercent = () => {
    if (props.treatment.price <= 0 || promoPrice() >= props.treatment.price) return 0;
    return Math.round(((props.treatment.price - promoPrice()) / props.treatment.price) * 100);
  };
  const promoBadgeLabel = () => {
    const label =
      getLocalizedItemPromotionTitle(props.treatment, locale()) ?? t(COPY.categories.inPromo);
    const pct = discountPercent();
    if (pct <= 0) return label;
    return locale() === "en" ? `${label} · ${pct}% OFF` : `${label} · -${pct}%`;
  };
  const inCart = () => items().some((item) => item.id === props.treatment.id);

  return (
    <article
      class={`group relative overflow-hidden rounded-3xl bg-[#111111] text-white shadow-sm ${
        props.featured ? "grid grid-cols-1 lg:grid-cols-12" : "flex flex-col justify-between"
      }`}
    >
      <div
        class="pointer-events-none absolute -top-20 -right-20 h-64 w-64 rounded-full bg-[#56ab29]/20 blur-3xl"
        aria-hidden="true"
      />

      <a
        href={treatmentHref()}
        class={`relative block overflow-hidden bg-black ${
          props.featured
            ? "aspect-[16/10] lg:col-span-5 lg:aspect-auto lg:min-h-68"
            : "aspect-[16/9]"
        }`}
      >
        <img
          src={imgSrc()}
          alt={displayTitle()}
          loading="lazy"
          decoding="async"
          onError={() => setFailedPhoto(resolvedPhoto())}
          class="card-photo-zoom h-full w-full object-cover"
        />
        <div class="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent lg:bg-gradient-to-r lg:from-transparent lg:via-black/20 lg:to-black/70" />
      </a>

      <div
        class={`relative z-10 flex flex-col justify-between p-6 md:p-7 ${
          props.featured ? "lg:col-span-7" : "flex-1"
        }`}
      >
        <div>
          <div class="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold">
            <div class="flex flex-wrap items-center gap-2">
              <span class="rounded-full bg-[#d3ff00] px-3 py-1 font-bold tracking-wide text-[#111111] uppercase">
                {promoBadgeLabel()}
              </span>
              <a
                href={categoryHref()}
                class="rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-stone-200 transition-colors hover:bg-white/20"
              >
                {displayType()}
              </a>
            </div>
            <span class="text-stone-300 tabular-nums">
              {props.treatment.averageDuration} {t(COPY.categories.durationMin)}
            </span>
          </div>

          <a href={treatmentHref()} class="mt-4 block">
            <h3 class="font-display text-2xl font-bold tracking-tight text-white uppercase transition-colors group-hover:text-[#d3ff00] md:text-3xl">
              {displayTitle()}
            </h3>
            <Show when={cleanDescription().length > 0}>
              <p class="mt-2 line-clamp-3 text-sm leading-relaxed text-stone-300">
                {cleanDescription()}
              </p>
            </Show>
          </a>
        </div>

        <div class="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-white/15 pt-4">
          <div class="flex items-baseline gap-2.5">
            <span class="font-display text-2xl font-bold text-[#d3ff00] tabular-nums md:text-3xl">
              {formatEuroPrice(promoPrice())}
            </span>
            <Show when={promoPrice() < props.treatment.price}>
              <span class="text-sm text-stone-400 tabular-nums line-through">
                {formatEuroPrice(props.treatment.price)}
              </span>
            </Show>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (props.onBookTreatment) {
                  props.onBookTreatment(props.treatment.id);
                  return;
                }
                navigateInternalUrl(
                  router,
                  getBookingHref(locale(), {
                    treatmentIds: [props.treatment.id],
                    centerId: selectedCenterId(),
                  }),
                );
              }}
              class="cursor-pointer rounded-xl border border-white/25 bg-white/10 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/20"
            >
              {t(COPY.categories.bookTreatment)}
            </button>
            <button
              type="button"
              onClick={() => addItem(treatmentToCartItem(props.treatment))}
              class={`cursor-pointer rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
                inCart()
                  ? "bg-[#d3ff00] text-[#111111]"
                  : "bg-[#56ab29] text-white hover:bg-[#36671b]"
              }`}
            >
              {inCart() ? t(COPY.shop.added) : t(COPY.shop.addToCart)}
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}

function CategoryShowcaseCard(props: { category: TreatmentTypeTab }) {
  const { locale, t } = useLocale();
  const [failedImage, setFailedImage] = createSignal<string | null>(null);
  const imgSrc = () =>
    failedImage() === props.category.image ? props.category.fallbackImage : props.category.image;

  return (
    <a
      href={getCategoryHref(props.category, locale())}
      class="group relative flex aspect-[16/10] min-h-56 flex-col justify-end overflow-hidden rounded-3xl bg-[#111111] text-white shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-xl"
    >
      <img
        src={imgSrc()}
        alt={props.category.displayType}
        loading="lazy"
        decoding="async"
        onError={() => setFailedImage(props.category.image)}
        class="card-photo-zoom absolute inset-0 h-full w-full object-cover"
      />
      <div class="absolute inset-0 bg-gradient-to-t from-black/92 via-black/45 to-black/15 transition-opacity duration-300 group-hover:via-black/35" />

      <Show when={props.category.promoCount > 0}>
        <div class="absolute top-4 right-4 z-10">
          <span class="rounded-full bg-[#d3ff00] px-3 py-1 text-[11px] font-bold tracking-wide text-[#111111] uppercase shadow-xs">
            {props.category.promoCount} {t(COPY.categories.inPromo)}
          </span>
        </div>
      </Show>

      <div class="relative z-10 p-6">
        <h3 class="font-display text-2xl font-bold tracking-tight text-white uppercase transition-colors group-hover:text-[#d3ff00]">
          {props.category.displayType}
        </h3>
        <div class="mt-2 flex items-center justify-between gap-3 border-t border-white/15 pt-3 text-xs">
          <p class="font-medium text-stone-200 tabular-nums">
            {props.category.count} {t(COPY.categories.treatmentsCount)}
          </p>
          <span class="inline-flex items-center gap-1.5 font-semibold text-[#d3ff00] transition-transform duration-200 group-hover:translate-x-1">
            <span>{t(COPY.categories.viewCategory)}</span>
            <span aria-hidden="true">→</span>
          </span>
        </div>
      </div>
    </a>
  );
}

function DesktopTreatmentsPageContent(props: DesktopTreatmentsPageProps) {
  const { locale, t } = useLocale();
  const treatmentsStore = useTreatments();
  const platform = useCustomerPlatform();

  const treatments = () => props.treatments ?? treatmentsStore.treatments();
  const promoTreatments = createMemo(() =>
    treatments().filter((tr) => tr.promoPrice !== undefined && tr.promoPrice < tr.price),
  );
  const mostRequested = () => {
    if (props.mostRequested) return props.mostRequested.slice(0, 5);
    if (props.treatments) {
      return [...props.treatments].sort((a, b) => a.position - b.position).slice(0, 5);
    }
    return treatmentsStore.mostRequested().slice(0, 5);
  };

  const isLoading = () => (props.treatments ? false : treatmentsStore.loading());
  const hasError = () => (props.treatments ? false : Boolean(treatmentsStore.error()));
  const categories = createMemo(() =>
    getTreatmentTypeTabs(treatments(), locale(), platform().apiBaseUrl),
  );

  return (
    <>
      <SeoHead
        title={t(COPY.categories.seoMenuTitle)}
        description={t(COPY.categories.menuSubtitle)}
        canonicalPath={getTreatmentsBasePath(locale())}
        alternates={{ es: "/es/tratamientos", en: "/en/treatments" }}
        image="/assets/images/treatment-facial.jpg"
      />
      <section
        data-seasonal-host="banner"
        class="relative overflow-hidden bg-[#111111] py-14 text-white md:py-16"
      >
        <div
          class="pointer-events-none absolute -top-24 -right-24 h-80 w-80 rounded-full bg-[#56ab29]/20 blur-3xl"
          aria-hidden="true"
        />
        <div
          class="pointer-events-none absolute -bottom-24 left-1/4 h-64 w-64 rounded-full bg-[#feaeff]/10 blur-3xl"
          aria-hidden="true"
        />
        <div class="relative mx-auto max-w-7xl px-2 sm:px-6 xl:px-8">
          <nav aria-label="Breadcrumb" class="flex items-center gap-2 text-xs text-stone-400">
            <a href={getLocaleBasePath(locale())} class="transition-colors hover:text-white">
              {t(COPY.categories.homeBreadcrumb)}
            </a>
            <span aria-hidden="true">/</span>
            <span class="text-[#d3ff00]">{t(COPY.categories.menuTitle)}</span>
          </nav>

          <div class="mt-5 flex flex-col justify-between gap-6 md:flex-row md:items-end">
            <div>
              <p class="text-xs font-semibold tracking-[0.2em] text-[#d3ff00] uppercase">
                {t(COPY.categories.eyebrow)}
              </p>
              <h1 class="font-display mt-2 text-4xl font-bold tracking-tight uppercase md:text-5xl">
                {t(COPY.categories.menuTitle)}
              </h1>
              <p class="mt-3 max-w-2xl text-sm leading-relaxed text-stone-300 md:text-base">
                {t(COPY.categories.menuSubtitle)}
              </p>
            </div>

            <Show when={treatments().length > 0}>
              <div class="inline-flex shrink-0 items-center gap-2 self-start rounded-full border border-white/15 bg-white/8 px-4 py-2 text-xs font-semibold text-white md:self-auto">
                <span class="h-2 w-2 rounded-full bg-[#56ab29]" aria-hidden="true" />
                <span>
                  {treatments().length} {t(COPY.categories.treatmentsCount)}
                </span>
              </div>
            </Show>
          </div>
        </div>
      </section>

      <section class="mx-auto max-w-7xl px-2 py-14 sm:px-6 xl:px-8">
        <Show
          when={!hasError()}
          fallback={
            <div class="rounded-3xl border border-black/8 bg-white p-10 text-center">
              <p class="text-sm text-[#7d7d7d]">{t(COPY.categories.error)}</p>
              <button
                type="button"
                onClick={() => treatmentsStore.refetch()}
                class="mt-4 cursor-pointer rounded-xl bg-[#111111] px-4 py-2 text-xs font-semibold text-white hover:bg-[#56ab29]"
              >
                {t(COPY.categories.retry)}
              </button>
            </div>
          }
        >
          <Show
            when={!isLoading() || treatments().length > 0 || mostRequested().length > 0}
            fallback={
              <div class="rounded-3xl border border-black/8 bg-white p-10 text-center text-sm text-[#7d7d7d]">
                {t(COPY.categories.loading)}
              </div>
            }
          >
            <Show
              when={treatments().length > 0 || mostRequested().length > 0}
              fallback={
                <div class="rounded-3xl border border-black/8 bg-white p-10 text-center text-sm text-[#7d7d7d]">
                  {t(COPY.categories.empty)}
                </div>
              }
            >
              {/* Highlighted Promotional Treatments */}
              <Show when={promoTreatments().length > 0}>
                <section aria-labelledby="promo-treatments-heading" class="mb-14">
                  <div class="flex flex-col justify-between gap-3 md:flex-row md:items-end">
                    <div>
                      <p class="text-xs font-semibold tracking-[0.2em] text-[#36671b] uppercase">
                        {t(COPY.categories.promoTreatmentsEyebrow)}
                      </p>
                      <h2
                        id="promo-treatments-heading"
                        class="font-display mt-2 text-2xl font-bold tracking-tight text-[#111111] uppercase md:text-3xl"
                      >
                        {t(COPY.categories.promoTreatmentsTitle)}
                      </h2>
                    </div>
                    <p class="max-w-md text-sm text-[#7d7d7d]">
                      {t(COPY.categories.promoTreatmentsSubtitle)}
                    </p>
                  </div>

                  <div
                    class={`mt-6 grid grid-cols-1 gap-5 ${
                      promoTreatments().length > 1 ? "lg:grid-cols-2" : ""
                    }`}
                  >
                    <For each={promoTreatments()}>
                      {(treatment) => (
                        <PromoTreatmentSpotlightCard
                          treatment={treatment}
                          allTreatments={treatments()}
                          featured={promoTreatments().length === 1}
                          onBookTreatment={props.onBookTreatment}
                        />
                      )}
                    </For>
                  </div>
                </section>
              </Show>

              {/* Top 5 Most Requested Treatments */}
              <Show when={mostRequested().length > 0}>
                <section aria-labelledby="most-requested-heading">
                  <div class="flex flex-col justify-between gap-3 md:flex-row md:items-end">
                    <div>
                      <p class="text-xs font-semibold tracking-[0.2em] text-[#36671b] uppercase">
                        {t(COPY.categories.mostRequestedEyebrow)}
                      </p>
                      <h2
                        id="most-requested-heading"
                        class="font-display mt-2 text-2xl font-bold tracking-tight text-[#111111] uppercase md:text-3xl"
                      >
                        {t(COPY.categories.mostRequestedTitle)}
                      </h2>
                    </div>
                    <p class="max-w-md text-sm text-[#7d7d7d]">
                      {t(COPY.categories.mostRequestedSubtitle)}
                    </p>
                  </div>

                  <div class="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-6">
                    <For each={mostRequested()}>
                      {(treatment, index) => (
                        <TreatmentCard
                          treatment={treatment}
                          rank={index() + 1}
                          onBookTreatment={props.onBookTreatment}
                          class={index() < 2 ? "lg:col-span-3" : "lg:col-span-2"}
                        />
                      )}
                    </For>
                  </div>
                </section>
              </Show>

              {/* Navigable Categories Subpages */}
              <Show when={categories().length > 0}>
                <div id="categories" class="mt-16">
                  <div class="flex flex-col justify-between gap-3 md:flex-row md:items-end">
                    <div>
                      <p class="text-xs font-semibold tracking-[0.2em] text-[#36671b] uppercase">
                        {t(COPY.categories.categoriesSectionEyebrow)}
                      </p>
                      <h2 class="font-display mt-2 text-2xl font-bold tracking-tight text-[#111111] uppercase md:text-3xl">
                        {t(COPY.categories.categoriesSectionTitle)}
                      </h2>
                    </div>
                    <p class="max-w-md text-sm text-[#7d7d7d]">
                      {t(COPY.categories.categoriesSectionSubtitle)}
                    </p>
                  </div>

                  <div class="mt-6 grid grid-cols-1 gap-3 sm:gap-6 md:grid-cols-2 lg:grid-cols-3">
                    <For each={categories()}>
                      {(category) => <CategoryShowcaseCard category={category} />}
                    </For>
                  </div>
                </div>
              </Show>
            </Show>
          </Show>
        </Show>
      </section>
    </>
  );
}

/** Dedicated treatments catalog page showing the top 5 most requested treatments and navigable category subpages. */
export function DesktopTreatmentsPage(props: DesktopTreatmentsPageProps) {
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
        <DesktopTreatmentsPageContent {...props} />
      </Suspense>
    </div>
  );
}
