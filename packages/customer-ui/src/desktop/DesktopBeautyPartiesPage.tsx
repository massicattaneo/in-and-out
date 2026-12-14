import type { PublicBeautyParty } from "@in-and-out/domain";
import { createMemo, createSignal, For, Show, Suspense } from "solid-js";
import { useBeautyParties } from "./beautyPartiesStore";
import { BeautyPartyCard } from "./BeautyPartyCard";
import {
  getBeautyPartiesBasePath,
  getBeautyPartyHref,
  getLocalizedBeautyPartyDescription,
  getLocalizedBeautyPartyTitle,
} from "./beautyPartyHelpers";
import { COPY, useLocale } from "./i18n";
import { SeoHead } from "./seo";
import { formatTreatmentDescription, getGiftBasePath, getLocaleBasePath } from "./treatmentHelpers";

export interface DesktopBeautyPartiesPageProps {
  beautyParties?: PublicBeautyParty[];
}

function DesktopBeautyPartiesPageContent(props: DesktopBeautyPartiesPageProps) {
  const { locale, t } = useLocale();
  const beautyPartiesStore = useBeautyParties();

  const [searchQuery, setSearchQuery] = createSignal("");

  const parties = () => props.beautyParties ?? beautyPartiesStore.beautyParties();
  const isLoading = () => (props.beautyParties ? false : beautyPartiesStore.loading());
  const hasError = () => (props.beautyParties ? false : Boolean(beautyPartiesStore.error()));

  const filteredParties = createMemo(() => {
    const query = searchQuery().trim().toLowerCase();
    const activeLocale = locale();
    if (!query) return parties();

    return parties().filter((party) => {
      const titleMatch =
        getLocalizedBeautyPartyTitle(party, activeLocale).toLowerCase().includes(query) ||
        party.title.toLowerCase().includes(query);
      const descMatch =
        formatTreatmentDescription(getLocalizedBeautyPartyDescription(party, activeLocale))
          .toLowerCase()
          .includes(query) ||
        formatTreatmentDescription(party.description).toLowerCase().includes(query);
      return titleMatch || descMatch;
    });
  });

  const jsonLd = createMemo(() => {
    const list = parties();
    const activeLocale = locale();
    if (list.length === 0) return undefined;
    return {
      "@context": "https://schema.org",
      "@type": "OfferCatalog",
      name: t(COPY.partiesPage.title),
      description: t(COPY.partiesPage.seoDesc),
      itemListElement: list.map((party) => ({
        "@type": "Offer",
        name: getLocalizedBeautyPartyTitle(party, activeLocale),
        url: getBeautyPartyHref(party, list, activeLocale),
        price: party.price,
        priceCurrency: "EUR",
        availability: "https://schema.org/InStock",
      })),
    };
  });

  return (
    <>
      <SeoHead
        title={t(COPY.partiesPage.seoTitle)}
        description={t(COPY.partiesPage.seoDesc)}
        canonicalPath={getBeautyPartiesBasePath(locale())}
        alternates={{ es: "/es/beauty-parties", en: "/en/beauty-parties" }}
        image="/assets/images/beauty-party.jpg"
        jsonLd={jsonLd()}
      />

      {/* Editorial Dark Hero */}
      <section
        data-seasonal-host="banner"
        class="relative overflow-hidden bg-[#111111] py-14 text-white md:py-16"
      >
        <div
          class="pointer-events-none absolute -top-24 -right-24 h-80 w-80 rounded-full bg-[#feaeff]/18 blur-3xl"
          aria-hidden="true"
        />
        <div
          class="pointer-events-none absolute -bottom-24 left-1/4 h-64 w-64 rounded-full bg-[#56ab29]/20 blur-3xl"
          aria-hidden="true"
        />

        <div class="relative mx-auto max-w-7xl px-2 sm:px-6 xl:px-8">
          <nav aria-label="Breadcrumb" class="flex items-center gap-2 text-xs text-stone-400">
            <a href={getLocaleBasePath(locale())} class="transition-colors hover:text-white">
              {t(COPY.categories.homeBreadcrumb)}
            </a>
            <span aria-hidden="true">/</span>
            <span class="text-[#d3ff00]">Beauty Parties</span>
          </nav>

          <div class="mt-5 flex flex-col justify-between gap-6 md:flex-row md:items-end">
            <div>
              <p class="text-xs font-semibold tracking-[0.2em] text-[#feaeff] uppercase">
                {t(COPY.partiesPage.eyebrow)}
              </p>
              <h1 class="font-display mt-2 text-4xl font-bold tracking-tight uppercase md:text-5xl">
                {t(COPY.partiesPage.title)}
              </h1>
              <p class="mt-3 max-w-2xl text-sm leading-relaxed text-stone-300 md:text-base">
                {t(COPY.partiesPage.subtitle)}
              </p>
            </div>

            <div class="flex flex-wrap items-center gap-2 self-start md:self-auto">
              <Show when={parties().length > 0}>
                <div class="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/8 px-4 py-2 text-xs font-semibold text-white">
                  <span class="h-2 w-2 rounded-full bg-[#56ab29]" aria-hidden="true" />
                  <span class="tabular-nums">
                    {parties().length} {t(COPY.partiesPage.availableBadge)}
                  </span>
                </div>
              </Show>
              <div class="inline-flex items-center rounded-full border border-white/15 bg-white/5 px-4 py-2 text-xs font-medium text-stone-300">
                {t(COPY.partiesPage.studiosBadge)}
              </div>
            </div>
          </div>

          <div class="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <For each={COPY.partiesPage.highlights}>
              {(item) => (
                <div class="rounded-2xl border border-white/10 bg-white/5 px-4 py-3.5">
                  <div class="text-xs font-bold tracking-wider text-[#d3ff00] uppercase">
                    {t(item.title)}
                  </div>
                  <p class="mt-1 text-xs leading-relaxed text-stone-300">{t(item.desc)}</p>
                </div>
              )}
            </For>
          </div>
        </div>
      </section>

      {/* Search + Packages Grid */}
      <section class="mx-auto max-w-7xl px-2 sm:px-6 py-12 xl:px-8">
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
            <div class="rounded-3xl border border-black/8 bg-white p-5 shadow-2xs">
              <div class="flex items-center gap-3 rounded-2xl border border-black/10 bg-[#f7f7f6] px-4 py-2.5 focus-within:border-[#56ab29] focus-within:bg-white">
                <svg
                  class="h-4 w-4 shrink-0 text-[#56ab29]"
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
                  type="search"
                  value={searchQuery()}
                  onInput={(e) => setSearchQuery(e.currentTarget.value)}
                  placeholder={t(COPY.partiesPage.searchPlaceholder)}
                  aria-label={t(COPY.partiesPage.searchPlaceholder)}
                  class="w-full bg-transparent text-sm text-[#111111] placeholder:text-[#7d7d7d] focus:outline-none"
                />
                <Show when={searchQuery().trim().length > 0}>
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    aria-label={t(COPY.nav.searchClose)}
                    class="cursor-pointer rounded-lg px-2 py-0.5 text-xs font-semibold text-[#7d7d7d] hover:bg-black/5 hover:text-[#111111]"
                  >
                    ×
                  </button>
                </Show>
              </div>
            </div>

            <Show
              when={filteredParties().length > 0}
              fallback={
                <div class="mt-8 rounded-3xl border border-black/8 bg-white p-10 text-center">
                  <p class="text-sm text-[#7d7d7d]">{t(COPY.partiesPage.empty)}</p>
                  <Show when={searchQuery().trim().length > 0}>
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      class="mt-4 cursor-pointer rounded-xl bg-[#111111] px-4 py-2 text-xs font-semibold text-white hover:bg-[#56ab29]"
                    >
                      {t(COPY.partiesPage.resetFilters)}
                    </button>
                  </Show>
                </div>
              }
            >
              <div class="mt-8 grid grid-cols-1 gap-3 sm:gap-6 md:grid-cols-2">
                <For each={filteredParties()}>
                  {(party) => <BeautyPartyCard party={party} allParties={parties()} />}
                </For>
              </div>
            </Show>
          </Show>
        </Show>

        {/* Cross-sell Gift / Custom Event Banner */}
        <div class="mt-14 flex flex-col justify-between gap-6 rounded-3xl bg-[#111111] p-8 text-white md:flex-row md:items-center md:p-10">
          <div class="max-w-xl">
            <span class="inline-block rounded-full border border-[#feaeff]/30 bg-[#feaeff]/10 px-3 py-1 text-[11px] font-semibold tracking-wider text-[#feaeff] uppercase">
              {t(COPY.partiesPage.customCtaEyebrow)}
            </span>
            <h2 class="font-display mt-3 text-2xl font-bold tracking-tight uppercase md:text-3xl">
              {t(COPY.partiesPage.customCtaTitle)}
            </h2>
            <p class="mt-2 text-sm text-stone-300">{t(COPY.partiesPage.customCtaSubtitle)}</p>
          </div>
          <div class="flex flex-wrap gap-3">
            <a
              href={`${getLocaleBasePath(locale())}#centers`}
              class="inline-flex shrink-0 items-center justify-center rounded-xl border border-white/20 bg-white/8 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-white/15"
            >
              {t(COPY.partiesPage.contactStudiosButton)}
            </a>
            <a
              href={getGiftBasePath(locale())}
              class="inline-flex shrink-0 items-center justify-center rounded-xl bg-[#56ab29] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#36671b]"
            >
              {t(COPY.partiesPage.giftCtaButton)} →
            </a>
          </div>
        </div>
      </section>
    </>
  );
}

/** Dedicated page displaying private Beauty Party packages loaded from MongoDB `beautyParties`. */
export function DesktopBeautyPartiesPage(props: DesktopBeautyPartiesPageProps) {
  const { t } = useLocale();
  return (
    <div class="bg-[#eeeeee] text-[#111111]">
      <Suspense
        fallback={
          <div class="mx-auto max-w-7xl px-2 sm:px-6 py-16 text-center text-sm text-[#7d7d7d] xl:px-8">
            {t(COPY.partiesPage.loading)}
          </div>
        }
      >
        <DesktopBeautyPartiesPageContent {...props} />
      </Suspense>
    </div>
  );
}
