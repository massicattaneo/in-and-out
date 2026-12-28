import type { PublicTreatment } from "@in-and-out/domain";
import { Show } from "solid-js";
import { COPY, useLocale } from "../i18n";
import { PageHeroBanner } from "../PageHeroBanner";
import {
  getCategoryHref,
  getLocaleBasePath,
  getTreatmentsBasePath,
  type TreatmentTypeTab,
} from "../treatmentHelpers";

export interface TreatmentDetailBannerProps {
  treatment?: PublicTreatment;
  category?: TreatmentTypeTab;
  displayType: string;
  displayTitle: string;
}

export function TreatmentDetailBanner(props: TreatmentDetailBannerProps) {
  const { locale, t } = useLocale();

  const categoryHref = () => {
    if (props.treatment) return getCategoryHref(props.treatment, locale());
    if (props.category) return getCategoryHref(props.category, locale());
    return undefined;
  };

  return (
    <PageHeroBanner seasonalHost class="py-10 md:py-12">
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
          <Show when={categoryHref()}>
            {(href) => (
              <>
                <span aria-hidden="true">/</span>
                <a href={href()} class="transition-colors hover:text-[#142010]">
                  {props.displayType}
                </a>
              </>
            )}
          </Show>
          <Show when={props.treatment}>
            <>
              <span aria-hidden="true">/</span>
              <span class="font-semibold text-[#2d6912]">{props.displayTitle}</span>
            </>
          </Show>
        </nav>
      </div>
    </PageHeroBanner>
  );
}
