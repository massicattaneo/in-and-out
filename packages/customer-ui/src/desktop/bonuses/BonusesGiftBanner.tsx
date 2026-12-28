import { COPY, useLocale } from "../i18n";
import { BotanicalSageBackdrop } from "../PageHeroBanner";
import { getGiftBasePath } from "../treatmentHelpers";

export function BonusesGiftBanner() {
  const { locale, t } = useLocale();

  return (
    <div class="relative mt-14 flex flex-col justify-between gap-6 overflow-hidden rounded-3xl border border-[#1c2e16]/12 bg-[linear-gradient(116deg,#eff7ec_0%,#deeed7_42%,#c8e0bd_76%,#b4d4a6_100%)] p-8 text-[#142010] shadow-lg md:flex-row md:items-center md:p-10">
      <BotanicalSageBackdrop />
      <div class="relative max-w-xl">
        <span class="inline-block rounded-full border border-[#56ab29]/25 bg-white/75 px-3 py-1 text-[11px] font-semibold tracking-wider text-[#2d6912] uppercase backdrop-blur-md">
          {t(COPY.bonusesPage.giftCtaEyebrow)}
        </span>
        <h2 class="font-display mt-3 text-2xl font-bold tracking-tight text-[#142010] uppercase md:text-3xl">
          {t(COPY.bonusesPage.giftCtaTitle)}
        </h2>
        <p class="mt-2 text-sm text-[#283823]">{t(COPY.bonusesPage.giftCtaSubtitle)}</p>
      </div>
      <a
        href={getGiftBasePath(locale())}
        class="relative inline-flex shrink-0 items-center justify-center rounded-xl bg-[#56ab29] px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#36671b]"
      >
        {t(COPY.bonusesPage.giftCtaButton)} →
      </a>
    </div>
  );
}
