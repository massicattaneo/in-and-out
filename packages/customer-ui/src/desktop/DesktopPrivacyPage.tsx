import { For } from "solid-js";
import { COPY, useLocale } from "./i18n";
import { SeoHead } from "./seo";
import { getLocaleBasePath, getPrivacyBasePath } from "./treatmentHelpers";

function PrivacyHeroSection() {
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

      <div class="relative mx-auto max-w-4xl px-2 sm:px-6 xl:px-8">
        <div class="mb-4">
          <a
            href={getLocaleBasePath(locale())}
            class="inline-flex items-center gap-2 text-xs font-semibold tracking-wider text-stone-300 uppercase transition-colors hover:text-[#56ab29]"
          >
            <span aria-hidden="true">←</span>
            <span>{t(COPY.privacy.backHome)}</span>
          </a>
        </div>

        <span class="inline-flex items-center gap-2 rounded-full border border-[#56ab29]/40 bg-[#56ab29]/15 px-3 py-1 text-[11px] font-semibold tracking-widest text-[#d3edc4] uppercase">
          <span class="h-1.5 w-1.5 rounded-full bg-[#56ab29]" />
          {t(COPY.privacy.eyebrow)}
        </span>
        <h1 class="font-display mt-4 text-3xl font-bold tracking-tight text-white uppercase md:text-5xl">
          {t(COPY.privacy.title)}
        </h1>
        <p class="mt-3 max-w-2xl text-sm leading-relaxed text-stone-300 md:text-base">
          {t(COPY.privacy.subtitle)}
        </p>
      </div>
    </section>
  );
}

function PrivacyCookiesUsedCard() {
  const { t } = useLocale();

  const cookieEntries = () => [
    {
      domain: "https://www.google-analytics.com",
      name: "GOOGLE ANALYTICS",
      purpose: t(COPY.privacy.cookiesUsed.gaPurpose),
      expiration: t(COPY.privacy.cookiesUsed.neverExpires),
    },
    {
      domain: "https://www.bancsabadell.com",
      name: "SABADELL",
      purpose: t(COPY.privacy.cookiesUsed.sabadellPurpose),
      expiration: t(COPY.privacy.cookiesUsed.neverExpires),
    },
  ];

  return (
    <article class="rounded-3xl border border-black/8 bg-white p-7 shadow-xs md:p-9">
      <h2 class="font-display text-xl font-bold tracking-tight text-[#111111] uppercase md:text-2xl">
        {t(COPY.privacy.cookiesUsed.title)}
      </h2>
      <p class="mt-3 text-sm text-[#444444]">{t(COPY.privacy.cookiesUsed.intro)}</p>

      <div class="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
        <For each={cookieEntries()}>
          {(entry) => (
            <dl class="space-y-2.5 rounded-2xl border border-stone-200 bg-[#fafafa] p-5 text-sm">
              <div>
                <dt class="text-[11px] font-bold tracking-wider text-[#7d7d7d] uppercase">
                  {t(COPY.privacy.cookiesUsed.nameLabel)}
                </dt>
                <dd class="mt-0.5 font-bold text-[#111111]">{entry.name}</dd>
              </div>
              <div>
                <dt class="text-[11px] font-bold tracking-wider text-[#7d7d7d] uppercase">
                  {t(COPY.privacy.cookiesUsed.domainLabel)}
                </dt>
                <dd class="mt-0.5">
                  <a
                    href={entry.domain}
                    target="_blank"
                    rel="noreferrer"
                    class="font-medium text-[#36671b] underline hover:text-[#56ab29]"
                  >
                    {entry.domain}
                  </a>
                </dd>
              </div>
              <div>
                <dt class="text-[11px] font-bold tracking-wider text-[#7d7d7d] uppercase">
                  {t(COPY.privacy.cookiesUsed.purposeLabel)}
                </dt>
                <dd class="mt-0.5 leading-relaxed text-[#444444]">{entry.purpose}</dd>
              </div>
              <div>
                <dt class="text-[11px] font-bold tracking-wider text-[#7d7d7d] uppercase">
                  {t(COPY.privacy.cookiesUsed.expirationLabel)}
                </dt>
                <dd class="mt-0.5 font-medium text-[#111111]">{entry.expiration}</dd>
              </div>
            </dl>
          )}
        </For>
      </div>
    </article>
  );
}

function PrivacyDisableCookiesCard() {
  const { locale, t } = useLocale();

  const browserGuides = () => [
    {
      name: "Chrome",
      href:
        locale() === "en"
          ? "https://support.google.com/chrome/answer/95647?hl=en"
          : "https://support.google.com/chrome/answer/95647?hl=es",
      path: t(COPY.privacy.disableCookies.chromePath),
    },
    {
      name: t(COPY.privacy.disableCookies.edgeLabel),
      href: "https://support.microsoft.com/help/17442",
      path: t(COPY.privacy.disableCookies.edgePath),
    },
    {
      name: "Firefox",
      href: "https://support.mozilla.org/kb/enable-and-disable-cookies-website-preferences",
      path: t(COPY.privacy.disableCookies.firefoxPath),
    },
    {
      name: "Safari",
      href: "https://support.apple.com/guide/safari/sfri11471/mac",
      path: t(COPY.privacy.disableCookies.safariPath),
    },
  ];

  return (
    <article class="rounded-3xl border border-black/8 bg-white p-7 shadow-xs md:p-9">
      <h2 class="font-display text-xl font-bold tracking-tight text-[#111111] uppercase md:text-2xl">
        {t(COPY.privacy.disableCookies.title)}
      </h2>
      <p class="mt-3 text-sm leading-relaxed text-[#444444]">
        {t(COPY.privacy.disableCookies.intro)}
      </p>

      <ul class="mt-5 space-y-3 text-sm text-[#444444]">
        <For each={browserGuides()}>
          {(browser) => (
            <li class="rounded-2xl border border-stone-200 bg-[#fafafa] px-4 py-3">
              <a
                href={browser.href}
                target="_blank"
                rel="noreferrer"
                class="font-bold text-[#36671b] underline hover:text-[#56ab29]"
              >
                {browser.name}
              </a>{" "}
              <span class="text-[#444444]">{browser.path}</span>
            </li>
          )}
        </For>
      </ul>
    </article>
  );
}

/** Public bilingual privacy & cookie policy page imported from the legacy site (`HIDIME BELLEZA S.L.`). */
export function DesktopPrivacyPage() {
  const { locale, t } = useLocale();

  return (
    <div class="bg-[#eeeeee] text-[#111111]">
      <SeoHead
        title={t(COPY.privacy.seoTitle)}
        description={t(COPY.privacy.seoDescription)}
        canonicalPath={getPrivacyBasePath(locale())}
        alternates={{ es: "/es/privacidad", en: "/en/privacy" }}
      />

      {/* Dark Editorial Hero */}
      <PrivacyHeroSection />

      {/* Main Content */}
      <section class="mx-auto max-w-4xl space-y-3 px-2 py-12 sm:space-y-6 sm:px-6 xl:px-8">
        {/* Section 1: Data processing information notice */}
        <article class="rounded-3xl border border-black/8 bg-white p-7 shadow-xs md:p-9">
          <h2 class="font-display text-xl font-bold tracking-tight text-[#111111] uppercase md:text-2xl">
            {t(COPY.privacy.dataNotice.title)}
          </h2>
          <div class="mt-4 space-y-4 text-sm leading-relaxed text-[#444444]">
            <p>
              {t(COPY.privacy.dataNotice.p1BeforeCompany)}
              <strong class="font-semibold text-[#111111]">HIDIME BELLEZA S.L</strong>
              {t(COPY.privacy.dataNotice.p1AfterCompany)}
            </p>
            <p>
              {t(COPY.privacy.dataNotice.p2Intro)}
              <em class="italic">{t(COPY.privacy.dataNotice.p2Retention)}</em>.
            </p>
            <p>
              {t(COPY.privacy.dataNotice.p3BeforeEmail)}
              <a
                href="mailto:info@inandoutbelleza.com"
                class="font-semibold text-[#36671b] underline hover:text-[#56ab29]"
              >
                info@inandoutbelleza.com
              </a>
              {t(COPY.privacy.dataNotice.p3AfterEmail)}
            </p>
          </div>
        </article>

        {/* Section 2: Cookie policy intro */}
        <article class="rounded-3xl border border-black/8 bg-white p-7 shadow-xs md:p-9">
          <h2 class="font-display text-xl font-bold tracking-tight text-[#111111] uppercase md:text-2xl">
            {t(COPY.privacy.cookiesIntro.title)}
          </h2>
          <h3 class="mt-4 text-base font-bold text-[#111111]">
            {t(COPY.privacy.cookiesIntro.heading)}
          </h3>
          <p class="mt-2 text-sm leading-relaxed text-[#444444]">
            {t(COPY.privacy.cookiesIntro.bodyBeforeLink)}
            <a
              href={getLocaleBasePath(locale())}
              class="font-semibold text-[#36671b] underline hover:text-[#56ab29]"
            >
              www.inandoutbelleza.es
            </a>
            {t(COPY.privacy.cookiesIntro.bodyAfterLink)}
          </p>
        </article>

        {/* Section 3: Which cookies we use */}
        <PrivacyCookiesUsedCard />

        {/* Section 4: How to disable cookies */}
        <PrivacyDisableCookiesCard />
      </section>
    </div>
  );
}
