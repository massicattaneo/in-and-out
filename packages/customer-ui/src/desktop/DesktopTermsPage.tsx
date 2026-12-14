import { For, type JSX } from "solid-js";
import { COPY, useLocale } from "./i18n";
import { SeoHead } from "./seo";
import { getLocaleBasePath, getPrivacyBasePath, getTermsBasePath } from "./treatmentHelpers";

interface TermsSection {
  title: string;
  content: () => JSX.Element;
}

/** Shared bilingual terms & conditions sections used on `/es/terminos-y-condiciones`, `/en/terms`, and checkout modal. */
export function TermsAndConditionsContent(props: { compact?: boolean }) {
  const { locale, t } = useLocale();

  const sections = (): TermsSection[] => [
    {
      title: t(COPY.terms.s1Title),
      content: () => <p>{t(COPY.terms.s1Body)}</p>,
    },
    {
      title: t(COPY.terms.s2Title),
      content: () => (
        <>
          <p>{t(COPY.terms.s2P1)}</p>
          <p>
            {t(COPY.terms.s2P2BeforePrivacy)}
            <a
              href={getPrivacyBasePath(locale())}
              class="font-semibold text-[#36671b] underline hover:text-[#56ab29]"
            >
              {t(COPY.terms.s2P2PrivacyLink)}
            </a>
            {t(COPY.terms.s2P2AfterPrivacy)}
          </p>
        </>
      ),
    },
    {
      title: t(COPY.terms.s3Title),
      content: () => (
        <>
          <p>{t(COPY.terms.s3P1)}</p>
          <p>{t(COPY.terms.s3P2)}</p>
        </>
      ),
    },
    {
      title: t(COPY.terms.s4Title),
      content: () => (
        <>
          <p>{t(COPY.terms.s4P1)}</p>
          <p>{t(COPY.terms.s4P2)}</p>
          <p>{t(COPY.terms.s4P3)}</p>
          <p>{t(COPY.terms.s4P4)}</p>
        </>
      ),
    },
    {
      title: t(COPY.terms.s5Title),
      content: () => (
        <>
          <p>{t(COPY.terms.s5P1)}</p>
          <p>{t(COPY.terms.s5P2)}</p>
          <p>{t(COPY.terms.s5P3)}</p>
          <p>{t(COPY.terms.s5P4)}</p>
        </>
      ),
    },
    {
      title: t(COPY.terms.s6Title),
      content: () => <p>{t(COPY.terms.s6P1)}</p>,
    },
    {
      title: t(COPY.terms.s7Title),
      content: () => (
        <>
          <p>{t(COPY.terms.s7P1)}</p>
          <p>{t(COPY.terms.s7P2)}</p>
          <p>{t(COPY.terms.s7P3)}</p>

          <h3 class="pt-2 text-base font-bold text-[#111111]">
            {t(COPY.terms.s7ConditionsHeading)}
          </h3>
          <p>{t(COPY.terms.s7ConditionsIntro)}</p>
          <ol class="list-decimal space-y-2 pl-5">
            <li>{t(COPY.terms.s7Rule1)}</li>
            <li>{t(COPY.terms.s7Rule2)}</li>
            <li>{t(COPY.terms.s7Rule3)}</li>
            <li>{t(COPY.terms.s7Rule4)}</li>
            <li>{t(COPY.terms.s7Rule5)}</li>
          </ol>

          <p>{t(COPY.terms.s7JurisdictionNote)}</p>

          <h3 class="pt-2 text-base font-bold text-[#111111]">{t(COPY.terms.s7StepsHeading)}</h3>
          <p>
            {t(COPY.terms.s7Step1BeforeEmail)}
            <a
              href="mailto:info@inandoutbelleza.com"
              class="font-semibold text-[#36671b] underline hover:text-[#56ab29]"
            >
              info@inandoutbelleza.com
            </a>
            {t(COPY.terms.s7Step1AfterEmail)}
          </p>
          <p>{t(COPY.terms.s7Step2)}</p>
          <p>{t(COPY.terms.s7Step3)}</p>
          <p>{t(COPY.terms.s7Step4)}</p>
          <p>{t(COPY.terms.s7Step5)}</p>
          <p>{t(COPY.terms.s7Step6)}</p>
          <p>{t(COPY.terms.s7Step7)}</p>
          <p>{t(COPY.terms.s7Withdrawal1)}</p>
          <p>{t(COPY.terms.s7Withdrawal2)}</p>
          <p>{t(COPY.terms.s7Withdrawal3)}</p>
        </>
      ),
    },
    {
      title: t(COPY.terms.s8Title),
      content: () => <p>{t(COPY.terms.s8P1)}</p>,
    },
    {
      title: t(COPY.terms.s9Title),
      content: () => <p>{t(COPY.terms.s9P1)}</p>,
    },
    {
      title: t(COPY.terms.s10Title),
      content: () => <p>{t(COPY.terms.s10P1)}</p>,
    },
    {
      title: t(COPY.terms.s11Title),
      content: () => <p>{t(COPY.terms.s11P1)}</p>,
    },
  ];

  return (
    <div class={props.compact ? "space-y-4" : "space-y-6"}>
      <For each={sections()}>
        {(section) => (
          <article
            class={
              props.compact
                ? "rounded-2xl border border-stone-200 bg-[#fafaf9] p-5"
                : "rounded-3xl border border-black/8 bg-white p-7 shadow-xs md:p-9"
            }
          >
            <h2
              class={
                props.compact
                  ? "font-display text-base font-bold tracking-tight text-[#111111] uppercase"
                  : "font-display text-xl font-bold tracking-tight text-[#111111] uppercase md:text-2xl"
              }
            >
              {section.title}
            </h2>
            <div class="mt-3 space-y-2.5 text-sm leading-relaxed text-[#444444]">
              {section.content()}
            </div>
          </article>
        )}
      </For>
    </div>
  );
}

/** Public bilingual terms & conditions page imported from the legacy site (`HIDIME BELLEZA S.L.`). */
export function DesktopTermsPage() {
  const { locale, t } = useLocale();

  return (
    <div class="bg-[#eeeeee] text-[#111111]">
      <SeoHead
        title={t(COPY.terms.seoTitle)}
        description={t(COPY.terms.seoDescription)}
        canonicalPath={getTermsBasePath(locale())}
        alternates={{ es: "/es/terminos-y-condiciones", en: "/en/terms" }}
      />

      {/* Dark Editorial Hero */}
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
              <span>{t(COPY.terms.backHome)}</span>
            </a>
          </div>

          <span class="inline-flex items-center gap-2 rounded-full border border-[#56ab29]/40 bg-[#56ab29]/15 px-3 py-1 text-[11px] font-semibold tracking-widest text-[#d3edc4] uppercase">
            <span class="h-1.5 w-1.5 rounded-full bg-[#56ab29]" />
            {t(COPY.terms.eyebrow)}
          </span>
          <h1 class="font-display mt-4 text-3xl font-bold tracking-tight text-white uppercase md:text-5xl">
            {t(COPY.terms.title)}
          </h1>
          <p class="mt-3 max-w-2xl text-sm leading-relaxed text-stone-300 md:text-base">
            {t(COPY.terms.subtitle)}
          </p>
        </div>
      </section>

      {/* Main Content */}
      <section class="mx-auto max-w-4xl px-2 py-12 sm:px-6 xl:px-8">
        <TermsAndConditionsContent />
      </section>
    </div>
  );
}
