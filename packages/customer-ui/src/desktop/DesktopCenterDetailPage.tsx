import type { PublicCenter, PublicTreatment } from "@in-and-out/domain";
import { RouterContext, useParams } from "@solidjs/router";
import { createMemo, Show, Suspense, useContext } from "solid-js";
import { findCenterBySlug, getCenterDisplayName, getCenterImage } from "./centerHelpers";
import {
  CenterDetailHero,
  CenterFaqAndSiblingsSection,
  CenterInfoAndHoursCard,
  CenterTreatmentsShowcase,
} from "./centers/CenterDetailSections";
import { getCenterFaqs, getCenterSeoProfile } from "./centers/centerSeoContent";
import { useCenters } from "./centersStore";
import { COPY, useLocale } from "./i18n";
import { buildCenterDetailJsonLd } from "./localSeoJsonLd";
import { SeoHead } from "./seo";
import {
  getBookingHref,
  getCenterDetailHref,
  getLocaleBasePath,
  getTreatmentTypeTabs,
  navigateInternalUrl,
} from "./treatmentHelpers";
import { useTreatments } from "./treatmentsStore";

export interface DesktopCenterDetailPageProps {
  centerSlug?: string;
  centers?: PublicCenter[];
  treatments?: PublicTreatment[];
  onBookCenter?: (centerId: string) => void;
}

function DesktopCenterDetailPageContent(props: DesktopCenterDetailPageProps) {
  const { locale, t } = useLocale();
  const centersStore = useCenters();
  const treatmentsStore = useTreatments();
  const router = useContext(RouterContext);

  const centers = () => props.centers ?? centersStore.centers();
  const treatments = () => props.treatments ?? treatmentsStore.treatments();
  const isLoading = () => (props.centers ? false : centersStore.loading());
  const center = createMemo(() => findCenterBySlug(centers(), props.centerSlug ?? ""));
  const otherCenters = createMemo(() => {
    const active = center();
    return active ? centers().filter((item) => item.id !== active.id) : centers();
  });
  const categories = createMemo(() => getTreatmentTypeTabs(treatments(), locale()));

  const handleBookCenter = (centerId: string) => {
    if (props.onBookCenter) {
      props.onBookCenter(centerId);
      return;
    }
    navigateInternalUrl(router, getBookingHref(locale(), { centerId }));
  };

  return (
    <Show
      when={center()}
      fallback={
        <section class="mx-auto max-w-4xl px-4 py-20 text-center">
          <Show
            when={!isLoading()}
            fallback={<p class="text-sm text-[#7d7d7d]">{t(COPY.centers.loading)}</p>}
          >
            <div class="rounded-3xl border border-black/8 bg-white p-10">
              <h1 class="font-display text-2xl font-bold text-[#111111] uppercase">
                {locale() === "en" ? "Studio not found" : "Centro no encontrado"}
              </h1>
              <p class="mt-2 text-sm text-[#7d7d7d]">
                {locale() === "en"
                  ? "Explore our 3 beauty studios in Málaga from the home page."
                  : "Descubre nuestros 3 centros de belleza en Málaga desde la página principal."}
              </p>
              <a
                href={`${getLocaleBasePath(locale())}#centers`}
                class="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#111111] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#56ab29]"
              >
                <span>{t(COPY.footer.centersTitle)}</span>
              </a>
            </div>
          </Show>
        </section>
      }
    >
      {(activeCenter) => {
        const profile = createMemo(() => getCenterSeoProfile(activeCenter()));
        const faqs = createMemo(() => getCenterFaqs(activeCenter(), locale()));
        const canonicalPath = () => getCenterDetailHref(activeCenter().id, locale());

        return (
          <>
            <SeoHead
              title={profile().seoTitle[locale()]}
              description={profile().metaDescription[locale()]}
              canonicalPath={canonicalPath()}
              alternates={{
                es: getCenterDetailHref(activeCenter().id, "es"),
                en: getCenterDetailHref(activeCenter().id, "en"),
              }}
              image={getCenterImage(activeCenter().id)}
              jsonLd={buildCenterDetailJsonLd({
                center: activeCenter(),
                categories: categories(),
                faqs: faqs(),
                locale: locale(),
              })}
            />

            <CenterDetailHero center={activeCenter()} profile={profile()} />

            <section class="mx-auto max-w-7xl px-2 py-12 sm:px-6 xl:px-8">
              <CenterInfoAndHoursCard
                center={activeCenter()}
                profile={profile()}
                onBook={() => handleBookCenter(activeCenter().id)}
              />

              <CenterTreatmentsShowcase
                centerName={getCenterDisplayName(activeCenter())}
                categories={categories()}
              />

              <CenterFaqAndSiblingsSection faqs={faqs()} otherCenters={otherCenters()} />
            </section>
          </>
        );
      }}
    </Show>
  );
}

function RoutedCenterDetailPageContent(props: Omit<DesktopCenterDetailPageProps, "centerSlug">) {
  const params = useParams<{ centerSlug: string }>();
  return (
    <DesktopCenterDetailPageContent
      centerSlug={params.centerSlug ?? ""}
      centers={props.centers}
      treatments={props.treatments}
      onBookCenter={props.onBookCenter}
    />
  );
}

/** Dedicated Local SEO landing page for an individual In&Out Belleza Málaga studio. */
export function DesktopCenterDetailPage(props: DesktopCenterDetailPageProps) {
  const { t } = useLocale();
  return (
    <div class="bg-[#eeeeee] text-[#111111]">
      <Suspense
        fallback={
          <div class="mx-auto max-w-7xl px-2 py-16 text-center text-sm text-[#7d7d7d] sm:px-6 xl:px-8">
            {t(COPY.centers.loading)}
          </div>
        }
      >
        <Show
          when={props.centerSlug !== undefined}
          fallback={
            <RoutedCenterDetailPageContent
              centers={props.centers}
              treatments={props.treatments}
              onBookCenter={props.onBookCenter}
            />
          }
        >
          <DesktopCenterDetailPageContent
            centerSlug={props.centerSlug}
            centers={props.centers}
            treatments={props.treatments}
            onBookCenter={props.onBookCenter}
          />
        </Show>
      </Suspense>
    </div>
  );
}
