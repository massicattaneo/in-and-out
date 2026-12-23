import { COPY, useLocale } from "../i18n";
import { getGiftBasePath } from "../treatmentHelpers";

export function BonusesGiftBanner() {
  const { locale, t } = useLocale();

  return (
    <div class="mt-14 flex flex-col justify-between gap-6 rounded-3xl bg-[#111111] p-8 text-white md:flex-row md:items-center md:p-10">
      <div class="max-w-xl">
        <span class="inline-block rounded-full border border-[#feaeff]/30 bg-[#feaeff]/10 px-3 py-1 text-[11px] font-semibold tracking-wider text-[#feaeff] uppercase">
          {t(COPY.bonusesPage.giftCtaEyebrow)}
        </span>
        <h2 class="font-display mt-3 text-2xl font-bold tracking-tight uppercase md:text-3xl">
          {t(COPY.bonusesPage.giftCtaTitle)}
        </h2>
        <p class="mt-2 text-sm text-stone-300">{t(COPY.bonusesPage.giftCtaSubtitle)}</p>
      </div>
      <a
        href={getGiftBasePath(locale())}
        class="inline-flex shrink-0 items-center justify-center rounded-xl bg-[#56ab29] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#36671b]"
      >
        {t(COPY.bonusesPage.giftCtaButton)} →
      </a>
    </div>
  );
}
