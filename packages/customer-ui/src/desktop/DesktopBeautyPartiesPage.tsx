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
import { BotanicalSageBackdrop, PageHeroBanner } from "./PageHeroBanner";
import { SeoHead } from "./seo";
import { formatTreatmentDescription, getGiftBasePath, getLocaleBasePath } from "./treatmentHelpers";

export interface DesktopBeautyPartiesPageProps {
  beautyParties?: PublicBeautyParty[];
}

function BeautyPartiesHero(props: { partyCount: number }) {
  const { locale, t } = useLocale();

  return (
    <PageHeroBanner seasonalHost class="py-14 md:py-16">
      <div class="relative mx-auto max-w-7xl px-2 sm:px-6 xl:px-8">
        <nav aria-label="Breadcrumb" class="flex items-center gap-2 text-xs text-[#3b5233]">
          <a href={getLocaleBasePath(locale())} class="transition-colors hover:text-[#142010]">
            {t(COPY.categories.homeBreadcrumb)}
          </a>
          <span aria-hidden="true">/</span>
          <span class="font-semibold text-[#2d6912]">Beauty Parties</span>
        </nav>

        <div class="mt-5 flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div>
            <p class="text-xs font-semibold tracking-[0.2em] text-[#2d6912] uppercase">
              {t(COPY.partiesPage.eyebrow)}
            </p>
            <h1 class="font-display mt-2 text-4xl font-bold tracking-tight text-[#142010] uppercase md:text-5xl">
              {t(COPY.partiesPage.title)}
            </h1>
            <p class="mt-3 max-w-2xl text-sm leading-relaxed text-[#283823] md:text-base">
              {t(COPY.partiesPage.subtitle)}
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-2 self-start md:self-auto">
            <Show when={props.partyCount > 0}>
              <div class="inline-flex items-center gap-2 rounded-full border border-[#1c2e16]/12 bg-white/75 px-4 py-2 text-xs font-semibold text-[#142010] shadow-2xs backdrop-blur-md">
                <span class="h-2 w-2 rounded-full bg-[#56ab29]" aria-hidden="true" />
                <span class="tabular-nums">
                  {props.partyCount} {t(COPY.partiesPage.availableBadge)}
                </span>
              </div>
            </Show>
            <div class="inline-flex items-center rounded-full border border-[#1c2e16]/12 bg-white/55 px-4 py-2 text-xs font-medium text-[#283823] backdrop-blur-md">
              {t(COPY.partiesPage.studiosBadge)}
            </div>
          </div>
        </div>

        <div class="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <For each={COPY.partiesPage.highlights}>
            {(item) => (
              <div class="rounded-2xl border border-[#1c2e16]/10 bg-white/65 px-4 py-3.5 backdrop-blur-md">
                <div class="text-xs font-bold tracking-wider text-[#2d6912] uppercase">
                  {t(item.title)}
                </div>
                <p class="mt-1 text-xs leading-relaxed text-[#283823]">{t(item.desc)}</p>
              </div>
            )}
          </For>
        </div>
      </div>
    </PageHeroBanner>
  );
}

function BeautyPartiesSearchBar(props: { query: string; onQueryChange: (value: string) => void }) {
  const { t } = useLocale();

  return (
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
          value={props.query}
          onInput={(e) => props.onQueryChange(e.currentTarget.value)}
          placeholder={t(COPY.partiesPage.searchPlaceholder)}
          aria-label={t(COPY.partiesPage.searchPlaceholder)}
          class="w-full bg-transparent text-sm text-[#111111] placeholder:text-[#7d7d7d] focus:outline-none"
        />
        <Show when={props.query.trim().length > 0}>
          <button
            type="button"
            onClick={() => props.onQueryChange("")}
            aria-label={t(COPY.nav.searchClose)}
            class="cursor-pointer rounded-lg px-2 py-0.5 text-xs font-semibold text-[#7d7d7d] hover:bg-black/5 hover:text-[#111111]"
          >
            ×
          </button>
        </Show>
      </div>
    </div>
  );
}

function BeautyPartiesCustomEventBanner() {
  const { locale, t } = useLocale();

  return (
    <div class="relative mt-14 flex flex-col justify-between gap-6 overflow-hidden rounded-3xl border border-[#1c2e16]/12 bg-[linear-gradient(116deg,#eff7ec_0%,#deeed7_42%,#c8e0bd_76%,#b4d4a6_100%)] p-8 text-[#142010] shadow-lg md:flex-row md:items-center md:p-10">
      <BotanicalSageBackdrop />
      <div class="relative max-w-xl">
        <span class="inline-block rounded-full border border-[#56ab29]/25 bg-white/75 px-3 py-1 text-[11px] font-semibold tracking-wider text-[#2d6912] uppercase backdrop-blur-md">
          {t(COPY.partiesPage.customCtaEyebrow)}
        </span>
        <h2 class="font-display mt-3 text-2xl font-bold tracking-tight text-[#142010] uppercase md:text-3xl">
          {t(COPY.partiesPage.customCtaTitle)}
        </h2>
        <p class="mt-2 text-sm text-[#283823]">{t(COPY.partiesPage.customCtaSubtitle)}</p>
      </div>
      <div class="relative flex flex-wrap gap-3">
        <a
          href={`${getLocaleBasePath(locale())}#centers`}
          class="inline-flex shrink-0 items-center justify-center rounded-xl border border-[#1c2e16]/15 bg-white/75 px-5 py-3 text-sm font-semibold text-[#142010] backdrop-blur-md transition-colors hover:bg-white"
        >
          {t(COPY.partiesPage.contactStudiosButton)}
        </a>
        <a
          href={getGiftBasePath(locale())}
          class="inline-flex shrink-0 items-center justify-center rounded-xl bg-[#56ab29] px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#36671b]"
        >
          {t(COPY.partiesPage.giftCtaButton)} →
        </a>
      </div>
    </div>
  );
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

      <BeautyPartiesHero partyCount={parties().length} />

      <section class="mx-auto max-w-7xl px-2 py-12 sm:px-6 xl:px-8">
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
            <BeautyPartiesSearchBar query={searchQuery()} onQueryChange={setSearchQuery} />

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

        <BeautyPartiesCustomEventBanner />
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
          <div class="mx-auto max-w-7xl px-2 py-16 text-center text-sm text-[#7d7d7d] sm:px-6 xl:px-8">
            {t(COPY.partiesPage.loading)}
          </div>
        }
      >
        <DesktopBeautyPartiesPageContent {...props} />
      </Suspense>
    </div>
  );
}
