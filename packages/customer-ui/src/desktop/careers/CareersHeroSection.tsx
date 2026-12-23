import { COPY, useLocale } from "../i18n";
import { getLocaleBasePath } from "../treatmentHelpers";

export function CareersHeroSection() {
  const { locale, t } = useLocale();

  return (
    <section class="relative overflow-hidden bg-[#111111] py-12 text-white md:py-16">
      <div
        class="pointer-events-none absolute -top-24 -right-24 h-80 w-80 rounded-full bg-[#56ab29]/22 blur-3xl"
        aria-hidden="true"
      />
      <div
        class="pointer-events-none absolute -bottom-24 left-1/4 h-64 w-64 rounded-full bg-[#feaeff]/12 blur-3xl"
        aria-hidden="true"
      />

      <div class="relative mx-auto max-w-7xl px-2 sm:px-6 xl:px-8">
        <nav aria-label="Breadcrumb" class="flex items-center gap-2 text-xs text-stone-400">
          <a href={getLocaleBasePath(locale())} class="transition-colors hover:text-white">
            {t(COPY.categories.homeBreadcrumb)}
          </a>
          <span aria-hidden="true">/</span>
          <span class="text-[#d3ff00]">{t(COPY.careers.title)}</span>
        </nav>

        <p class="mt-4 text-xs font-semibold tracking-[0.2em] text-[#d3ff00] uppercase">
          {t(COPY.careers.eyebrow)}
        </p>
        <h1 class="font-display mt-2 text-3xl font-bold tracking-tight uppercase md:text-5xl">
          {t(COPY.careers.title)}
        </h1>
        <p class="mt-3 max-w-2xl text-sm leading-relaxed text-stone-300 md:text-base">
          {t(COPY.careers.subtitle)}
        </p>
      </div>
    </section>
  );
}
