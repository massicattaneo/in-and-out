import { COPY, useLocale } from "../i18n";
import { PageHeroBanner } from "../PageHeroBanner";
import { getLocaleBasePath } from "../treatmentHelpers";

export function CareersHeroSection() {
  const { locale, t } = useLocale();

  return (
    <PageHeroBanner class="py-12 md:py-16">
      <div class="relative mx-auto max-w-7xl px-2 sm:px-6 xl:px-8">
        <nav aria-label="Breadcrumb" class="flex items-center gap-2 text-xs text-[#3b5233]">
          <a href={getLocaleBasePath(locale())} class="transition-colors hover:text-[#142010]">
            {t(COPY.categories.homeBreadcrumb)}
          </a>
          <span aria-hidden="true">/</span>
          <span class="font-semibold text-[#2d6912]">{t(COPY.careers.title)}</span>
        </nav>

        <p class="mt-4 text-xs font-semibold tracking-[0.2em] text-[#2d6912] uppercase">
          {t(COPY.careers.eyebrow)}
        </p>
        <h1 class="font-display mt-2 text-3xl font-bold tracking-tight text-[#142010] uppercase md:text-5xl">
          {t(COPY.careers.title)}
        </h1>
        <p class="mt-3 max-w-2xl text-sm leading-relaxed text-[#283823] md:text-base">
          {t(COPY.careers.subtitle)}
        </p>
      </div>
    </PageHeroBanner>
  );
}
