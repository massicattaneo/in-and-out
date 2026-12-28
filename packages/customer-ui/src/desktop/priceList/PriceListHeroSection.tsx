import { COPY, useLocale } from "../i18n";
import { PageHeroBanner } from "../PageHeroBanner";
import { getLocaleBasePath } from "../treatmentHelpers";

export interface PriceListHeroSectionProps {
  query: string;
  onQueryInput: (next: string) => void;
}

export function PriceListHeroSection(props: PriceListHeroSectionProps) {
  const { locale, t } = useLocale();

  return (
    <PageHeroBanner seasonalHost class="py-14 sm:py-18 print:py-6">
      <div class="relative mx-auto max-w-6xl px-2 sm:px-6 xl:px-8">
        <nav
          aria-label="Breadcrumb"
          class="flex items-center gap-2 text-xs text-[#3b5233] print:hidden"
        >
          <a href={getLocaleBasePath(locale())} class="transition-colors hover:text-[#142010]">
            {t(COPY.gallery.breadcrumbHome)}
          </a>
          <span aria-hidden="true">/</span>
          <span class="font-semibold text-[#2d6912]">{t(COPY.priceList.pageTitle)}</span>
        </nav>

        <div class="mt-5 max-w-2xl">
          <span class="inline-block rounded-full border border-[#56ab29]/25 bg-white/75 px-3.5 py-1 text-xs font-semibold tracking-wider text-[#2d6912] uppercase backdrop-blur-md">
            {t(COPY.priceList.eyebrow)}
          </span>
          <h1 class="font-display mt-4 text-4xl leading-none font-bold tracking-tight text-[#142010] uppercase sm:text-5xl md:text-6xl">
            {t(COPY.priceList.pageTitle)}
          </h1>
          <p class="mt-4 text-sm leading-relaxed text-[#283823] md:text-base">
            {t(COPY.priceList.pageSubtitle)}
          </p>
        </div>

        {/* Instant search bar */}
        <div class="mt-8 print:hidden">
          <div class="relative max-w-xl">
            <input
              type="search"
              value={props.query}
              onInput={(e) => props.onQueryInput(e.currentTarget.value)}
              placeholder={t(COPY.priceList.searchPlaceholder)}
              aria-label={t(COPY.priceList.searchPlaceholder)}
              class="w-full rounded-2xl border border-[#1c2e16]/15 bg-white/85 px-4 py-3 text-sm text-[#142010] shadow-2xs backdrop-blur-md placeholder:text-[#4e6447] focus:border-[#56ab29] focus:bg-white focus:outline-none"
            />
          </div>
        </div>
      </div>
    </PageHeroBanner>
  );
}
