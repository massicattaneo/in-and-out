import type { PublicTreatment } from "@in-and-out/domain";
import { RouterContext, useParams } from "@solidjs/router";
import { Show, Suspense, useContext } from "solid-js";
import { useCenters } from "./centersStore";
import { COPY, useLocale } from "./i18n";
import { SeoHead } from "./seo";
import {
  getBookingHref,
  getCategoryHref,
  getTreatmentHref,
  getTreatmentsBasePath,
  navigateInternalUrl,
  resolveTreatmentImage,
} from "./treatmentHelpers";
import { createTreatmentDetailState } from "./treatments/createTreatmentDetailState";
import { RelatedTreatmentsSection } from "./treatments/RelatedTreatmentsSection";
import { TreatmentDetailArticle } from "./treatments/TreatmentDetailArticle";
import { TreatmentDetailBanner } from "./treatments/TreatmentDetailBanner";

export interface DesktopTreatmentDetailPageProps {
  categorySlug?: string;
  treatmentSlug?: string;
  treatments?: PublicTreatment[];
  onBookTreatment?: (treatmentId: string) => void;
}

function DesktopTreatmentDetailPageContent(props: DesktopTreatmentDetailPageProps) {
  const { locale, t } = useLocale();
  const { selectedCenterId } = useCenters();
  const router = useContext(RouterContext);
  const state = createTreatmentDetailState(props);

  const handleBookTreatment = (treatmentId: string) => {
    if (props.onBookTreatment) {
      props.onBookTreatment(treatmentId);
      return;
    }
    navigateInternalUrl(
      router,
      getBookingHref(locale(), {
        treatmentIds: [treatmentId],
        centerId: selectedCenterId(),
      }),
    );
  };

  return (
    <>
      <Show when={state.treatment()}>
        {(current) => (
          <SeoHead
            title={`${state.displayTitle()} · ${state.displayType()} | In&Out Belleza Málaga`}
            description={state.seoDescription()}
            canonicalPath={state.canonicalPath()}
            alternates={{
              es: getTreatmentHref(current(), state.treatments(), "es"),
              en: getTreatmentHref(current(), state.treatments(), "en"),
            }}
            image={resolveTreatmentImage(current())}
            ogType="product"
            jsonLd={state.jsonLd()}
          />
        )}
      </Show>

      <TreatmentDetailBanner
        treatment={state.treatment()}
        category={state.category()}
        displayType={state.displayType()}
        displayTitle={state.displayTitle()}
      />

      <section class="mx-auto max-w-7xl px-2 py-12 sm:px-6 xl:px-8">
        <Show
          when={!state.hasError()}
          fallback={
            <div class="rounded-3xl border border-black/8 bg-white p-10 text-center">
              <p class="text-sm text-[#7d7d7d]">{t(COPY.categories.error)}</p>
              <button
                type="button"
                onClick={() => state.refetch()}
                class="mt-4 cursor-pointer rounded-xl bg-[#111111] px-4 py-2 text-xs font-semibold text-white hover:bg-[#56ab29]"
              >
                {t(COPY.categories.retry)}
              </button>
            </div>
          }
        >
          <Show
            when={!state.isLoading() || state.treatments().length > 0}
            fallback={
              <div class="rounded-3xl border border-black/8 bg-white p-10 text-center text-sm text-[#7d7d7d]">
                {t(COPY.categories.loading)}
              </div>
            }
          >
            <Show
              when={state.treatment()}
              fallback={
                <div class="rounded-3xl border border-black/8 bg-white p-10 text-center">
                  <h1 class="font-display text-2xl font-bold text-[#111111] uppercase">
                    {t(COPY.categories.treatmentNotFoundTitle)}
                  </h1>
                  <p class="mt-2 text-sm text-[#7d7d7d]">
                    {t(COPY.categories.treatmentNotFoundDesc)}
                  </p>
                  <div class="mt-6 flex flex-wrap justify-center gap-3">
                    <Show when={state.category()}>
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
                    <TreatmentDetailArticle
                      treatment={current()}
                      displayTitle={state.displayTitle()}
                      displayType={state.displayType()}
                      cleanDescription={state.cleanDescription()}
                      effectivePrice={state.effectivePrice()}
                      backCategoryHref={backCategoryHref()}
                      isInCart={state.isInCart()}
                      onBookTreatment={() => handleBookTreatment(current().id)}
                      onAddToCart={state.handleAddToCart}
                    />

                    <RelatedTreatmentsSection
                      relatedTreatments={state.relatedTreatments()}
                      backCategoryHref={backCategoryHref()}
                      onBookTreatment={props.onBookTreatment}
                    />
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
          <div class="mx-auto max-w-7xl px-2 py-16 text-center text-sm text-[#7d7d7d] sm:px-6 xl:px-8">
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
