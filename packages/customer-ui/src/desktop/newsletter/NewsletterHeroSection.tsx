import { COPY, useLocale } from "../i18n";
import { PageHeroBanner } from "../PageHeroBanner";
import { getLocaleBasePath } from "../treatmentHelpers";

/** Botanical sunlit sage hero header for the public newsletter page. */
export function NewsletterHeroSection() {
  const { locale, t } = useLocale();

  return (
    <PageHeroBanner class="py-12 md:py-16">
      <div class="relative mx-auto max-w-3xl px-2 sm:px-6 xl:px-8">
        <div class="mb-4">
          <a
            href={getLocaleBasePath(locale())}
            class="inline-flex items-center gap-2 text-xs font-semibold tracking-wider text-[#3b5233] uppercase transition-colors hover:text-[#2d6912]"
          >
            <span aria-hidden="true">←</span>
            <span>{t(COPY.newsletterPage.backHome)}</span>
          </a>
        </div>

        <span class="inline-flex items-center gap-2 rounded-full border border-[#56ab29]/25 bg-white/75 px-3 py-1 text-[11px] font-semibold tracking-widest text-[#2d6912] uppercase backdrop-blur-md">
          <span class="h-1.5 w-1.5 rounded-full bg-[#56ab29]" />
          {t(COPY.newsletterPage.eyebrow)}
        </span>
        <h1 class="font-display mt-4 text-3xl font-bold tracking-tight text-[#142010] uppercase md:text-5xl">
          {t(COPY.newsletterPage.title)}
        </h1>
        <p class="mt-3 max-w-2xl text-sm leading-relaxed text-[#283823] md:text-base">
          {t(COPY.newsletterPage.subtitle)}
        </p>
      </div>
    </PageHeroBanner>
  );
}
