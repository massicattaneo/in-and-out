import type { PublicBeautyParty } from "@in-and-out/domain";
import { Show } from "solid-js";
import { getBeautyPartiesBasePath } from "../beautyPartyHelpers";
import { COPY, useLocale } from "../i18n";
import { PageHeroBanner } from "../PageHeroBanner";
import { getLocaleBasePath } from "../treatmentHelpers";

export interface BeautyPartyDetailBannerProps {
  party?: PublicBeautyParty;
  displayTitle: string;
}

export function BeautyPartyDetailBanner(props: BeautyPartyDetailBannerProps) {
  const { locale, t } = useLocale();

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
          <a href={getBeautyPartiesBasePath(locale())} class="transition-colors hover:text-[#142010]">
            Beauty Parties
          </a>
          <Show when={props.party}>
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
