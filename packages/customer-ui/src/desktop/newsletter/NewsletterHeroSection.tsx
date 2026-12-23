import { COPY, useLocale } from "../i18n";
import { getLocaleBasePath } from "../treatmentHelpers";

/** Dark editorial hero header for the public newsletter page. */
export function NewsletterHeroSection() {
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

      <div class="relative mx-auto max-w-3xl px-2 sm:px-6 xl:px-8">
        <div class="mb-4">
          <a
            href={getLocaleBasePath(locale())}
            class="inline-flex items-center gap-2 text-xs font-semibold tracking-wider text-stone-300 uppercase transition-colors hover:text-[#56ab29]"
          >
            <span aria-hidden="true">←</span>
            <span>{t(COPY.newsletterPage.backHome)}</span>
          </a>
        </div>

        <span class="inline-flex items-center gap-2 rounded-full border border-[#56ab29]/40 bg-[#56ab29]/15 px-3 py-1 text-[11px] font-semibold tracking-widest text-[#d3edc4] uppercase">
          <span class="h-1.5 w-1.5 rounded-full bg-[#56ab29]" />
          {t(COPY.newsletterPage.eyebrow)}
        </span>
        <h1 class="font-display mt-4 text-3xl font-bold tracking-tight text-white uppercase md:text-5xl">
          {t(COPY.newsletterPage.title)}
        </h1>
        <p class="mt-3 max-w-2xl text-sm leading-relaxed text-stone-300 md:text-base">
          {t(COPY.newsletterPage.subtitle)}
        </p>
      </div>
    </section>
  );
}
