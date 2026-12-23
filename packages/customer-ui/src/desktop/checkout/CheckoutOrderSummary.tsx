import type { AppliedBonusDiscount } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import type { CartItem } from "../cartStore";
import { COPY, useLocale } from "../i18n";
import {
  buildGiftPdfPreviewUrl,
  formatEuroPrice,
  getLocalizedBonusTitle,
} from "../treatmentHelpers";

export interface CheckoutOrderSummaryProps {
  items: readonly CartItem[];
  apiBaseUrl: string | undefined;
  displaySubtotalEur: number;
  displayDiscountEur: number;
  appliedBonuses: readonly AppliedBonusDiscount[];
  hasProducts: boolean;
  shippingFeeEur: number;
  displayTotalEur: number;
  onUpdateQuantity: (id: string, delta: number) => void;
  onRemoveItem: (id: string) => void;
}

function CheckoutSummaryItemRow(props: {
  item: CartItem;
  apiBaseUrl: string | undefined;
  onUpdateQuantity: (id: string, delta: number) => void;
  onRemoveItem: (id: string) => void;
}) {
  const { locale, t } = useLocale();

  return (
    <li class="flex gap-3 rounded-2xl border border-stone-200/80 bg-[#fafaf9] p-3">
      <Show when={props.item.image}>
        {(src) => (
          <img
            src={src()}
            alt={t(props.item.title)}
            class="h-16 w-16 shrink-0 rounded-xl object-cover"
          />
        )}
      </Show>
      <div class="flex min-w-0 flex-1 flex-col justify-between">
        <div>
          <div class="flex items-start justify-between gap-2">
            <span class="text-[10px] font-semibold tracking-wider text-[#36671b] uppercase">
              {t(COPY.cart.types[props.item.kind])}
            </span>
            <button
              type="button"
              onClick={() => props.onRemoveItem(props.item.id)}
              class="cursor-pointer text-[11px] text-[#7d7d7d] hover:text-rose-700"
            >
              {t(COPY.cart.remove)}
            </button>
          </div>
          <div class="mt-0.5 truncate text-sm font-semibold text-[#111111]">
            {t(props.item.title)}
          </div>
          <Show when={props.item.giftConfig}>
            {(cfg) => (
              <a
                href={buildGiftPdfPreviewUrl(props.apiBaseUrl, {
                  name: cfg().name,
                  treatmentIds: cfg().treatmentIds,
                  credit: cfg().credit,
                  locale: locale(),
                  message: cfg().message,
                })}
                target="_blank"
                rel="noopener noreferrer"
                class="mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold text-[#36671b] underline"
              >
                {t(COPY.giftPage.cartPreviewPdf)} ↗
              </a>
            )}
          </Show>
        </div>

        <div class="mt-2 flex items-center justify-between">
          <div class="inline-flex items-center rounded-lg border border-stone-300 bg-white">
            <button
              type="button"
              aria-label="Decrease quantity"
              onClick={() => props.onUpdateQuantity(props.item.id, -1)}
              class="cursor-pointer px-2 py-0.5 text-xs font-semibold hover:bg-stone-100"
            >
              −
            </button>
            <span class="px-2 text-xs font-semibold tabular-nums">{props.item.quantity}</span>
            <button
              type="button"
              aria-label="Increase quantity"
              onClick={() => props.onUpdateQuantity(props.item.id, 1)}
              class="cursor-pointer px-2 py-0.5 text-xs font-semibold hover:bg-stone-100"
            >
              +
            </button>
          </div>

          <span class="text-sm font-bold text-[#111111] tabular-nums">
            {formatEuroPrice(Math.round(props.item.price * props.item.quantity * 100) / 100)}
          </span>
        </div>
      </div>
    </li>
  );
}

function CheckoutSummaryTotals(props: {
  displaySubtotalEur: number;
  displayDiscountEur: number;
  appliedBonuses: readonly AppliedBonusDiscount[];
  hasProducts: boolean;
  shippingFeeEur: number;
  displayTotalEur: number;
}) {
  const { locale, t } = useLocale();

  return (
    <div class="mt-5 space-y-2 border-t border-stone-200 pt-4 text-sm">
      <div class="flex items-center justify-between text-[#555555]">
        <span>{t(COPY.cart.subtotal)}</span>
        <span class="font-medium tabular-nums">{formatEuroPrice(props.displaySubtotalEur)}</span>
      </div>

      <Show when={props.displayDiscountEur > 0}>
        <div class="rounded-xl border border-[#56ab29]/30 bg-[#f5f9f2] px-3 py-2 text-xs text-[#36671b]">
          <div class="flex items-center justify-between font-semibold">
            <span>{t(COPY.cart.packDiscount)}</span>
            <span class="tabular-nums">−{formatEuroPrice(props.displayDiscountEur)}</span>
          </div>
          <Show when={props.appliedBonuses.length > 0}>
            <div class="mt-1 flex flex-wrap gap-1">
              <For each={props.appliedBonuses}>
                {(bonus) => (
                  <span class="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold">
                    {bonus.quantity > 1 ? `${bonus.quantity}× ` : ""}
                    {getLocalizedBonusTitle(bonus, locale())}
                  </span>
                )}
              </For>
            </div>
          </Show>
        </div>
      </Show>

      <Show when={props.hasProducts}>
        <div class="flex items-center justify-between text-[#555555]">
          <span>{t(COPY.checkout.shippingLineLabel)}</span>
          <span class="font-medium tabular-nums">
            {props.shippingFeeEur === 0
              ? t(COPY.checkout.shippingFreeLabel)
              : formatEuroPrice(props.shippingFeeEur)}
          </span>
        </div>
      </Show>

      <div class="flex items-center justify-between border-t border-stone-200 pt-3">
        <span class="text-base font-bold text-[#111111]">{t(COPY.cart.totalToPay)}</span>
        <span class="font-display text-2xl font-bold text-[#111111] tabular-nums">
          {formatEuroPrice(props.displayTotalEur)}
        </span>
      </div>
    </div>
  );
}

export function CheckoutOrderSummary(props: CheckoutOrderSummaryProps) {
  const { t } = useLocale();
  const itemCount = () => props.items.reduce((sum, entry) => sum + entry.quantity, 0);

  return (
    <aside class="lg:sticky lg:top-24 lg:col-span-5">
      <div class="rounded-3xl border border-black/8 bg-white p-6 shadow-xs">
        <div class="flex items-center justify-between border-b border-stone-200 pb-4">
          <h2 class="font-display text-xl font-bold text-[#111111] uppercase">
            {t(COPY.checkout.summaryTitle)}
          </h2>
          <span class="rounded-full bg-[#eeeeee] px-2.5 py-0.5 text-xs font-semibold text-[#111111] tabular-nums">
            {itemCount()}
          </span>
        </div>

        <ul class="mt-4 space-y-3">
          <For each={props.items}>
            {(item) => (
              <CheckoutSummaryItemRow
                item={item}
                apiBaseUrl={props.apiBaseUrl}
                onUpdateQuantity={(id, delta) => props.onUpdateQuantity(id, delta)}
                onRemoveItem={(id) => props.onRemoveItem(id)}
              />
            )}
          </For>
        </ul>

        <CheckoutSummaryTotals
          displaySubtotalEur={props.displaySubtotalEur}
          displayDiscountEur={props.displayDiscountEur}
          appliedBonuses={props.appliedBonuses}
          hasProducts={props.hasProducts}
          shippingFeeEur={props.shippingFeeEur}
          displayTotalEur={props.displayTotalEur}
        />
      </div>
    </aside>
  );
}
