import type { PublicBeautyParty, PublicBonus, PublicTreatment } from "@in-and-out/domain";
import { useSearchParams } from "@solidjs/router";
import { createEffect, createMemo, createSignal, For, Show, Suspense } from "solid-js";
import { useBeautyParties } from "./beautyPartiesStore";
import {
  getBeautyPartiesBasePath,
  getBeautyPartyHref,
  getLocalizedBeautyPartyTitle,
} from "./beautyPartyHelpers";
import { useBonuses } from "./bonusesStore";
import { COPY, useLocale } from "./i18n";
import { SeoHead } from "./seo";
import {
  formatEuroPrice,
  getBonusesBasePath,
  getBonusHref,
  getBookingHref,
  getCategoryHref,
  getLocaleBasePath,
  getLocalizedBonusTitle,
  getLocalizedTreatmentTitle,
  getLocalizedTreatmentType,
  getPriceListBasePath,
  getTreatmentHref,
  getTreatmentTypeTabs,
} from "./treatmentHelpers";
import { useTreatments } from "./treatmentsStore";

interface TreatmentGroup {
  typeKey: string;
  label: string;
  href: string;
  items: PublicTreatment[];
}

const SEARCH_STOP_WORDS = new Set([
  "de",
  "del",
  "con",
  "en",
  "y",
  "el",
  "la",
  "los",
  "las",
  "para",
  "por",
  "un",
  "una",
  "the",
  "and",
  "of",
  "with",
  "for",
]);

function normalizeSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function tokenizeQuery(rawQuery: string): string[] {
  const normalized = normalizeSearchText(rawQuery);
  if (!normalized) return [];
  const rawTokens = normalized.split(/\s+/).filter(Boolean);
  if (rawTokens.length <= 1) return rawTokens;
  const meaningful = rawTokens.filter((token) => !SEARCH_STOP_WORDS.has(token));
  return meaningful.length > 0 ? meaningful : rawTokens;
}

function matchesSmartQuery(tokens: readonly string[], ...fields: (string | undefined)[]): boolean {
  if (tokens.length === 0) return true;
  const haystack = normalizeSearchText(fields.filter(Boolean).join(" "));
  if (!haystack) return false;
  return tokens.every((token) => haystack.includes(token));
}

/** Live, printable price list page (`/es/tarifa-de-precios` and `/en/price-list`) backed by MongoDB catalog data. */
export function DesktopPriceListPage() {
  const { locale, t } = useLocale();
  const treatmentsStore = useTreatments();
  const bonusesStore = useBonuses();
  const beautyPartiesStore = useBeautyParties();
  const [searchParams, setSearchParams] = useSearchParams<{ q?: string }>();

  const readParamQuery = () => {
    const raw = searchParams.q;
    return typeof raw === "string" ? raw : "";
  };

  const [query, setQuery] = createSignal(readParamQuery());

  createEffect(() => {
    const fromUrl = readParamQuery();
    if (fromUrl !== query()) {
      setQuery(fromUrl);
    }
  });

  const handleQueryInput = (next: string) => {
    setQuery(next);
    const trimmed = next.trim();
    setSearchParams({ q: trimmed ? next : undefined }, { replace: true });
  };

  const queryTokens = createMemo(() => tokenizeQuery(query()));

  const allTreatments = () => treatmentsStore.treatments();
  const allBonuses = () => bonusesStore.bonuses();
  const allBeautyParties = () => beautyPartiesStore.beautyParties();

  const categoryTabs = createMemo(() => getTreatmentTypeTabs(allTreatments(), locale()));

  const groupedTreatments = createMemo<TreatmentGroup[]>(() => {
    const loc = locale();
    const tokens = queryTokens();

    const tabs = categoryTabs();
    const byType = new Map<string, PublicTreatment[]>();
    for (const tr of allTreatments()) {
      const list = byType.get(tr.type) ?? [];
      list.push(tr);
      byType.set(tr.type, list);
    }

    const groups: TreatmentGroup[] = [];
    for (const tab of tabs) {
      const items = (byType.get(tab.type) ?? [])
        .slice()
        .sort((a, b) => a.position - b.position || a.price - b.price);

      const filtered =
        tokens.length > 0
          ? items.filter((tr) =>
              matchesSmartQuery(
                tokens,
                getLocalizedTreatmentTitle(tr, loc),
                getLocalizedTreatmentType(tr, loc),
                tr.title,
                tr.type,
                tr.translations?.en.title,
                tr.translations?.en.type,
                tr.description,
              ),
            )
          : items;

      if (filtered.length > 0) {
        groups.push({
          typeKey: tab.type,
          label: tab.displayType,
          href: getCategoryHref(tab, loc),
          items: filtered,
        });
      }
    }
    return groups;
  });

  const filteredBonuses = createMemo<PublicBonus[]>(() => {
    const loc = locale();
    const tokens = queryTokens();
    const list = allBonuses();
    if (tokens.length === 0) return list;
    return list.filter((bonus) =>
      matchesSmartQuery(
        tokens,
        getLocalizedBonusTitle(bonus, loc),
        bonus.title,
        bonus.translations?.en.title,
        bonus.description,
        "bono bonos pack packs",
        ...bonus.treatments.flatMap((tr) => [tr.title, tr.type, tr.translations?.en.title]),
      ),
    );
  });

  const filteredBeautyParties = createMemo<PublicBeautyParty[]>(() => {
    const loc = locale();
    const tokens = queryTokens();
    const list = allBeautyParties();
    if (tokens.length === 0) return list;
    return list.filter((party) =>
      matchesSmartQuery(
        tokens,
        getLocalizedBeautyPartyTitle(party, loc),
        party.title,
        party.translations?.en.title,
        party.description,
        "beauty party parties",
      ),
    );
  });

  const totalMatchingCount = createMemo(() => {
    const trCount = groupedTreatments().reduce((acc, g) => acc + g.items.length, 0);
    return trCount + filteredBonuses().length + filteredBeautyParties().length;
  });

  const jsonLd = createMemo(() => {
    const loc = locale();
    return {
      "@context": "https://schema.org",
      "@type": "OfferCatalog",
      name: t(COPY.priceList.pageTitle),
      description: t(COPY.priceList.seoDesc),
      itemListElement: allTreatments()
        .slice(0, 40)
        .map((tr) => ({
          "@type": "Offer",
          name: getLocalizedTreatmentTitle(tr, loc),
          priceCurrency: "EUR",
          price:
            tr.promoPrice !== undefined && tr.promoPrice < tr.price ? tr.promoPrice : tr.price,
        })),
    };
  });

  return (
    <div class="bg-[#eeeeee] text-[#111111]">
      <SeoHead
        title={t(COPY.priceList.seoTitle)}
        description={t(COPY.priceList.seoDesc)}
        canonicalPath={getPriceListBasePath(locale())}
        alternates={{ es: "/es/tarifa-de-precios", en: "/en/price-list" }}
        image="/assets/images/hero-beauty.jpg"
        jsonLd={jsonLd()}
      />

      {/* Editorial dark hero */}
      <section
        data-seasonal-host="banner"
        class="relative overflow-hidden bg-[#111111] py-14 text-white sm:py-18 print:bg-white print:py-6 print:text-[#111111]"
      >
        <div
          class="pointer-events-none absolute -top-24 -right-24 h-96 w-96 rounded-full bg-[#56ab29]/20 blur-3xl print:hidden"
          aria-hidden="true"
        />
        <div
          class="pointer-events-none absolute -bottom-24 left-1/4 h-72 w-72 rounded-full bg-[#d3ff00]/10 blur-3xl print:hidden"
          aria-hidden="true"
        />

        <div class="relative mx-auto max-w-6xl px-2 sm:px-6 xl:px-8">
          <nav
            aria-label="Breadcrumb"
            class="flex items-center gap-2 text-xs text-stone-400 print:hidden"
          >
            <a href={getLocaleBasePath(locale())} class="transition-colors hover:text-white">
              {t(COPY.gallery.breadcrumbHome)}
            </a>
            <span aria-hidden="true">/</span>
            <span class="text-stone-200">{t(COPY.priceList.pageTitle)}</span>
          </nav>

          <div class="mt-5 max-w-2xl">
            <span class="inline-block rounded-full border border-[#d3ff00]/30 bg-[#d3ff00]/10 px-3.5 py-1 text-xs font-semibold tracking-wider text-[#d3ff00] uppercase">
              {t(COPY.priceList.eyebrow)}
            </span>
            <h1 class="font-display mt-4 text-4xl leading-none font-bold tracking-tight uppercase sm:text-5xl md:text-6xl">
              {t(COPY.priceList.pageTitle)}
            </h1>
            <p class="mt-4 text-sm leading-relaxed text-stone-300 md:text-base">
              {t(COPY.priceList.pageSubtitle)}
            </p>
          </div>

          {/* Instant search bar */}
          <div class="mt-8">
            <div class="relative max-w-xl">
              <input
                type="search"
                value={query()}
                onInput={(e) => handleQueryInput(e.currentTarget.value)}
                placeholder={t(COPY.priceList.searchPlaceholder)}
                aria-label={t(COPY.priceList.searchPlaceholder)}
                class="w-full rounded-2xl border border-white/15 bg-white/10 px-4 py-3 text-sm text-white placeholder:text-stone-400 focus:border-[#56ab29] focus:bg-white/15 focus:outline-none"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Price list menu body */}
      <section class="mx-auto max-w-6xl space-y-3 sm:space-y-8 px-2 sm:px-6 py-12 xl:px-8 print:space-y-6 print:py-4">
        <Suspense
          fallback={
            <div class="space-y-4">
              <For each={[1, 2, 3]}>
                {() => <div class="h-48 animate-pulse rounded-3xl bg-black/8" />}
              </For>
            </div>
          }
        >
          <Show
            when={totalMatchingCount() > 0}
            fallback={
              <div class="rounded-3xl border border-black/8 bg-white p-12 text-center text-sm text-[#666666]">
                {t(COPY.priceList.emptyResults)}
              </div>
            }
          >
            {/* Treatment categories */}
            <For each={groupedTreatments()}>
              {(group) => (
                <article class="overflow-hidden rounded-3xl border border-black/8 bg-white shadow-2xs print:break-inside-avoid print:rounded-none print:border-0 print:border-b print:border-black/15 print:shadow-none">
                  <header class="flex items-center justify-between gap-4 border-b border-black/8 bg-[#fafaf9] px-6 py-4 print:bg-transparent print:px-0">
                    <div>
                      <h2 class="font-display text-xl font-bold tracking-tight text-[#111111] uppercase sm:text-2xl">
                        <a href={group.href} class="transition-colors hover:text-[#36671b]">
                          {group.label}
                        </a>
                      </h2>
                    </div>
                    <span class="rounded-full bg-[#e6f4dd] px-3 py-1 text-xs font-semibold text-[#36671b] tabular-nums print:bg-transparent print:text-black">
                      {group.items.length} {t(COPY.priceList.servicesCountSuffix)}
                    </span>
                  </header>

                  <ul class="divide-y divide-black/6 px-6 print:px-0">
                    <For each={group.items}>
                      {(tr) => {
                        const hasPromo = () =>
                          tr.promoPrice !== undefined && tr.promoPrice < tr.price;
                        const effectivePrice = () => (hasPromo() ? tr.promoPrice! : tr.price);
                        const detailHref = () =>
                          getTreatmentHref(tr, allTreatments(), locale());
                        const bookHref = () =>
                          getBookingHref(locale(), { treatmentIds: [tr.id] });

                        return (
                          <li class="flex flex-col justify-between gap-3 py-4 sm:flex-row sm:items-center">
                            <div class="min-w-0 flex-1">
                              <div class="flex flex-wrap items-center gap-2">
                                <a
                                  href={detailHref()}
                                  class="text-sm font-semibold text-[#111111] transition-colors hover:text-[#36671b] sm:text-base"
                                >
                                  {getLocalizedTreatmentTitle(tr, locale())}
                                </a>
                                <Show when={hasPromo()}>
                                  <span class="rounded-full bg-[#111111] px-2 py-0.5 text-[10px] font-bold tracking-wider text-[#d3ff00] uppercase">
                                    {t(COPY.priceList.promoBadge)}
                                  </span>
                                </Show>
                              </div>
                              <Show when={tr.averageDuration > 0}>
                                <div class="mt-0.5 text-xs text-[#777777] tabular-nums">
                                  {tr.averageDuration} min
                                </div>
                              </Show>
                            </div>

                            <div class="flex shrink-0 items-center justify-between gap-4 sm:justify-end">
                              <div class="flex items-baseline gap-2 text-right">
                                <Show when={hasPromo()}>
                                  <span class="text-xs text-[#888888] tabular-nums line-through">
                                    {formatEuroPrice(tr.price)}
                                  </span>
                                </Show>
                                <span class="font-display text-lg font-bold text-[#111111] tabular-nums sm:text-xl">
                                  {formatEuroPrice(effectivePrice())}
                                </span>
                              </div>

                              <Show
                                when={tr.canBookOnline}
                                fallback={
                                  <span class="rounded-lg border border-black/10 px-3 py-1.5 text-[11px] font-medium text-[#777777] print:hidden">
                                    {t(COPY.priceList.onlineOnlyNote)}
                                  </span>
                                }
                              >
                                <a
                                  href={bookHref()}
                                  class="inline-flex shrink-0 items-center justify-center rounded-xl bg-[#111111] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#56ab29] print:hidden"
                                >
                                  {t(COPY.priceList.bookButton)}
                                </a>
                              </Show>
                            </div>
                          </li>
                        );
                      }}
                    </For>
                  </ul>
                </article>
              )}
            </For>

            {/* Bonuses & packs */}
            <Show when={filteredBonuses().length > 0}>
              <article class="overflow-hidden rounded-3xl border border-black/8 bg-white shadow-2xs print:break-inside-avoid print:rounded-none print:border-0 print:border-b print:border-black/15 print:shadow-none">
                <header class="flex items-center justify-between gap-4 border-b border-black/8 bg-[#fafaf9] px-6 py-4 print:bg-transparent print:px-0">
                  <h2 class="font-display text-xl font-bold tracking-tight text-[#111111] uppercase sm:text-2xl">
                    <a
                      href={getBonusesBasePath(locale())}
                      class="transition-colors hover:text-[#36671b]"
                    >
                      {t(COPY.priceList.bonusesSectionTitle)}
                    </a>
                  </h2>
                  <span class="rounded-full bg-[#e6f4dd] px-3 py-1 text-xs font-semibold text-[#36671b] tabular-nums">
                    {filteredBonuses().length}
                  </span>
                </header>

                <ul class="divide-y divide-black/6 px-6 print:px-0">
                  <For each={filteredBonuses()}>
                    {(bonus) => {
                      const savings = () =>
                        bonus.regularPrice && bonus.regularPrice > bonus.price
                          ? Math.round((bonus.regularPrice - bonus.price) * 100) / 100
                          : 0;
                      const sessionsText = () =>
                        `${bonus.totalSessions} ${
                          bonus.totalSessions === 1
                            ? t(COPY.priceList.sessionsSingle)
                            : t(COPY.priceList.sessionsPlural)
                        }`;

                      return (
                        <li class="flex flex-col justify-between gap-3 py-4 sm:flex-row sm:items-center">
                          <div class="min-w-0 flex-1">
                            <div class="flex flex-wrap items-center gap-2">
                              <a
                                href={getBonusHref(bonus, allBonuses(), locale())}
                                class="text-sm font-semibold text-[#111111] transition-colors hover:text-[#36671b] sm:text-base"
                              >
                                {getLocalizedBonusTitle(bonus, locale())}
                              </a>
                              <Show when={savings() > 0}>
                                <span class="rounded-full bg-[#e6f4dd] px-2.5 py-0.5 text-[10px] font-bold text-[#36671b]">
                                  {t(COPY.priceList.saveLabel)} {formatEuroPrice(savings())}
                                </span>
                              </Show>
                            </div>
                            <div class="mt-0.5 text-xs text-[#777777]">{sessionsText()}</div>
                          </div>

                          <div class="flex shrink-0 items-center justify-between gap-4 sm:justify-end">
                            <div class="flex items-baseline gap-2 text-right">
                              <Show when={savings() > 0 && bonus.regularPrice}>
                                {(reg) => (
                                  <span class="text-xs text-[#888888] tabular-nums line-through">
                                    {formatEuroPrice(reg())}
                                  </span>
                                )}
                              </Show>
                              <span class="font-display text-lg font-bold text-[#111111] tabular-nums sm:text-xl">
                                {formatEuroPrice(bonus.price)}
                              </span>
                            </div>

                            <a
                              href={getBonusHref(bonus, allBonuses(), locale())}
                              class="inline-flex shrink-0 items-center justify-center rounded-xl border border-black/15 px-3.5 py-2 text-xs font-semibold text-[#111111] transition-colors hover:border-[#56ab29] hover:bg-[#56ab29] hover:text-white print:hidden"
                            >
                              {t(COPY.priceList.viewButton)}
                            </a>
                          </div>
                        </li>
                      );
                    }}
                  </For>
                </ul>
              </article>
            </Show>

            {/* Beauty Parties */}
            <Show when={filteredBeautyParties().length > 0}>
              <article class="overflow-hidden rounded-3xl border border-black/8 bg-white shadow-2xs print:break-inside-avoid print:rounded-none print:border-0 print:border-b print:border-black/15 print:shadow-none">
                <header class="flex items-center justify-between gap-4 border-b border-black/8 bg-[#fafaf9] px-6 py-4 print:bg-transparent print:px-0">
                  <h2 class="font-display text-xl font-bold tracking-tight text-[#111111] uppercase sm:text-2xl">
                    <a
                      href={getBeautyPartiesBasePath(locale())}
                      class="transition-colors hover:text-[#36671b]"
                    >
                      {t(COPY.priceList.beautyPartiesSectionTitle)}
                    </a>
                  </h2>
                  <span class="rounded-full bg-[#feaeff]/35 px-3 py-1 text-xs font-semibold text-[#111111] tabular-nums">
                    {filteredBeautyParties().length}
                  </span>
                </header>

                <ul class="divide-y divide-black/6 px-6 print:px-0">
                  <For each={filteredBeautyParties()}>
                    {(party) => (
                      <li class="flex flex-col justify-between gap-3 py-4 sm:flex-row sm:items-center">
                        <div class="min-w-0 flex-1">
                          <a
                            href={getBeautyPartyHref(party, allBeautyParties(), locale())}
                            class="text-sm font-semibold text-[#111111] transition-colors hover:text-[#36671b] sm:text-base"
                          >
                            {getLocalizedBeautyPartyTitle(party, locale())}
                          </a>
                        </div>

                        <div class="flex shrink-0 items-center justify-between gap-4 sm:justify-end">
                          <span class="font-display text-lg font-bold text-[#111111] tabular-nums sm:text-xl">
                            {formatEuroPrice(party.price)}
                          </span>

                          <a
                            href={getBeautyPartyHref(party, allBeautyParties(), locale())}
                            class="inline-flex shrink-0 items-center justify-center rounded-xl border border-black/15 px-3.5 py-2 text-xs font-semibold text-[#111111] transition-colors hover:border-[#56ab29] hover:bg-[#56ab29] hover:text-white print:hidden"
                          >
                            {t(COPY.priceList.viewButton)}
                          </a>
                        </div>
                      </li>
                    )}
                  </For>
                </ul>
              </article>
            </Show>

            <p class="pt-2 text-center text-xs text-[#666666]">{t(COPY.priceList.vatIncluded)}</p>
          </Show>
        </Suspense>
      </section>
    </div>
  );
}
