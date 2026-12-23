import type { PublicBeautyParty } from "@in-and-out/domain";
import { useParams } from "@solidjs/router";
import { Show, Suspense } from "solid-js";
import { BeautyPartyDetailArticle } from "./beautyParties/BeautyPartyDetailArticle";
import { BeautyPartyDetailBanner } from "./beautyParties/BeautyPartyDetailBanner";
import { createBeautyPartyDetailState } from "./beautyParties/createBeautyPartyDetailState";
import { RelatedBeautyPartiesSection } from "./beautyParties/RelatedBeautyPartiesSection";
import { getBeautyPartiesBasePath, getBeautyPartyHref } from "./beautyPartyHelpers";
import { COPY, useLocale } from "./i18n";
import { SeoHead } from "./seo";

export interface DesktopBeautyPartyDetailPageProps {
  partySlug?: string;
  beautyParties?: PublicBeautyParty[];
  onBookParty?: (partyId: string) => void;
}

function DesktopBeautyPartyDetailPageContent(props: DesktopBeautyPartyDetailPageProps) {
  const { locale, t } = useLocale();
  const state = createBeautyPartyDetailState(props);

  return (
    <>
      <Show when={state.party()}>
        {(current) => (
          <SeoHead
            title={`${state.displayTitle()} · Beauty Parties | In&Out Belleza Málaga`}
            description={state.seoDescription()}
            canonicalPath={state.canonicalPath()}
            alternates={{
              es: getBeautyPartyHref(current(), state.parties(), "es"),
              en: getBeautyPartyHref(current(), state.parties(), "en"),
            }}
            image={state.resolvedSrc()}
            ogType="product"
            jsonLd={state.jsonLd()}
          />
        )}
      </Show>

      <BeautyPartyDetailBanner party={state.party()} displayTitle={state.displayTitle()} />

      <section class="mx-auto max-w-7xl px-2 py-12 sm:px-6 xl:px-8">
        <Show
          when={!state.hasError()}
          fallback={
            <div class="rounded-3xl border border-black/8 bg-white p-10 text-center">
              <p class="text-sm text-[#7d7d7d]">{t(COPY.partiesPage.error)}</p>
              <button
                type="button"
                onClick={() => state.refetch()}
                class="mt-4 cursor-pointer rounded-xl bg-[#111111] px-4 py-2 text-xs font-semibold text-white hover:bg-[#56ab29]"
              >
                {t(COPY.partiesPage.retry)}
              </button>
            </div>
          }
        >
          <Show
            when={!state.isLoading() || state.parties().length > 0}
            fallback={
              <div class="rounded-3xl border border-black/8 bg-white p-10 text-center text-sm text-[#7d7d7d]">
                {t(COPY.partiesPage.loading)}
              </div>
            }
          >
            <Show
              when={state.party()}
              fallback={
                <div class="rounded-3xl border border-black/8 bg-white p-10 text-center">
                  <h1 class="font-display text-2xl font-bold text-[#111111] uppercase">
                    {t(COPY.partiesPage.notFoundTitle)}
                  </h1>
                  <p class="mt-2 text-sm text-[#7d7d7d]">{t(COPY.partiesPage.notFoundDesc)}</p>
                  <div class="mt-6 flex justify-center">
                    <a
                      href={getBeautyPartiesBasePath(locale())}
                      class="inline-flex items-center gap-2 rounded-xl bg-[#111111] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#56ab29]"
                    >
                      <span aria-hidden="true">←</span>
                      <span>{t(COPY.partiesPage.backToParties)}</span>
                    </a>
                  </div>
                </div>
              }
            >
              {(current) => (
                <>
                  <BeautyPartyDetailArticle
                    party={current()}
                    displayTitle={state.displayTitle()}
                    inclusions={state.inclusions()}
                    imgSrc={state.imgSrc()}
                    isInCart={state.isInCart()}
                    onImageError={state.handleImageError}
                    onAddToCart={state.handleAddToCart}
                    onBookParty={props.onBookParty}
                  />

                  <RelatedBeautyPartiesSection
                    otherParties={state.otherParties()}
                    allParties={state.parties()}
                  />
                </>
              )}
            </Show>
          </Show>
        </Show>
      </section>
    </>
  );
}

function RoutedBeautyPartyDetailPageContent(
  props: Omit<DesktopBeautyPartyDetailPageProps, "partySlug">,
) {
  const params = useParams<{ partySlug: string }>();
  return (
    <DesktopBeautyPartyDetailPageContent
      partySlug={params.partySlug ?? ""}
      beautyParties={props.beautyParties}
      onBookParty={props.onBookParty}
    />
  );
}

/** SEO-ready individual beauty party detail page displaying DB photo, included treatments, pricing, bag action, and Schema.org Service JSON-LD. */
export function DesktopBeautyPartyDetailPage(props: DesktopBeautyPartyDetailPageProps) {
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
        <Show
          when={props.partySlug !== undefined}
          fallback={
            <RoutedBeautyPartyDetailPageContent
              beautyParties={props.beautyParties}
              onBookParty={props.onBookParty}
            />
          }
        >
          <DesktopBeautyPartyDetailPageContent
            partySlug={props.partySlug}
            beautyParties={props.beautyParties}
            onBookParty={props.onBookParty}
          />
        </Show>
      </Suspense>
    </div>
  );
}
