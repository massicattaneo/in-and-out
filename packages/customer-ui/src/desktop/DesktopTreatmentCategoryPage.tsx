import type { PublicTreatment } from "@in-and-out/domain";
import { useParams } from "@solidjs/router";
import { createMemo, For, Show, Suspense } from "solid-js";
import { COPY, useLocale } from "./i18n";
import { PageHeroBanner } from "./PageHeroBanner";
import { SeoHead } from "./seo";
import { TreatmentCard } from "./TreatmentCard";
import {
  findCategoryBySlug,
  getCategoryHref,
  getLocaleBasePath,
  getTreatmentTypeTabs,
  getTreatmentsBasePath,
  type TreatmentTypeTab,
} from "./treatmentHelpers";
import {
  buildCategoryHeading,
  buildCategoryJsonLd,
  buildCategorySeoDescription,
  buildCategorySeoTitle,
  findMinCategoryPrice,
} from "./treatments/treatmentCategorySeo";
import { TreatmentCategorySeoSection } from "./treatments/TreatmentCategorySeoSection";
import { useTreatments } from "./treatmentsStore";

export interface DesktopTreatmentCategoryPageProps {
  categorySlug?: string;
  treatments?: PublicTreatment[];
  onBookTreatment?: (treatmentId: string) => void;
}

function TreatmentCategoryHero(props: { activeCategory?: TreatmentTypeTab }) {
  const { locale, t } = useLocale();

  return (
    <PageHeroBanner seasonalHost class="py-12 md:py-14">
      <div class="relative mx-auto max-w-7xl px-2 sm:px-6 xl:px-8">
        <nav
          aria-label="Breadcrumb"
          class="flex flex-wrap items-center gap-2 text-xs text-[#3b5233]"
        >
          <a href={getLocaleBasePath(locale())} class="transition-colors hover:text-[#142010]">
            {t(COPY.categories.homeBreadcrumb)}
          </a>
          <span aria-hidden="true">/</span>
          <a href={getTreatmentsBasePath(locale())} class="transition-colors hover:text-[#142010]">
            {t(COPY.categories.menuTitle)}
          </a>
          <Show when={props.activeCategory}>
            {(cat) => (
              <>
                <span aria-hidden="true">/</span>
                <span class="font-semibold text-[#2d6912]">{cat().displayType}</span>
              </>
            )}
          </Show>
        </nav>

        <div class="mt-5 flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div>
            <a
              href={getTreatmentsBasePath(locale())}
              class="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2d6912] transition-colors hover:text-[#142010]"
            >
              <span aria-hidden="true">←</span>
              <span>{t(COPY.categories.backToMenu)}</span>
            </a>
            <h1 class="font-display mt-3 text-3xl font-bold tracking-tight text-[#142010] uppercase md:text-5xl">
              {props.activeCategory
                ? buildCategoryHeading(props.activeCategory, locale())
                : t(COPY.categories.menuTitle)}
            </h1>
          </div>

          <Show when={props.activeCategory}>
            {(cat) => (
              <div class="flex flex-wrap items-center gap-2 self-start md:self-auto">
                <span class="inline-flex items-center gap-2 rounded-full border border-[#1c2e16]/12 bg-white/75 px-4 py-2 text-xs font-semibold text-[#142010] shadow-2xs backdrop-blur-md">
                  <span class="h-2 w-2 rounded-full bg-[#56ab29]" aria-hidden="true" />
                  <span>
                    {cat().count} {t(COPY.categories.treatmentsCount)}
                  </span>
                </span>
                <Show when={cat().promoCount > 0}>
                  <span class="rounded-full bg-[#56ab29] px-3 py-2 text-xs font-semibold text-white">
                    {cat().promoCount} {t(COPY.categories.inPromo)}
                  </span>
                </Show>
              </div>
            )}
          </Show>
        </div>
      </div>
    </PageHeroBanner>
  );
}

function TreatmentCategorySwitcher(props: {
  categories: TreatmentTypeTab[];
  activeCategory?: TreatmentTypeTab;
  totalCount: number;
}) {
  const { locale, t } = useLocale();

  return (
    <Show when={props.categories.length > 0}>
      <div class="mb-8 flex flex-wrap gap-2">
        <a
          href={getTreatmentsBasePath(locale())}
          class="rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-[#555555] ring-1 ring-black/10 transition-colors hover:text-[#111111]"
        >
          {t(COPY.categories.allFilter)} ({props.totalCount})
        </a>
        <For each={props.categories}>
          {(tab) => {
            const isActive = () => props.activeCategory?.type === tab.type;
            return (
              <a
                href={getCategoryHref(tab, locale())}
                aria-current={isActive() ? "page" : undefined}
                class={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  isActive()
                    ? "bg-[#111111] text-white"
                    : "bg-white text-[#555555] ring-1 ring-black/10 hover:text-[#111111]"
                }`}
              >
                {tab.displayType} ({tab.count})
              </a>
            );
          }}
        </For>
      </div>
    </Show>
  );
}

function DesktopTreatmentCategoryPageContent(props: DesktopTreatmentCategoryPageProps) {
  const { locale, t } = useLocale();
  const treatmentsStore = useTreatments();

  const treatments = () => props.treatments ?? treatmentsStore.treatments();
  const isLoading = () => (props.treatments ? false : treatmentsStore.loading());
  const hasError = () => (props.treatments ? false : Boolean(treatmentsStore.error()));

  const categories = createMemo(() => getTreatmentTypeTabs(treatments(), locale()));
  const activeCategory = createMemo(() =>
    findCategoryBySlug(treatments(), props.categorySlug ?? "", locale()),
  );
  const categoryTreatments = createMemo(() => {
    const cat = activeCategory();
    if (!cat) return [];
    return treatments().filter((tr) => tr.type === cat.type);
  });

  const minPrice = createMemo(() => findMinCategoryPrice(categoryTreatments()));

  return (
    <>
      <Show when={activeCategory()}>
        {(cat) => (
          <SeoHead
            title={buildCategorySeoTitle({
              category: cat(),
              minPrice: minPrice(),
              locale: locale(),
            })}
            description={buildCategorySeoDescription({
              category: cat(),
              minPrice: minPrice(),
              locale: locale(),
            })}
            canonicalPath={getCategoryHref(cat(), locale())}
            alternates={{
              es: getCategoryHref(cat(), "es"),
              en: getCategoryHref(cat(), "en"),
            }}
            image={cat().image}
            jsonLd={buildCategoryJsonLd({
              category: cat(),
              categoryTreatments: categoryTreatments(),
              allTreatments: treatments(),
              locale: locale(),
            })}
          />
        )}
      </Show>

      <TreatmentCategoryHero activeCategory={activeCategory()} />

      <section class="mx-auto max-w-7xl px-2 py-12 sm:px-6 xl:px-8">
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
            {/* Quick category subpage switcher */}
            <TreatmentCategorySwitcher
              categories={categories()}
              activeCategory={activeCategory()}
              totalCount={treatments().length}
            />

            <Show
              when={activeCategory() && categoryTreatments().length > 0}
              fallback={
                <div class="rounded-3xl border border-black/8 bg-white p-10 text-center">
                  <h2 class="font-display text-xl font-bold text-[#111111] uppercase">
                    {t(COPY.categories.categoryNotFoundTitle)}
                  </h2>
                  <p class="mt-2 text-sm text-[#7d7d7d]">
                    {t(COPY.categories.categoryNotFoundDesc)}
                  </p>
                  <a
                    href={getTreatmentsBasePath(locale())}
                    class="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#111111] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#56ab29]"
                  >
                    <span aria-hidden="true">←</span>
                    <span>{t(COPY.categories.backToMenu)}</span>
                  </a>
                </div>
              }
            >
              <div class="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                <For each={categoryTreatments()}>
                  {(treatment) => (
                    <TreatmentCard treatment={treatment} onBookTreatment={props.onBookTreatment} />
                  )}
                </For>
              </div>

              <Show when={activeCategory()}>
                {(cat) => <TreatmentCategorySeoSection category={cat()} />}
              </Show>
            </Show>
          </Show>
        </Show>
      </section>
    </>
  );
}

function RoutedTreatmentCategoryPageContent(
  props: Omit<DesktopTreatmentCategoryPageProps, "categorySlug">,
) {
  const params = useParams<{ categorySlug: string }>();
  return (
    <DesktopTreatmentCategoryPageContent
      categorySlug={params.categorySlug ?? ""}
      treatments={props.treatments}
      onBookTreatment={props.onBookTreatment}
    />
  );
}

/** Dedicated subpage displaying all treatments within a single selected treatment category. */
export function DesktopTreatmentCategoryPage(props: DesktopTreatmentCategoryPageProps) {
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
        <Show
          when={props.categorySlug !== undefined}
          fallback={
            <RoutedTreatmentCategoryPageContent
              treatments={props.treatments}
              onBookTreatment={props.onBookTreatment}
            />
          }
        >
          <DesktopTreatmentCategoryPageContent
            categorySlug={props.categorySlug}
            treatments={props.treatments}
            onBookTreatment={props.onBookTreatment}
          />
        </Show>
      </Suspense>
    </div>
  );
}
