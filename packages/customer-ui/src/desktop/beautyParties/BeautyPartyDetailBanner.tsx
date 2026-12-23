import type { PublicBeautyParty } from "@in-and-out/domain";
import { Show } from "solid-js";
import { getBeautyPartiesBasePath } from "../beautyPartyHelpers";
import { COPY, useLocale } from "../i18n";
import { getLocaleBasePath } from "../treatmentHelpers";

export interface BeautyPartyDetailBannerProps {
  party?: PublicBeautyParty;
  displayTitle: string;
}

export function BeautyPartyDetailBanner(props: BeautyPartyDetailBannerProps) {
  const { locale, t } = useLocale();

  return (
    <section
      data-seasonal-host="banner"
      class="relative overflow-hidden bg-[#111111] py-10 text-white md:py-12"
    >
      <div
        class="pointer-events-none absolute -top-24 -right-24 h-80 w-80 rounded-full bg-[#feaeff]/18 blur-3xl"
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
          <a href={getBeautyPartiesBasePath(locale())} class="transition-colors hover:text-white">
            Beauty Parties
          </a>
          <Show when={props.party}>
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
