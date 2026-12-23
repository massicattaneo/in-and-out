import { Button, InOutLogo } from "@in-and-out/ui";
import { Show } from "solid-js";
import { COPY, useLocale } from "../i18n";
import { getGiftBasePath } from "../treatmentHelpers";

export interface DesktopHomeGiftSectionProps {
  onGiftClick?: () => void;
}

/** Dark contrast gift voucher showcase section on the desktop home page. */
export function DesktopHomeGiftSection(props: DesktopHomeGiftSectionProps) {
  const { locale, t } = useLocale();

  return (
    <section id="gift" class="relative overflow-hidden bg-[#111111] py-20 text-[#eeeeee]">
      <div
        class="pointer-events-none absolute -top-24 -right-24 h-96 w-96 rounded-full bg-[#56ab29]/20 blur-3xl"
        aria-hidden="true"
      />
      <div
        class="pointer-events-none absolute -bottom-28 left-1/4 h-72 w-72 rounded-full bg-[#feaeff]/12 blur-3xl"
        aria-hidden="true"
      />

      <div class="relative mx-auto grid max-w-7xl grid-cols-1 items-center gap-12 px-2 sm:px-6 lg:grid-cols-12 xl:px-8">
        <div class="lg:col-span-6">
          <span class="inline-block rounded-full border border-[#feaeff]/30 bg-[#feaeff]/10 px-3.5 py-1 text-xs font-semibold tracking-wider text-[#feaeff] uppercase">
            {t(COPY.gift.eyebrow)}
          </span>
          <h2 class="font-display mt-5 text-4xl leading-none font-bold tracking-tight uppercase md:text-5xl">
            {t(COPY.gift.title)}
          </h2>
          <p class="mt-4 max-w-lg text-sm leading-relaxed text-stone-300 md:text-base">
            {t(COPY.gift.subtitle)}
          </p>
          <div class="mt-8 flex flex-wrap items-center gap-3.5">
            <Show
              when={props.onGiftClick}
              fallback={
                <a
                  href={getGiftBasePath(locale())}
                  class="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#56ab29] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#36671b]"
                >
                  {t(COPY.gift.ctaPrimary)}
                </a>
              }
            >
              <Button variant="brand" onClick={() => props.onGiftClick?.()}>
                {t(COPY.gift.ctaPrimary)}
              </Button>
            </Show>
          </div>
        </div>

        <div class="lg:col-span-6">
          <div class="group relative mx-auto max-w-lg rounded-3xl border border-white/15 bg-gradient-to-br from-stone-900 via-[#1a1a1a] to-black p-8 shadow-2xl transition-transform duration-500 hover:-translate-y-1.5">
            <div class="flex items-start justify-between">
              <InOutLogo tone="light" size="sm" />
              <span class="rounded-full bg-[#d3ff00] px-3 py-1 text-[10px] font-bold tracking-wider text-[#111111] uppercase">
                80 €
              </span>
            </div>

            <div class="mt-10 border-t border-white/10 pt-6">
              <div class="text-[11px] font-semibold tracking-[0.2em] text-[#56ab29] uppercase">
                {t(COPY.gift.previewLabel)}
              </div>
              <div class="mt-2 text-sm text-stone-400">
                {t(COPY.gift.previewTo)}:{" "}
                <span class="font-semibold text-white">{t(COPY.gift.previewSampleName)}</span>
              </div>
              <div class="font-display mt-1 text-xl font-bold text-white uppercase">
                {t(COPY.gift.previewSampleTreatment)}
              </div>
            </div>

            <div class="mt-8 flex items-center justify-between text-xs text-stone-400">
              <span>{t(COPY.gift.validFor)}</span>
              <span class="font-mono text-stone-500">INOUT-MLG-2026</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
