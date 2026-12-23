import type { PublicTreatment } from "@in-and-out/domain";
import { createMemo, Show, Suspense } from "solid-js";
import { useCustomerPlatform } from "../CustomerHomePage";
import { COPY, useLocale } from "./i18n";
import { SeoHead } from "./seo";
import { getLocaleBasePath, getTreatmentTypeTabs, getTreatmentsBasePath } from "./treatmentHelpers";
import {
  MostRequestedTreatmentsSection,
  PromoTreatmentsSection,
  TreatmentCategoriesSection,
} from "./treatments/TreatmentsCatalogSections";
import { useTreatments } from "./treatmentsStore";

export interface DesktopTreatmentsPageProps {
  treatments?: PublicTreatment[];
  mostRequested?: PublicTreatment[];
  onBookTreatment?: (treatmentId: string) => void;
}

function TreatmentsCatalogBanner(props: { treatmentsCount: number }) {
  const { locale, t } = useLocale();

  return (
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

          <Show when={props.treatmentsCount > 0}>
            <div class="inline-flex shrink-0 items-center gap-2 self-start rounded-full border border-white/15 bg-white/8 px-4 py-2 text-xs font-semibold text-white md:self-auto">
              <span class="h-2 w-2 rounded-full bg-[#56ab29]" aria-hidden="true" />
              <span>
                {props.treatmentsCount} {t(COPY.categories.treatmentsCount)}
              </span>
            </div>
          </Show>
        </div>
      </div>
    </section>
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
      <TreatmentsCatalogBanner treatmentsCount={treatments().length} />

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
              <PromoTreatmentsSection
                promoTreatments={promoTreatments()}
                allTreatments={treatments()}
                onBookTreatment={props.onBookTreatment}
              />
              <MostRequestedTreatmentsSection
                treatments={mostRequested()}
                onBookTreatment={props.onBookTreatment}
              />
              <TreatmentCategoriesSection categories={categories()} />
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
