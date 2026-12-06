import type { PublicTreatment } from "@in-and-out/domain";
import { RouterContext, useParams } from "@solidjs/router";
import { createMemo, For, Show, Suspense, useContext } from "solid-js";
import { useCart } from "./cartStore";
import { useCenters } from "./centersStore";
import { COPY, useLocale } from "./i18n";
import { SeoHead } from "./seo";
import { TreatmentCard } from "./TreatmentCard";
import {
  findCategoryBySlug,
  findTreatmentBySlugs,
  formatEuroPrice,
  formatTreatmentDescription,
  getBookingHref,
  getCategoryHref,
  getLocaleBasePath,
  getLocalizedTreatmentDescription,
  getLocalizedTreatmentTitle,
  getLocalizedTreatmentType,
  getTreatmentHref,
  getTreatmentsBasePath,
  navigateInternalUrl,
  resolveTreatmentImage,
} from "./treatmentHelpers";
import { useTreatments } from "./treatmentsStore";

export interface DesktopTreatmentDetailPageProps {
  categorySlug?: string;
  treatmentSlug?: string;
  treatments?: PublicTreatment[];
  onBookTreatment?: (treatmentId: string) => void;
}

function DesktopTreatmentDetailPageContent(props: DesktopTreatmentDetailPageProps) {
  const { locale, t } = useLocale();
  const { addItem, items } = useCart();
  const treatmentsStore = useTreatments();
  const { selectedCenterId } = useCenters();
  const router = useContext(RouterContext);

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

  const displayTitle = () => {
    const current = treatment();
    return current ? getLocalizedTreatmentTitle(current, locale()) : "";
  };

  const displayType = () => {
    const current = treatment();
    return current ? getLocalizedTreatmentType(current, locale()) : (category()?.displayType ?? "");
  };

  const cleanDescription = () => {
    const current = treatment();
    if (!current) return "";
    return formatTreatmentDescription(getLocalizedTreatmentDescription(current, locale()));
  };

  const seoDescription = () => {
    const current = treatment();
    if (!current) return t(COPY.categories.menuSubtitle);
    const cleaned = cleanDescription();
    if (cleaned.length > 0) {
      return cleaned.length > 160 ? `${cleaned.slice(0, 157).trimEnd()}...` : cleaned;
    }
    const title = displayTitle();
    const type = displayType();
    return locale() === "en"
      ? `${title} (${type}) · ${current.averageDuration} min at In&Out Belleza Málaga.`
      : `${title} (${type}) · ${current.averageDuration} min en In&Out Belleza Málaga.`;
  };

  const canonicalPath = () => {
    const current = treatment();
    if (!current) return `${getTreatmentsBasePath(locale())}/${categorySlug()}/${treatmentSlug()}`;
    return getTreatmentHref(current, treatments(), locale());
  };

  const effectivePrice = () => {
    const current = treatment();
    if (!current) return 0;
    return current.promoPrice ?? current.price;
  };

  const isInCart = () => {
    const current = treatment();
    if (!current) return false;
    return items().some((item) => item.id === current.id);
  };

  const handleAddToCart = () => {
    const current = treatment();
    if (!current) return;
    addItem({
      id: current.id,
      kind: "treatment",
      title: { es: current.title, en: getLocalizedTreatmentTitle(current, "en") },
      subtitle: {
        es: `${current.type} · ${current.averageDuration} ${COPY.categories.durationMin.es}`,
        en: `${getLocalizedTreatmentType(current, "en")} · ${current.averageDuration} ${COPY.categories.durationMin.en}`,
      },
      price: effectivePrice(),
      image: resolveTreatmentImage(current),
    });
  };

  const jsonLd = createMemo(() => {
    const current = treatment();
    if (!current) return undefined;
    return {
      "@context": "https://schema.org",
      "@type": "Service",
      name: displayTitle(),
      serviceType: displayType(),
      description: seoDescription(),
      image: resolveTreatmentImage(current),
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
        price: effectivePrice(),
        priceCurrency: "EUR",
        availability: current.canBookOnline
          ? "https://schema.org/InStock"
          : "https://schema.org/InStoreOnly",
      },
    };
  });

  return (
    <>
      <Show when={treatment()}>
        {(current) => (
          <SeoHead
            title={`${displayTitle()} · ${displayType()} | In&Out Belleza Málaga`}
            description={seoDescription()}
            canonicalPath={canonicalPath()}
            alternates={{
              es: getTreatmentHref(current(), treatments(), "es"),
              en: getTreatmentHref(current(), treatments(), "en"),
            }}
            image={resolveTreatmentImage(current())}
            ogType="product"
            jsonLd={jsonLd()}
          />
        )}
      </Show>

      <section class="relative overflow-hidden bg-[#111111] py-10 text-white md:py-12">
        <div
          class="pointer-events-none absolute -top-24 -right-24 h-80 w-80 rounded-full bg-[#56ab29]/20 blur-3xl"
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
            <a href={getTreatmentsBasePath(locale())} class="transition-colors hover:text-white">
              {t(COPY.categories.menuTitle)}
            </a>
            <Show when={treatment() || category()}>
              <span aria-hidden="true">/</span>
              <a
                href={
                  treatment()
                    ? getCategoryHref(treatment()!, locale())
                    : getCategoryHref(category()!, locale())
                }
                class="transition-colors hover:text-white"
              >
                {displayType()}
              </a>
            </Show>
            <Show when={treatment()}>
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
            when={!isLoading() || treatments().length > 0}
            fallback={
              <div class="rounded-3xl border border-black/8 bg-white p-10 text-center text-sm text-[#7d7d7d]">
                {t(COPY.categories.loading)}
              </div>
            }
          >
            <Show
              when={treatment()}
              fallback={
                <div class="rounded-3xl border border-black/8 bg-white p-10 text-center">
                  <h1 class="font-display text-2xl font-bold text-[#111111] uppercase">
                    {t(COPY.categories.treatmentNotFoundTitle)}
                  </h1>
                  <p class="mt-2 text-sm text-[#7d7d7d]">
                    {t(COPY.categories.treatmentNotFoundDesc)}
                  </p>
                  <div class="mt-6 flex flex-wrap justify-center gap-3">
                    <Show when={category()}>
                      {(cat) => (
                        <a
                          href={getCategoryHref(cat(), locale())}
                          class="inline-flex items-center gap-2 rounded-xl border border-black/15 bg-white px-5 py-2.5 text-xs font-semibold text-[#111111] transition-colors hover:bg-[#eeeeee]"
                        >
                          <span aria-hidden="true">←</span>
                          <span>{cat().displayType}</span>
                        </a>
                      )}
                    </Show>
                    <a
                      href={getTreatmentsBasePath(locale())}
                      class="inline-flex items-center gap-2 rounded-xl bg-[#111111] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#56ab29]"
                    >
                      <span>{t(COPY.categories.backToMenu)}</span>
                    </a>
                  </div>
                </div>
              }
            >
              {(current) => {
                const backCategoryHref = () => getCategoryHref(current(), locale());
                return (
                  <>
                    <article class="grid grid-cols-1 gap-8 overflow-hidden rounded-3xl border border-black/8 bg-white p-6 shadow-xs md:p-10 lg:grid-cols-12">
                      <div class="relative overflow-hidden rounded-2xl bg-[#111111] lg:col-span-5">
                        <img
                          src={resolveTreatmentImage(current())}
                          alt={displayTitle()}
                          class="aspect-[4/3] h-full w-full object-cover lg:aspect-[4/5]"
                        />
                        <div class="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent" />
                        <div class="absolute top-4 left-4 flex flex-wrap gap-2">
                          <a
                            href={backCategoryHref()}
                            class="rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-[#36671b] backdrop-blur-xs transition-colors hover:bg-white"
                          >
                            {displayType()}
                          </a>
                          <Show
                            when={
                              current().promoPrice !== undefined &&
                              current().promoPrice! < current().price
                            }
                          >
                            <span class="rounded-full bg-[#d3ff00] px-3 py-1 text-xs font-bold text-[#111111] uppercase">
                              {current().promotionTitle ?? t(COPY.categories.inPromo)}
                            </span>
                          </Show>
                        </div>
                      </div>

                      <div class="flex flex-col justify-between lg:col-span-7">
                        <div>
                          <a
                            href={backCategoryHref()}
                            class="inline-flex items-center gap-1.5 text-xs font-semibold text-[#36671b] transition-colors hover:text-[#111111]"
                          >
                            <span aria-hidden="true">←</span>
                            <span>{displayType()}</span>
                          </a>

                          <h1 class="font-display mt-3 text-3xl font-bold tracking-tight text-[#111111] uppercase md:text-5xl">
                            {displayTitle()}
                          </h1>

                          <p class="mt-5 text-sm leading-relaxed text-[#555555] md:text-base">
                            {cleanDescription() || t(COPY.categories.defaultTreatmentDesc)}
                          </p>

                          <dl class="mt-8 grid grid-cols-1 gap-4 rounded-2xl border border-black/8 bg-[#f7f7f6] p-5 sm:grid-cols-3">
                            <div>
                              <dt class="text-[11px] font-semibold tracking-wider text-[#7d7d7d] uppercase">
                                {t(COPY.categories.durationLabel)}
                              </dt>
                              <dd class="mt-1 text-sm font-bold text-[#111111] tabular-nums">
                                {current().averageDuration} {t(COPY.categories.minutesFull)}
                              </dd>
                            </div>
                            <div>
                              <dt class="text-[11px] font-semibold tracking-wider text-[#7d7d7d] uppercase">
                                {t(COPY.categories.availabilityLabel)}
                              </dt>
                              <dd class="mt-1 text-sm font-bold text-[#111111]">
                                {current().canBookOnline
                                  ? t(COPY.categories.bookOnlineAvailable)
                                  : t(COPY.categories.bookInStudioOnly)}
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
                          <div class="flex items-baseline gap-3">
                            <span class="font-display text-3xl font-bold text-[#111111] tabular-nums md:text-4xl">
                              {formatEuroPrice(effectivePrice())}
                            </span>
                            <Show
                              when={
                                current().promoPrice !== undefined &&
                                current().promoPrice! < current().price
                              }
                            >
                              <span class="text-base text-[#7d7d7d] tabular-nums line-through">
                                {formatEuroPrice(current().price)}
                              </span>
                            </Show>
                          </div>

                          <div class="flex flex-wrap items-center gap-3">
                            <button
                              type="button"
                              onClick={() => {
                                const id = current().id;
                                if (props.onBookTreatment) {
                                  props.onBookTreatment(id);
                                  return;
                                }
                                navigateInternalUrl(
                                  router,
                                  getBookingHref(locale(), {
                                    treatmentIds: [id],
                                    centerId: selectedCenterId(),
                                  }),
                                );
                              }}
                              class="cursor-pointer rounded-xl border border-black/15 bg-white px-5 py-3 text-sm font-semibold text-[#111111] transition-colors hover:bg-[#eeeeee]"
                            >
                              {t(COPY.categories.bookTreatment)}
                            </button>
                            <button
                              type="button"
                              onClick={handleAddToCart}
                              class={`cursor-pointer rounded-xl px-6 py-3 text-sm font-semibold transition-colors ${
                                isInCart()
                                  ? "bg-[#d3edc4] text-[#36671b]"
                                  : "bg-[#56ab29] text-white hover:bg-[#36671b]"
                              }`}
                            >
                              {isInCart() ? t(COPY.shop.added) : t(COPY.shop.addToCart)}
                            </button>
                          </div>
                        </div>
                      </div>
                    </article>

                    <Show when={relatedTreatments().length > 0}>
                      <div class="mt-14">
                        <div class="flex flex-col justify-between gap-2 md:flex-row md:items-end">
                          <div>
                            <p class="text-xs font-semibold tracking-[0.2em] text-[#36671b] uppercase">
                              {t(COPY.categories.relatedEyebrow)}
                            </p>
                            <h2 class="font-display mt-2 text-2xl font-bold tracking-tight text-[#111111] uppercase md:text-3xl">
                              {t(COPY.categories.relatedTitle)}
                            </h2>
                          </div>
                          <a
                            href={backCategoryHref()}
                            class="text-sm font-semibold text-[#111111] underline decoration-[#56ab29] decoration-2 underline-offset-4 hover:text-[#36671b]"
                          >
                            {t(COPY.categories.viewCategory)} →
                          </a>
                        </div>

                        <div class="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                          <For each={relatedTreatments()}>
                            {(rel) => (
                              <TreatmentCard
                                treatment={rel}
                                onBookTreatment={props.onBookTreatment}
                              />
                            )}
                          </For>
                        </div>
                      </div>
                    </Show>
                  </>
                );
              }}
            </Show>
          </Show>
        </Show>
      </section>
    </>
  );
}

function RoutedTreatmentDetailPageContent(
  props: Omit<DesktopTreatmentDetailPageProps, "categorySlug" | "treatmentSlug">,
) {
  const params = useParams<{ categorySlug: string; treatmentSlug: string }>();
  return (
    <DesktopTreatmentDetailPageContent
      categorySlug={params.categorySlug ?? ""}
      treatmentSlug={params.treatmentSlug ?? ""}
      treatments={props.treatments}
      onBookTreatment={props.onBookTreatment}
    />
  );
}

/** SEO-ready individual treatment detail page displaying full description, pricing, booking/bag actions, and Schema.org JSON-LD. */
export function DesktopTreatmentDetailPage(props: DesktopTreatmentDetailPageProps) {
  const { t } = useLocale();
  return (
    <div class="bg-[#eeeeee] text-[#111111]">
      <Suspense
        fallback={
          <div class="mx-auto max-w-7xl px-6 py-16 text-center text-sm text-[#7d7d7d] xl:px-8">
            {t(COPY.categories.loading)}
          </div>
        }
      >
        <Show
          when={props.categorySlug !== undefined && props.treatmentSlug !== undefined}
          fallback={
            <RoutedTreatmentDetailPageContent
              treatments={props.treatments}
              onBookTreatment={props.onBookTreatment}
            />
          }
        >
          <DesktopTreatmentDetailPageContent
            categorySlug={props.categorySlug}
            treatmentSlug={props.treatmentSlug}
            treatments={props.treatments}
            onBookTreatment={props.onBookTreatment}
          />
        </Show>
      </Suspense>
    </div>
  );
}
