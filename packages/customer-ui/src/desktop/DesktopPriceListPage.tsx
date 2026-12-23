import type { PublicBeautyParty, PublicBonus } from "@in-and-out/domain";
import { useSearchParams } from "@solidjs/router";
import { createEffect, createMemo, createSignal, For, Show, Suspense } from "solid-js";
import { useBeautyParties } from "./beautyPartiesStore";
import { useBonuses } from "./bonusesStore";
import { COPY, useLocale } from "./i18n";
import { PriceListBeautyPartiesSection } from "./priceList/PriceListBeautyPartiesSection";
import { PriceListBonusesSection } from "./priceList/PriceListBonusesSection";
import {
  buildPriceListOfferCatalogJsonLd,
  filterBeautyPartiesByTokens,
  filterBonusesByTokens,
  groupTreatmentsByCategory,
  tokenizePriceListQuery,
  type TreatmentGroup,
} from "./priceList/priceListCatalog";
import { PriceListHeroSection } from "./priceList/PriceListHeroSection";
import { PriceListTreatmentGroupCard } from "./priceList/PriceListTreatmentGroupCard";
import { SeoHead } from "./seo";
import { getPriceListBasePath, getTreatmentTypeTabs } from "./treatmentHelpers";
import { useTreatments } from "./treatmentsStore";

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

  const queryTokens = createMemo(() => tokenizePriceListQuery(query()));

  const allTreatments = () => treatmentsStore.treatments();
  const allBonuses = () => bonusesStore.bonuses();
  const allBeautyParties = () => beautyPartiesStore.beautyParties();

  const categoryTabs = createMemo(() => getTreatmentTypeTabs(allTreatments(), locale()));

  const groupedTreatments = createMemo<TreatmentGroup[]>(() =>
    groupTreatmentsByCategory({
      treatments: allTreatments(),
      tabs: categoryTabs(),
      tokens: queryTokens(),
      locale: locale(),
    }),
  );

  const filteredBonuses = createMemo<PublicBonus[]>(() =>
    filterBonusesByTokens({
      bonuses: allBonuses(),
      tokens: queryTokens(),
      locale: locale(),
    }),
  );

  const filteredBeautyParties = createMemo<PublicBeautyParty[]>(() =>
    filterBeautyPartiesByTokens({
      parties: allBeautyParties(),
      tokens: queryTokens(),
      locale: locale(),
    }),
  );

  const totalMatchingCount = createMemo(() => {
    const trCount = groupedTreatments().reduce((acc, g) => acc + g.items.length, 0);
    return trCount + filteredBonuses().length + filteredBeautyParties().length;
  });

  const jsonLd = createMemo(() =>
    buildPriceListOfferCatalogJsonLd({
      treatments: allTreatments(),
      locale: locale(),
      name: t(COPY.priceList.pageTitle),
      description: t(COPY.priceList.seoDesc),
    }),
  );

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

      <PriceListHeroSection query={query()} onQueryInput={handleQueryInput} />

      <section class="mx-auto max-w-6xl space-y-3 px-2 py-12 sm:space-y-8 sm:px-6 xl:px-8 print:space-y-6 print:py-4">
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
            <For each={groupedTreatments()}>
              {(group) => (
                <PriceListTreatmentGroupCard group={group} allTreatments={allTreatments()} />
              )}
            </For>

            <PriceListBonusesSection bonuses={filteredBonuses()} allBonuses={allBonuses()} />

            <PriceListBeautyPartiesSection
              parties={filteredBeautyParties()}
              allParties={allBeautyParties()}
            />

            <p class="pt-2 text-center text-xs text-[#666666]">{t(COPY.priceList.vatIncluded)}</p>
          </Show>
        </Suspense>
      </section>
    </div>
  );
}
