import { Button } from "@in-and-out/ui";
import { For, Show, Suspense } from "solid-js";
import {
  getCenterNextOpeningLabel,
  getCenterSectionHref,
  getCenterTodayHours,
  isCenterOpenToday,
} from "../centerHelpers";
import { useCenters } from "../centersStore";
import { COPY, useLocale } from "../i18n";
import { getCommentsBasePath, getTreatmentsBasePath } from "../treatmentHelpers";

export interface DesktopHomeHeroSectionProps {
  onBookClick: () => void;
}

function HeroCentersStrip() {
  const { locale, t } = useLocale();
  const { centers, selectCenter } = useCenters();

  return (
    <Suspense>
      <Show when={centers().length > 0}>
        <div class="relative z-10 border-t border-[#1c2e16]/10 bg-white/70 backdrop-blur-md">
          <div class="mx-auto grid max-w-[1440px] grid-cols-1 divide-y divide-[#1c2e16]/10 px-2 sm:grid-cols-3 sm:divide-x sm:divide-y-0 sm:px-6 xl:px-8">
            <For each={centers()}>
              {(center) => {
                const todayHours = () => getCenterTodayHours(center, locale());
                const openToday = () => isCenterOpenToday(center);
                const nextOpening = () =>
                  openToday() === false ? getCenterNextOpeningLabel(center, locale()) : null;
                return (
                  <a
                    href={getCenterSectionHref(center.id, locale())}
                    onClick={() => selectCenter(center.id, { syncUrl: true })}
                    class="group flex items-center justify-between gap-4 py-4 transition-colors hover:bg-[#56ab29]/8 sm:px-6 first:sm:pl-0 last:sm:pr-0"
                  >
                    <div>
                      <div class="flex items-center gap-2 text-xs font-bold tracking-wide text-[#142010] uppercase group-hover:text-[#3f861d]">
                        <span
                          class={`h-1.5 w-1.5 rounded-full ${
                            openToday() === false ? "bg-stone-400" : "bg-[#56ab29]"
                          }`}
                        />
                        <span>{center.label}</span>
                      </div>
                      <div class="mt-0.5 text-xs text-stone-600">{center.address}</div>
                    </div>
                    <div class="shrink-0 text-right">
                      <div class="text-[11px] text-stone-500">
                        {todayHours() ? t(COPY.hero.todayHoursLabel) : t(COPY.centers.phone)}
                      </div>
                      <div
                        class={`font-display text-base leading-tight font-bold tabular-nums ${
                          openToday() === false ? "text-stone-400" : "text-[#3f861d]"
                        }`}
                      >
                        {todayHours() ?? center.phone}
                      </div>
                      <Show when={nextOpening()}>
                        {(label) => (
                          <div class="text-[10px] leading-tight text-stone-500">{label()}</div>
                        )}
                      </Show>
                    </div>
                  </a>
                );
              }}
            </For>
          </div>
        </div>
      </Show>
    </Suspense>
  );
}

/** Full-screen editorial hero section with Málaga studios strip. */
export function DesktopHomeHeroSection(props: DesktopHomeHeroSectionProps) {
  const { locale, t } = useLocale();

  return (
    <section class="relative flex min-h-[min(calc(100dvh-4.5rem),46rem)] flex-col justify-between overflow-hidden bg-[#dcecd5] text-[#142010] lg:min-h-[min(calc(100dvh-4.5rem),56rem)]">
      {/* Full-bleed background portrait — no overlay */}
      <picture>
        <source srcset="/assets/images/hero-beauty.webp" type="image/webp" />
        <img
          src="/assets/images/hero-beauty.jpg"
          alt="In&Out Belleza Málaga — Rostro y piel luminosa"
          width="1344"
          height="756"
          fetchpriority="high"
          decoding="sync"
          class="animate-hero-zoom pointer-events-none absolute inset-0 h-full w-full object-cover object-[75%_20%]"
        />
      </picture>

      {/* Subtle oversized brand manzana watermark on left */}
      <picture>
        <source srcset="/assets/images/manzana.webp" type="image/webp" />
        <img
          src="/assets/images/manzana.png"
          alt=""
          aria-hidden="true"
          width="451"
          height="519"
          decoding="async"
          class="pointer-events-none absolute top-1/2 -left-16 h-[440px] w-[440px] -translate-y-1/2 object-contain opacity-[0.06] blur-[1px] select-none"
        />
      </picture>

      {/* Main overlaid content */}
      <div class="relative z-10 mx-auto flex w-full max-w-[1440px] flex-1 items-center px-2 py-16 sm:px-6 xl:px-8">
        <div class="max-w-2xl">
          <div class="flex items-center gap-4">
            <div class="animate-float flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-[#56ab29]/20 bg-white/75 p-2.5 shadow-sm backdrop-blur-md">
              <picture class="h-full w-full">
                <source srcset="/assets/images/manzana.webp" type="image/webp" />
                <img
                  src="/assets/images/manzana.png"
                  alt="Manzana In&Out Belleza"
                  width="451"
                  height="519"
                  decoding="async"
                  class="h-full w-full object-contain drop-shadow-[0_4px_10px_rgba(86,171,41,0.3)]"
                />
              </picture>
            </div>

            <a
              href={getCommentsBasePath(locale())}
              class="inline-flex items-center gap-2.5 rounded-full border border-[#56ab29]/25 bg-white/75 px-4 py-2 text-xs font-semibold text-[#1b2e14] shadow-2xs backdrop-blur-md transition-colors hover:border-[#56ab29]/60 hover:bg-white"
            >
              <span class="relative flex h-2 w-2">
                <span class="animate-pulse-ring absolute inline-flex h-full w-full rounded-full bg-[#56ab29]" />
                <span class="relative inline-flex h-2 w-2 rounded-full bg-[#56ab29]" />
              </span>
              <span>{t(COPY.hero.pill)}</span>
            </a>
          </div>

          <h1 class="font-display mt-7 text-5xl leading-[0.94] font-bold tracking-tight text-[#142010] uppercase [text-shadow:0_1px_0_rgba(255,255,255,0.92),0_-1px_0_rgba(255,255,255,0.92),1px_0_0_rgba(255,255,255,0.92),-1px_0_0_rgba(255,255,255,0.92),0_2px_14px_rgba(255,255,255,0.95)] sm:text-6xl lg:[text-shadow:none] xl:text-7xl">
            {t(COPY.hero.headlineLine1)}
            <br />
            <span class="text-[#2d6912] lg:text-[#3f861d]">{t(COPY.hero.headlineLine2)}</span>
          </h1>

          <p class="mt-6 max-w-xl text-base leading-relaxed font-medium text-[#111c0d] [text-shadow:0_1px_0_rgba(255,255,255,0.95),0_-1px_0_rgba(255,255,255,0.95),1px_0_0_rgba(255,255,255,0.95),-1px_0_0_rgba(255,255,255,0.95),0_1px_10px_rgba(255,255,255,0.95)] md:text-lg lg:font-normal lg:text-[#283823] lg:[text-shadow:none]">
            {t(COPY.hero.subtitle)}
          </p>

          <div class="mt-9 flex flex-wrap items-center gap-4">
            <Button
              variant="brand"
              class="px-7 py-3 text-sm shadow-md shadow-[#56ab29]/25"
              onClick={() => props.onBookClick()}
            >
              {t(COPY.hero.ctaPrimary)}
            </Button>
            <a
              href={getTreatmentsBasePath(locale())}
              class="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#1c2e16]/20 bg-white/75 px-6 py-3 text-sm font-medium text-[#142010] backdrop-blur-md transition-colors hover:border-[#56ab29]/45 hover:bg-white"
            >
              {t(COPY.hero.ctaSecondary)}
            </a>
          </div>
        </div>
      </div>

      {/* Bottom glass strip: Málaga studios from DB */}
      <HeroCentersStrip />
    </section>
  );
}
