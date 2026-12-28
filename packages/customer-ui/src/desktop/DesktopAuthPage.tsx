import { InOutLogo } from "@in-and-out/ui";
import { RouterContext } from "@solidjs/router";
import { createMemo, For, useContext } from "solid-js";
import { isServer } from "solid-js/web";
import { AuthCard, type AuthTabMode } from "./AuthCard";
import { COPY, useLocale } from "./i18n";
import { BotanicalSageBackdrop } from "./PageHeroBanner";
import { SeoHead } from "./seo";
import {
  getAccountBasePath,
  getLocaleBasePath,
  getLoginBasePath,
  sanitizeInternalRedirect,
} from "./treatmentHelpers";

export type { AuthTabMode };

export interface DesktopAuthPageProps {
  initialMode?: AuthTabMode;
}

/** Branded client authentication page supporting Email OTP, Email+Password, Registration, Password Reset, and OAuth. */
export function DesktopAuthPage(props: DesktopAuthPageProps) {
  const { locale, t } = useLocale();
  const router = useContext(RouterContext);

  const redirectTarget = createMemo(() => {
    const search =
      router?.location.search ??
      (!isServer && typeof window !== "undefined" ? window.location.search : "");
    const raw = new URLSearchParams(search).get("redirect");
    return sanitizeInternalRedirect(raw, getAccountBasePath(locale()));
  });

  const navigateAfterLogin = () => {
    const target = redirectTarget();
    if (router) {
      router.navigatorFactory()(target);
      return;
    }
    if (!isServer && typeof window !== "undefined") {
      window.location.assign(target);
    }
  };

  return (
    <>
      <SeoHead
        title={t(COPY.auth.seoTitle)}
        description={t(COPY.auth.seoDescription)}
        canonicalPath={getLoginBasePath(locale())}
        alternates={{ es: "/es/acceso", en: "/en/login" }}
      />

      <section class="relative overflow-hidden bg-[#eeeeee] py-5 md:py-16">
        <div
          class="pointer-events-none absolute -top-24 right-0 h-80 w-80 rounded-full bg-[#d3edc4]/60 blur-3xl"
          aria-hidden="true"
        />
        <div
          class="pointer-events-none absolute -bottom-24 left-0 h-80 w-80 rounded-full bg-[#feaeff]/35 blur-3xl"
          aria-hidden="true"
        />

        <div class="relative mx-auto grid max-w-[1200px] grid-cols-1 gap-3 px-2 sm:gap-8 sm:px-6 lg:grid-cols-[1fr_1.05fr] lg:items-start xl:px-8">
          {/* Editorial brand column (below login form on mobile, left column on desktop) */}
          <div class="relative order-2 overflow-hidden rounded-3xl border border-[#1c2e16]/12 bg-[linear-gradient(116deg,#eff7ec_0%,#deeed7_42%,#c8e0bd_76%,#b4d4a6_100%)] p-8 text-[#142010] shadow-lg md:p-10 lg:order-1">
            <BotanicalSageBackdrop foliageClass="max-w-[85%]" />
            <div class="relative">
              <InOutLogo tone="dark" size="sm" />
              <p class="mt-6 text-xs font-semibold tracking-[0.2em] text-[#2d6912] uppercase">
                {t(COPY.auth.eyebrow)}
              </p>
              <h1 class="mt-3 text-3xl leading-tight font-semibold tracking-tight text-[#142010] md:text-4xl">
                {t(COPY.auth.title)}
              </h1>
              <p class="mt-3 text-sm leading-relaxed text-[#283823] md:text-base">
                {t(COPY.auth.subtitle)}
              </p>

              <div class="mt-7 rounded-2xl border border-[#56ab29]/30 bg-white/75 p-4 backdrop-blur-md">
                <div class="text-xs font-semibold tracking-wider text-[#2d6912] uppercase">
                  {t(COPY.auth.legacyBannerTitle)}
                </div>
                <p class="mt-1.5 text-xs leading-relaxed text-[#283823]">
                  {t(COPY.auth.legacyBannerBody)}
                </p>
              </div>

              <div class="mt-8 space-y-4">
                <For each={COPY.auth.benefits}>
                  {(item) => (
                    <div class="flex items-start gap-3">
                      <span
                        class="mt-1 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#56ab29] text-xs font-bold text-white shadow-2xs"
                        aria-hidden="true"
                      >
                        ✓
                      </span>
                      <div>
                        <div class="text-sm font-semibold text-[#142010]">{t(item.title)}</div>
                        <div class="text-xs leading-relaxed text-[#3b5233]">{t(item.desc)}</div>
                      </div>
                    </div>
                  )}
                </For>
              </div>

              <div class="mt-8 border-t border-[#1c2e16]/12 pt-5 text-xs text-[#3b5233]">
                <a
                  href={getLocaleBasePath(locale())}
                  class="inline-flex items-center gap-1.5 font-medium text-[#283823] transition-colors hover:text-[#2d6912]"
                >
                  ← {t(COPY.cart.continueShopping)}
                </a>
              </div>
            </div>
          </div>

          {/* Interactive Auth Card (above the fold on mobile, right column on desktop) */}
          <div class="order-1 rounded-3xl border border-stone-200 bg-white p-6 shadow-xl md:p-9 lg:order-2">
            <AuthCard
              idPrefix="auth"
              initialMode={props.initialMode}
              redirectTarget={redirectTarget()}
              showAlreadySignedIn={true}
              onAuthenticated={navigateAfterLogin}
            />
          </div>
        </div>
      </section>
    </>
  );
}
