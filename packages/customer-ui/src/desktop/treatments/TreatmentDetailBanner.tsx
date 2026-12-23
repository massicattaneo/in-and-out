import type { PublicTreatment } from "@in-and-out/domain";
import { Show } from "solid-js";
import { COPY, useLocale } from "../i18n";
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
    <section
      data-seasonal-host="banner"
      class="relative overflow-hidden bg-[#111111] py-10 text-white md:py-12"
    >
      <div
        class="pointer-events-none absolute -top-24 -right-24 h-80 w-80 rounded-full bg-[#56ab29]/20 blur-3xl"
        aria-hidden="true"
      />
      <div class="relative mx-auto max-w-7xl px-2 sm:px-6 xl:px-8">
        <nav
          aria-label="Breadcrumb"
          class="flex flex-wrap items-center gap-2 text-xs text-stone-400"
        >
          <a href={getLocaleBasePath(locale())} class="transition-colors hover:text-white">
            {t(COPY.categories.homeBreadcrumb)}
          </a>
          <span aria-hidden="true">/</span>
          <a href={getTreatmentsBasePath(locale())} class="transition-colors hover:text-white">
            {t(COPY.categories.menuTitle)}
          </a>
          <Show when={categoryHref()}>
            {(href) => (
              <>
                <span aria-hidden="true">/</span>
                <a href={href()} class="transition-colors hover:text-white">
                  {props.displayType}
                </a>
              </>
            )}
          </Show>
          <Show when={props.treatment}>
            <>
              <span aria-hidden="true">/</span>
              <span class="text-[#d3ff00]">{props.displayTitle}</span>
            </>
          </Show>
        </nav>
      </div>
    </section>
  );
}
