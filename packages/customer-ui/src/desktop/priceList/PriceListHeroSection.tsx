import { COPY, useLocale } from "../i18n";
import { getLocaleBasePath } from "../treatmentHelpers";

export interface PriceListHeroSectionProps {
  query: string;
  onQueryInput: (next: string) => void;
}

export function PriceListHeroSection(props: PriceListHeroSectionProps) {
  const { locale, t } = useLocale();

  return (
    <section
      data-seasonal-host="banner"
      class="relative overflow-hidden bg-[#111111] py-14 text-white sm:py-18 print:bg-white print:py-6 print:text-[#111111]"
    >
      <div
        class="pointer-events-none absolute -top-24 -right-24 h-96 w-96 rounded-full bg-[#56ab29]/20 blur-3xl print:hidden"
        aria-hidden="true"
      />
      <div
        class="pointer-events-none absolute -bottom-24 left-1/4 h-72 w-72 rounded-full bg-[#d3ff00]/10 blur-3xl print:hidden"
        aria-hidden="true"
      />

      <div class="relative mx-auto max-w-6xl px-2 sm:px-6 xl:px-8">
        <nav
          aria-label="Breadcrumb"
          class="flex items-center gap-2 text-xs text-stone-400 print:hidden"
        >
          <a href={getLocaleBasePath(locale())} class="transition-colors hover:text-white">
            {t(COPY.gallery.breadcrumbHome)}
          </a>
          <span aria-hidden="true">/</span>
          <span class="text-stone-200">{t(COPY.priceList.pageTitle)}</span>
        </nav>

        <div class="mt-5 max-w-2xl">
          <span class="inline-block rounded-full border border-[#d3ff00]/30 bg-[#d3ff00]/10 px-3.5 py-1 text-xs font-semibold tracking-wider text-[#d3ff00] uppercase">
            {t(COPY.priceList.eyebrow)}
          </span>
          <h1 class="font-display mt-4 text-4xl leading-none font-bold tracking-tight uppercase sm:text-5xl md:text-6xl">
            {t(COPY.priceList.pageTitle)}
          </h1>
          <p class="mt-4 text-sm leading-relaxed text-stone-300 md:text-base">
            {t(COPY.priceList.pageSubtitle)}
          </p>
        </div>

        {/* Instant search bar */}
        <div class="mt-8">
          <div class="relative max-w-xl">
            <input
              type="search"
              value={props.query}
              onInput={(e) => props.onQueryInput(e.currentTarget.value)}
              placeholder={t(COPY.priceList.searchPlaceholder)}
              aria-label={t(COPY.priceList.searchPlaceholder)}
              class="w-full rounded-2xl border border-white/15 bg-white/10 px-4 py-3 text-sm text-white placeholder:text-stone-400 focus:border-[#56ab29] focus:bg-white/15 focus:outline-none"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
