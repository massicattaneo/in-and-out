import { useCart } from "../cartStore";
import { COPY, useLocale } from "../i18n";
import { getGiftBasePath } from "../treatmentHelpers";

export function GiftCardNotReadyCard() {
  const { locale, t } = useLocale();
  const { openDrawer } = useCart();

  return (
    <div class="rounded-3xl border border-black/8 bg-white p-8 text-center shadow-xs md:p-12">
      <div class="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#eeeeee] text-[#56ab29]">
        <svg
          class="h-8 w-8"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          aria-hidden="true"
        >
          <rect x="3" y="8" width="18" height="13" rx="2" />
          <path d="M12 8v13" />
          <path d="M3 12h18" />
          <path d="M12 8H7.5a2.5 2.5 0 1 1 0-5C11 3 12 8 12 8Z" />
          <path d="M12 8h4.5a2.5 2.5 0 1 0 0-5C13 3 12 8 12 8Z" />
        </svg>
      </div>
      <h1 class="font-display mt-5 text-2xl font-bold tracking-tight text-[#111111] uppercase md:text-3xl">
        {t(COPY.giftCardPage.notReadyTitle)}
      </h1>
      <p class="mx-auto mt-3 max-w-lg text-sm leading-relaxed text-[#7d7d7d]">
        {t(COPY.giftCardPage.notReadyDesc)}
      </p>
      <div class="mt-7 flex flex-wrap justify-center gap-3">
        <button
          type="button"
          onClick={openDrawer}
          class="cursor-pointer rounded-xl bg-[#111111] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#56ab29]"
        >
          {t(COPY.giftCardPage.goToCart)}
        </button>
        <a
          href={getGiftBasePath(locale())}
          class="rounded-xl border border-black/15 bg-white px-5 py-2.5 text-xs font-semibold text-[#111111] transition-colors hover:bg-[#eeeeee]"
        >
          {t(COPY.giftCardPage.createNewGift)}
        </a>
      </div>
    </div>
  );
}
