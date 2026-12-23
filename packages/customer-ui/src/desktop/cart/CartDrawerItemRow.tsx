import { For, Show } from "solid-js";
import { useCustomerPlatform } from "../../CustomerHomePage";
import type { CartItem } from "../cartStore";
import { COPY, useLocale } from "../i18n";
import {
  buildGiftPdfPreviewUrl,
  formatEuroPrice,
  getLocalizedBonusTitle,
} from "../treatmentHelpers";

export interface CartDrawerItemRowProps {
  item: CartItem;
  onUpdateQuantity: (id: string, delta: number) => void;
  onRemove: (id: string) => void;
}

/** Single shopping bag line item with bonuses, gift preview link, and quantity controls. */
export function CartDrawerItemRow(props: CartDrawerItemRowProps) {
  const { locale, t } = useLocale();
  const platform = useCustomerPlatform();

  const originalLineTotal = () => {
    const { originalPrice, price, quantity } = props.item;
    if (originalPrice === undefined || originalPrice <= price) return undefined;
    return Math.round(originalPrice * quantity * 100) / 100;
  };

  return (
    <li class="flex gap-4 rounded-2xl border border-stone-200/80 bg-[#eeeeee]/45 p-3.5">
      <Show when={props.item.image}>
        {(src) => (
          <img
            src={src()}
            alt={t(props.item.title)}
            class="h-20 w-20 shrink-0 rounded-xl object-cover"
          />
        )}
      </Show>
      <div class="flex min-w-0 flex-1 flex-col justify-between">
        <div>
          <div class="flex items-start justify-between gap-2">
            <span class="rounded-md bg-white px-2 py-0.5 text-[10px] font-semibold tracking-wider text-[#36671b] uppercase">
              {t(COPY.cart.types[props.item.kind])}
            </span>
            <button
              type="button"
              onClick={() => props.onRemove(props.item.id)}
              class="cursor-pointer text-xs text-[#7d7d7d] transition-colors hover:text-[#111111]"
            >
              {t(COPY.cart.remove)}
            </button>
          </div>
          <h3 class="mt-1 truncate text-sm font-semibold text-[#111111]">{t(props.item.title)}</h3>
          <Show when={props.item.subtitle}>
            {(sub) => <p class="truncate text-xs text-[#7d7d7d]">{t(sub())}</p>}
          </Show>
          <Show when={props.item.appliedBonuses && props.item.appliedBonuses.length > 0}>
            <div class="mt-1 flex flex-wrap gap-1">
              <For each={props.item.appliedBonuses}>
                {(bonus) => (
                  <span class="rounded-full bg-[#d3edc4] px-2 py-0.5 text-[10px] font-semibold text-[#36671b]">
                    {bonus.quantity > 1 ? `${bonus.quantity}× ` : ""}
                    {getLocalizedBonusTitle(bonus, locale())} (−{formatEuroPrice(bonus.savings)})
                  </span>
                )}
              </For>
            </div>
          </Show>
          <Show when={props.item.giftConfig}>
            {(config) => (
              <a
                href={buildGiftPdfPreviewUrl(platform().apiBaseUrl, {
                  name: config().name,
                  treatmentIds: config().treatmentIds,
                  credit: config().credit,
                  locale: locale(),
                  message: config().message,
                })}
                target="_blank"
                rel="noopener noreferrer"
                class="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[#36671b] underline decoration-[#56ab29]/60 underline-offset-2 hover:text-[#111111]"
              >
                <span>{t(COPY.giftPage.cartPreviewPdf)}</span>
                <span aria-hidden="true">↗</span>
              </a>
            )}
          </Show>
        </div>

        <div class="mt-3 flex items-center justify-between">
          <div class="inline-flex items-center rounded-lg border border-stone-300 bg-white">
            <button
              type="button"
              aria-label="Decrease quantity"
              onClick={() => props.onUpdateQuantity(props.item.id, -1)}
              class="cursor-pointer px-2.5 py-1 text-sm font-medium text-[#111111] hover:bg-stone-100"
            >
              −
            </button>
            <span class="px-2 text-xs font-semibold tabular-nums">{props.item.quantity}</span>
            <button
              type="button"
              aria-label="Increase quantity"
              onClick={() => props.onUpdateQuantity(props.item.id, 1)}
              class="cursor-pointer px-2.5 py-1 text-sm font-medium text-[#111111] hover:bg-stone-100"
            >
              +
            </button>
          </div>
          <div class="flex items-baseline gap-1.5">
            <Show when={originalLineTotal()}>
              {(original) => (
                <span class="text-xs text-[#7d7d7d] tabular-nums line-through">
                  {formatEuroPrice(original())}
                </span>
              )}
            </Show>
            <span class="text-sm font-bold text-[#111111] tabular-nums">
              {formatEuroPrice(Math.round(props.item.price * props.item.quantity * 100) / 100)}
            </span>
          </div>
        </div>
      </div>
    </li>
  );
}
