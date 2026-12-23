import type { PublicBonus } from "@in-and-out/domain";
import { createMemo, createSignal, For, Show, Suspense } from "solid-js";
import { BonusCard } from "./bonuses/BonusCard";
import {
  buildBonusCategoryTabs,
  buildBonusesOfferCatalogJsonLd,
  filterBonusesCatalog,
} from "./bonuses/bonusesCatalog";
import { BonusesFilterBar } from "./bonuses/BonusesFilterBar";
import { BonusesGiftBanner } from "./bonuses/BonusesGiftBanner";
import { BonusesHeroBanner } from "./bonuses/BonusesHeroBanner";
import { useBonuses } from "./bonusesStore";
import { COPY, useLocale } from "./i18n";
import { SeoHead } from "./seo";
import { getBonusesBasePath } from "./treatmentHelpers";

export interface DesktopBonusesPageProps {
  bonuses?: PublicBonus[];
}

function DesktopBonusesPageContent(props: DesktopBonusesPageProps) {
  const { locale, t } = useLocale();
  const bonusesStore = useBonuses();

  const [searchQuery, setSearchQuery] = createSignal("");
  const [selectedCategory, setSelectedCategory] = createSignal("all");

  const bonuses = () => props.bonuses ?? bonusesStore.bonuses();
  const isLoading = () => (props.bonuses ? false : bonusesStore.loading());
  const hasError = () => (props.bonuses ? false : Boolean(bonusesStore.error()));

  const categories = createMemo(() => buildBonusCategoryTabs(bonuses(), locale()));

  const filteredBonuses = createMemo(() =>
    filterBonusesCatalog({
      bonuses: bonuses(),
      category: selectedCategory(),
      query: searchQuery(),
      locale: locale(),
    }),
  );

  const jsonLd = createMemo(() =>
    buildBonusesOfferCatalogJsonLd({
      bonuses: bonuses(),
      locale: locale(),
      name: t(COPY.bonusesPage.title),
      description: t(COPY.bonusesPage.seoDesc),
    }),
  );

  const resetFilters = () => {
    setSearchQuery("");
    setSelectedCategory("all");
  };

  return (
    <>
      <SeoHead
        title={t(COPY.bonusesPage.seoTitle)}
        description={t(COPY.bonusesPage.seoDesc)}
        canonicalPath={getBonusesBasePath(locale())}
        alternates={{ es: "/es/bonos", en: "/en/packs" }}
        image="/assets/images/treatment-indiba.jpg"
        jsonLd={jsonLd()}
      />

      <BonusesHeroBanner bonusesCount={bonuses().length} />

      <section class="mx-auto max-w-7xl px-2 py-12 sm:px-6 xl:px-8">
        <Show
          when={!hasError()}
          fallback={
            <div class="rounded-3xl border border-black/8 bg-white p-10 text-center">
              <p class="text-sm text-[#7d7d7d]">{t(COPY.bonusesPage.error)}</p>
              <button
                type="button"
                onClick={() => bonusesStore.refetch()}
                class="mt-4 cursor-pointer rounded-xl bg-[#111111] px-4 py-2 text-xs font-semibold text-white hover:bg-[#56ab29]"
              >
                {t(COPY.bonusesPage.retry)}
              </button>
            </div>
          }
        >
          <Show
            when={!isLoading() || bonuses().length > 0}
            fallback={
              <div class="rounded-3xl border border-black/8 bg-white p-10 text-center text-sm text-[#7d7d7d]">
                {t(COPY.bonusesPage.loading)}
              </div>
            }
          >
            <BonusesFilterBar
              searchQuery={searchQuery()}
              onSearchChange={setSearchQuery}
              selectedCategory={selectedCategory()}
              onCategoryChange={setSelectedCategory}
              categories={categories()}
              totalCount={bonuses().length}
            />

            <Show
              when={filteredBonuses().length > 0}
              fallback={
                <div class="mt-8 rounded-3xl border border-black/8 bg-white p-10 text-center">
                  <p class="text-sm text-[#7d7d7d]">{t(COPY.bonusesPage.empty)}</p>
                  <Show when={searchQuery().trim().length > 0 || selectedCategory() !== "all"}>
                    <button
                      type="button"
                      onClick={resetFilters}
                      class="mt-4 cursor-pointer rounded-xl bg-[#111111] px-4 py-2 text-xs font-semibold text-white hover:bg-[#56ab29]"
                    >
                      {t(COPY.bonusesPage.resetFilters)}
                    </button>
                  </Show>
                </div>
              }
            >
              <div class="mt-8 grid grid-cols-1 gap-3 sm:gap-6 md:grid-cols-2 lg:grid-cols-3">
                <For each={filteredBonuses()}>
                  {(bonus) => <BonusCard bonus={bonus} allBonuses={bonuses()} />}
                </For>
              </div>
            </Show>
          </Show>
        </Show>

        <BonusesGiftBanner />
      </section>
    </>
  );
}

/** Dedicated page displaying multi-session beauty bonus packs loaded from MongoDB `bonusCards`. */
export function DesktopBonusesPage(props: DesktopBonusesPageProps) {
  const { t } = useLocale();
  return (
    <div class="bg-[#eeeeee] text-[#111111]">
      <Suspense
        fallback={
          <div class="mx-auto max-w-7xl px-2 py-16 text-center text-sm text-[#7d7d7d] sm:px-6 xl:px-8">
            {t(COPY.bonusesPage.loading)}
          </div>
        }
      >
        <DesktopBonusesPageContent {...props} />
      </Suspense>
    </div>
  );
}
