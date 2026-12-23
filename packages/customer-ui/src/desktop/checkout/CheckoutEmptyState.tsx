import { Show } from "solid-js";
import { COPY, useLocale } from "../i18n";
import { getProductsBasePath } from "../productHelpers";
import { getGiftBasePath, getTreatmentsBasePath } from "../treatmentHelpers";

export interface CheckoutEmptyStateProps {
  pendingAddCart: boolean;
}

export function CheckoutEmptyState(props: CheckoutEmptyStateProps) {
  const { locale, t } = useLocale();

  return (
    <Show
      when={!props.pendingAddCart}
      fallback={
        <section
          aria-busy="true"
          class="rounded-3xl border border-black/8 bg-white px-6 py-14 text-center shadow-xs"
        >
          <div class="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-[#d3edc4] border-t-[#56ab29]" />
          <p class="mt-4 text-sm text-[#7d7d7d]">{t(COPY.checkout.loadingCart)}</p>
        </section>
      }
    >
      <section class="rounded-3xl border border-black/8 bg-white px-6 py-14 text-center shadow-xs">
        <div class="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#eeeeee] text-[#56ab29]">
          <svg
            class="h-8 w-8"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.7"
            aria-hidden="true"
          >
            <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
            <path d="M3 6h18" />
            <path d="M16 10a4 4 0 0 1-8 0" />
          </svg>
        </div>
        <h2 class="mt-4 text-xl font-bold text-[#111111]">{t(COPY.checkout.emptyTitle)}</h2>
        <p class="mx-auto mt-2 max-w-md text-sm text-[#7d7d7d]">{t(COPY.checkout.emptyDesc)}</p>
        <div class="mt-6 flex flex-wrap justify-center gap-3">
          <a
            href={getTreatmentsBasePath(locale())}
            class="inline-flex items-center rounded-xl bg-[#111111] px-5 py-2.5 text-sm font-semibold text-white hover:bg-black"
          >
            {t(COPY.checkout.exploreTreatments)}
          </a>
          <a
            href={getProductsBasePath(locale())}
            class="inline-flex items-center rounded-xl border border-stone-300 bg-white px-5 py-2.5 text-sm font-semibold text-[#111111] hover:border-[#56ab29]"
          >
            {t(COPY.cart.exploreShop)}
          </a>
          <a
            href={getGiftBasePath(locale())}
            class="inline-flex items-center rounded-xl border border-stone-300 bg-white px-5 py-2.5 text-sm font-semibold text-[#111111] hover:border-[#56ab29]"
          >
            {t(COPY.checkout.exploreGifts)}
          </a>
        </div>
      </section>
    </Show>
  );
}
