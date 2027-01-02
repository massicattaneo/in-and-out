import { InOutLogo } from "@in-and-out/ui";
import { createEffect, createSignal, For, onCleanup, onMount, Show } from "solid-js";
import { isServer } from "solid-js/web";
import { COPY, persistPreferredLocale, useLocale, type Locale, type LocalizedText } from "./i18n";
import { getLocaleBasePath } from "./treatmentHelpers";
import { useLocaleSwitch } from "./useLocaleSwitch";

export const WELCOME_PRIVACY_STORAGE_KEY = "inandout.welcome_privacy_v1";

const SEARCH_CRAWLER_UA_TOKENS: readonly string[] = [
  "googlebot",
  "google-inspectiontool",
  "googleother",
  "storebot-google",
  "adsbot-google",
  "mediapartners-google",
  "apis-google",
  "feedfetcher-google",
  "google-read-aloud",
  "duplexweb-google",
  "googleweblight",
  "chrome-lighthouse",
  "bingbot",
  "msnbot",
  "adidxbot",
  "applebot",
  "duckduckbot",
  "yandexbot",
  "baiduspider",
  "slurp",
  "facebookexternalhit",
  "facebot",
  "twitterbot",
  "linkedinbot",
  "whatsapp",
  "telegrambot",
  "pinterestbot",
];

/** Returns true when the browser user agent belongs to a known search, inspection, or link-preview crawler. */
export function isSearchCrawlerUserAgent(userAgent?: string): boolean {
  const ua =
    userAgent ??
    (typeof navigator !== "undefined" && navigator.userAgent ? navigator.userAgent : "");
  if (!ua) return false;
  const normalized = ua.toLowerCase();
  return SEARCH_CRAWLER_UA_TOKENS.some((token) => normalized.includes(token));
}

export interface WelcomePrivacyModalProps {
  /** Controls whether the modal auto-opens on first visit (defaults to true). */
  enabled?: boolean;
  /** Optional callback fired right after the user accepts the privacy policy. */
  onAccept?: (locale: Locale) => void;
}

interface LanguageOption {
  code: Locale;
  badge: string;
  label: LocalizedText;
  hint: LocalizedText;
}

// Spanish is presented first as the primary language, with English as the second option.
const LANGUAGE_OPTIONS: readonly LanguageOption[] = [
  {
    code: "es",
    badge: "ES",
    label: COPY.welcomeModal.spanishLabel,
    hint: COPY.welcomeModal.spanishHint,
  },
  {
    code: "en",
    badge: "EN",
    label: COPY.welcomeModal.englishLabel,
    hint: COPY.welcomeModal.englishHint,
  },
];

/** Returns true if the user has already accepted the first-visit welcome & privacy modal. */
export function hasAcceptedWelcomePrivacy(): boolean {
  if (isServer || typeof window === "undefined") return false;
  try {
    const raw = window.localStorage.getItem(WELCOME_PRIVACY_STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { accepted?: unknown } | null;
    return Boolean(parsed && parsed.accepted === true);
  } catch {
    return false;
  }
}

/** Returns true if the first-visit welcome modal should auto-open in the current browser session. */
export function shouldAutoOpenWelcomePrivacyModal(userAgent?: string): boolean {
  if (isServer || typeof window === "undefined") return false;
  if (isSearchCrawlerUserAgent(userAgent)) return false;
  return !hasAcceptedWelcomePrivacy();
}

/** Persists the user's welcome & privacy acceptance along with their chosen locale. */
export function persistWelcomePrivacyAcceptance(locale: Locale): void {
  if (isServer || typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      WELCOME_PRIVACY_STORAGE_KEY,
      JSON.stringify({
        accepted: true,
        locale,
        acceptedAt: new Date().toISOString(),
      }),
    );
  } catch {
    // Ignore storage quota or restricted browsing mode errors.
  }
}

function WelcomeLanguageSelector() {
  const { locale, t } = useLocale();
  const switchLocale = useLocaleSwitch();

  return (
    <section aria-label={t(COPY.welcomeModal.languageStepTitle)}>
      <div class="text-xs font-bold tracking-wider text-[#111111] uppercase">
        {t(COPY.welcomeModal.languageStepTitle)}
      </div>
      <div class="mt-2.5 grid grid-cols-2 gap-3">
        <For each={LANGUAGE_OPTIONS}>
          {(option) => {
            const active = () => locale() === option.code;
            return (
              <button
                type="button"
                aria-pressed={active()}
                onClick={() => switchLocale(option.code)}
                class={`flex cursor-pointer items-center justify-between gap-2 rounded-2xl border px-4 py-3 text-left transition-all ${
                  active()
                    ? "border-[#56ab29] bg-[#e6f4dd]/60 text-[#111111] shadow-xs"
                    : "border-stone-200 bg-white text-stone-700 hover:border-stone-300 hover:bg-stone-50"
                }`}
              >
                <div class="min-w-0">
                  <div class="flex items-center gap-2">
                    <span
                      class={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[11px] font-bold ${
                        active() ? "bg-[#56ab29] text-white" : "bg-stone-100 text-stone-600"
                      }`}
                    >
                      {option.badge}
                    </span>
                    <span class="truncate text-sm font-semibold">{t(option.label)}</span>
                  </div>
                  <div class="mt-1 pl-8 text-[11px] text-stone-500">{t(option.hint)}</div>
                </div>
                <span
                  class={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                    active()
                      ? "bg-[#56ab29] text-white"
                      : "border border-stone-300 bg-white text-transparent"
                  }`}
                  aria-hidden="true"
                >
                  ✓
                </span>
              </button>
            );
          }}
        </For>
      </div>
    </section>
  );
}

function WelcomePrivacyNotice() {
  const { locale, t } = useLocale();

  return (
    <section aria-label={t(COPY.welcomeModal.privacyStepTitle)}>
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="text-xs font-bold tracking-wider text-[#111111] uppercase">
          {t(COPY.welcomeModal.privacyStepTitle)}
        </div>
        <span class="rounded-full bg-[#e6f4dd] px-2.5 py-0.5 text-[10px] font-semibold tracking-wider text-[#36671b] uppercase">
          {t(COPY.privacy.eyebrow)}
        </span>
      </div>

      <div class="mt-2.5 space-y-3 rounded-2xl border border-stone-200 bg-[#fafafa] p-4 text-xs leading-relaxed text-[#444444]">
        <div>
          <h3 class="font-bold text-[#111111]">{t(COPY.privacy.dataNotice.title)}</h3>
          <p class="mt-1.5">
            {t(COPY.privacy.dataNotice.p1BeforeCompany)}
            <strong class="font-semibold text-[#111111]">HIDIME BELLEZA S.L</strong>
            {t(COPY.privacy.dataNotice.p1AfterCompany)}
          </p>
          <p class="mt-1.5">
            {t(COPY.privacy.dataNotice.p2Intro)}
            <em class="italic">{t(COPY.privacy.dataNotice.p2Retention)}</em>.
          </p>
          <p class="mt-1.5">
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

        <div class="border-t border-stone-200 pt-3">
          <h3 class="font-bold text-[#111111]">{t(COPY.privacy.cookiesIntro.title)}</h3>
          <p class="mt-1.5">
            {t(COPY.privacy.cookiesIntro.bodyBeforeLink)}
            <a
              href={getLocaleBasePath(locale())}
              target="_blank"
              rel="noopener noreferrer"
              class="font-semibold text-[#36671b] underline hover:text-[#56ab29]"
            >
              www.inandoutbelleza.es
            </a>
            {t(COPY.privacy.cookiesIntro.bodyAfterLink)}
          </p>
        </div>

        <div class="border-t border-stone-200 pt-3">
          <h3 class="font-bold text-[#111111]">{t(COPY.privacy.cookiesUsed.title)}</h3>
          <ul class="mt-1.5 space-y-1.5">
            <li>
              <strong class="text-[#111111]">GOOGLE ANALYTICS:</strong>{" "}
              {t(COPY.privacy.cookiesUsed.gaPurpose)}
            </li>
            <li>
              <strong class="text-[#111111]">SABADELL:</strong>{" "}
              {t(COPY.privacy.cookiesUsed.sabadellPurpose)}
            </li>
          </ul>
        </div>
      </div>
    </section>
  );
}

/** First-access modal guiding users through welcome, language selection (ES/EN), and privacy acceptance. */
export function WelcomePrivacyModal(props: WelcomePrivacyModalProps) {
  const { locale, t } = useLocale();
  const [open, setOpen] = createSignal(false);

  onMount(() => {
    if (isServer || typeof window === "undefined") return;
    if (props.enabled === false) return;
    if (shouldAutoOpenWelcomePrivacyModal()) {
      setOpen(true);
    }
  });

  createEffect(() => {
    if (isServer || typeof document === "undefined" || !open()) return;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevBodyOverflow = document.body.style.overflow;
    document.documentElement.style.overflow = "hidden";
    document.body.style.overflow = "hidden";
    onCleanup(() => {
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.overflow = prevBodyOverflow;
    });
  });

  const handleAccept = () => {
    const currentLocale = locale();
    persistPreferredLocale(currentLocale);
    persistWelcomePrivacyAcceptance(currentLocale);
    setOpen(false);
    props.onAccept?.(currentLocale);
  };

  return (
    <Show when={open()}>
      <div
        class="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
        role="dialog"
        aria-modal="true"
        aria-labelledby="welcome-privacy-title"
      >
        <div
          class="animate-backdrop-in fixed inset-0 bg-black/65 backdrop-blur-xs"
          aria-hidden="true"
        />

        <div class="animate-fade-up relative z-10 flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-black/10 bg-white shadow-2xl">
          {/* Step 1: Welcome header */}
          <div class="relative shrink-0 overflow-hidden bg-[#111111] px-6 py-6 text-[#eeeeee] sm:px-8">
            <div
              class="pointer-events-none absolute -top-16 -right-12 h-44 w-44 rounded-full bg-[#56ab29]/25 blur-3xl"
              aria-hidden="true"
            />
            <div
              class="pointer-events-none absolute -bottom-16 -left-10 h-40 w-40 rounded-full bg-[#feaeff]/18 blur-3xl"
              aria-hidden="true"
            />

            <div class="relative">
              <InOutLogo tone="light" size="sm" />
              <p class="mt-4 text-[11px] font-semibold tracking-[0.2em] text-[#d3ff00] uppercase">
                {t(COPY.welcomeModal.eyebrow)}
              </p>
              <h2
                id="welcome-privacy-title"
                class="font-display mt-1.5 text-2xl font-bold tracking-tight text-white uppercase sm:text-3xl"
              >
                {t(COPY.welcomeModal.title)}
              </h2>
              <p class="mt-1.5 text-xs leading-relaxed text-stone-300 sm:text-sm">
                {t(COPY.welcomeModal.subtitlePrefix)}
                <strong class="font-semibold text-white">
                  {t(COPY.welcomeModal.subtitleHighlight)}
                </strong>
                {t(COPY.welcomeModal.subtitleSuffix)}
              </p>
            </div>
          </div>

          {/* Body: Step 2 (Language) -> Step 3 (Privacy & Accept) — single scroll container */}
          <div class="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain p-5 sm:p-8">
            <WelcomeLanguageSelector />
            <WelcomePrivacyNotice />
          </div>

          {/* Footer: Acceptance confirmation & CTA */}
          <div class="shrink-0 border-t border-stone-200 bg-stone-50/90 px-6 py-4 sm:px-8">
            <p class="text-[11px] leading-relaxed text-stone-600">
              {t(COPY.welcomeModal.acceptHint)}
            </p>
            <button
              type="button"
              onClick={handleAccept}
              class="mt-3 inline-flex min-h-11 w-full cursor-pointer items-center justify-center rounded-xl bg-[#56ab29] px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#36671b]"
            >
              {t(COPY.welcomeModal.acceptCta)}
            </button>
          </div>
        </div>
      </div>
    </Show>
  );
}
