import { COPY, useLocale } from "../i18n";
import { getProductsBasePath } from "../productHelpers";
import { useLocaleSwitch } from "../useLocaleSwitch";

export function CheckoutHeader() {
  const { locale, t } = useLocale();
  const switchLocale = useLocaleSwitch();

  return (
    <div class="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        <span class="inline-flex items-center gap-2 rounded-full bg-[#d3edc4] px-3 py-1 text-[11px] font-semibold tracking-wider text-[#36671b] uppercase">
          <span class="h-1.5 w-1.5 rounded-full bg-[#56ab29]" aria-hidden="true" />
          {t(COPY.checkout.eyebrow)}
        </span>
        <h1 class="font-display mt-3 text-3xl font-bold tracking-tight text-[#111111] uppercase sm:text-4xl">
          {t(COPY.checkout.title)}
        </h1>
        <p class="mt-1.5 max-w-2xl text-sm text-[#555555]">{t(COPY.checkout.subtitle)}</p>
      </div>

      <div class="flex items-center gap-3">
        <button
          type="button"
          onClick={() => switchLocale(locale() === "en" ? "es" : "en")}
          class="cursor-pointer rounded-full border border-black/10 bg-white px-3 py-1.5 text-xs font-semibold text-[#111111] transition-colors hover:border-[#56ab29]"
        >
          {locale() === "en" ? "ES" : "EN"}
        </button>
        <a
          href={getProductsBasePath(locale())}
          class="rounded-xl border border-black/10 bg-white px-4 py-2 text-xs font-semibold text-[#111111] transition-colors hover:border-[#56ab29]"
        >
          ← {t(COPY.checkout.backToShop)}
        </a>
      </div>
    </div>
  );
}
