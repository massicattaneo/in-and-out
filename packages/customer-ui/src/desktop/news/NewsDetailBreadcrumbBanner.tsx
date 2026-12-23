import type { PublicNews } from "@in-and-out/domain";
import { Show } from "solid-js";
import { COPY, useLocale } from "../i18n";
import { getLocaleBasePath, getNewsBasePath } from "../treatmentHelpers";

export interface NewsDetailBreadcrumbBannerProps {
  item: PublicNews | undefined;
  displayTitle: string;
}

export function NewsDetailBreadcrumbBanner(props: NewsDetailBreadcrumbBannerProps) {
  const { locale, t } = useLocale();

  return (
    <section class="relative overflow-hidden bg-[#111111] py-10 text-white md:py-12">
      <div
        class="pointer-events-none absolute -top-24 -right-24 h-80 w-80 rounded-full bg-[#56ab29]/20 blur-3xl"
        aria-hidden="true"
      />
      <div class="relative mx-auto max-w-5xl px-2 sm:px-6 xl:px-8">
        <nav
          aria-label="Breadcrumb"
          class="flex flex-wrap items-center gap-2 text-xs text-stone-400"
        >
          <a href={getLocaleBasePath(locale())} class="transition-colors hover:text-white">
            {t(COPY.categories.homeBreadcrumb)}
          </a>
          <span aria-hidden="true">/</span>
          <a href={getNewsBasePath(locale())} class="transition-colors hover:text-white">
            {t(COPY.newsPage.breadcrumb)}
          </a>
          <Show when={props.item}>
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
