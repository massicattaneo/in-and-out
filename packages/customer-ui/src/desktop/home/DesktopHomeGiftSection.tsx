import { Button, InOutLogo } from "@in-and-out/ui";
import { Show } from "solid-js";
import { COPY, useLocale } from "../i18n";
import { BotanicalSageBackdrop } from "../PageHeroBanner";
import { getGiftBasePath } from "../treatmentHelpers";

export interface DesktopHomeGiftSectionProps {
  onGiftClick?: () => void;
}

/** Sunlit botanical sage gift voucher showcase section on the desktop home page. */
export function DesktopHomeGiftSection(props: DesktopHomeGiftSectionProps) {
  const { locale, t } = useLocale();

  return (
    <section
      id="gift"
      class="relative overflow-hidden border-y border-[#1c2e16]/10 bg-[linear-gradient(116deg,#eff7ec_0%,#deeed7_42%,#c8e0bd_76%,#b4d4a6_100%)] py-20 text-[#142010]"
    >
      <BotanicalSageBackdrop />

      <div class="relative mx-auto grid max-w-7xl grid-cols-1 items-center gap-12 px-2 sm:px-6 lg:grid-cols-12 xl:px-8">
        <div class="lg:col-span-6">
          <span class="inline-block rounded-full border border-[#56ab29]/25 bg-white/75 px-3.5 py-1 text-xs font-semibold tracking-wider text-[#2d6912] uppercase backdrop-blur-md">
            {t(COPY.gift.eyebrow)}
          </span>
          <h2 class="font-display mt-5 text-4xl leading-none font-bold tracking-tight text-[#142010] uppercase md:text-5xl">
            {t(COPY.gift.title)}
          </h2>
          <p class="mt-4 max-w-lg text-sm leading-relaxed text-[#283823] md:text-base">
            {t(COPY.gift.subtitle)}
          </p>
          <div class="mt-8 flex flex-wrap items-center gap-3.5">
            <Show
              when={props.onGiftClick}
              fallback={
                <a
                  href={getGiftBasePath(locale())}
                  class="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#56ab29] px-5 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#36671b]"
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
          <div class="group relative mx-auto max-w-lg overflow-hidden rounded-3xl border border-[#1c2e16]/12 bg-[linear-gradient(135deg,#ffffff_0%,#f4faf1_62%,#e3f1dc_100%)] p-8 text-[#142010] shadow-xl transition-transform duration-500 hover:-translate-y-1.5">
            <div
              class="pointer-events-none absolute -top-16 -right-16 h-48 w-48 rounded-full bg-[#56ab29]/15 blur-3xl"
              aria-hidden="true"
            />
            <div class="relative flex items-start justify-between">
              <InOutLogo tone="dark" size="sm" />
              <span class="rounded-full bg-[#56ab29] px-3 py-1 text-[10px] font-bold tracking-wider text-white uppercase shadow-2xs">
                80 €
              </span>
            </div>

            <div class="relative mt-10 border-t border-[#1c2e16]/10 pt-6">
              <div class="text-[11px] font-semibold tracking-[0.2em] text-[#2d6912] uppercase">
                {t(COPY.gift.previewLabel)}
              </div>
              <div class="mt-2 text-sm text-[#3b5233]">
                {t(COPY.gift.previewTo)}:{" "}
                <span class="font-semibold text-[#142010]">{t(COPY.gift.previewSampleName)}</span>
              </div>
              <div class="font-display mt-1 text-xl font-bold text-[#142010] uppercase">
                {t(COPY.gift.previewSampleTreatment)}
              </div>
            </div>

            <div class="relative mt-8 flex items-center justify-between text-xs text-[#3b5233]">
              <span>{t(COPY.gift.validFor)}</span>
              <span class="font-mono text-[#526b49]">INOUT-MLG-2026</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
