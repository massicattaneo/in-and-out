import type { AppliedBonusDiscount } from "@in-and-out/domain/pricing";
import { Button } from "@in-and-out/ui";
import { For, Show } from "solid-js";
import { COPY, useLocale } from "../i18n";
import { formatEuroPrice, getLocalizedBonusTitle } from "../treatmentHelpers";

export interface CartDrawerSummaryFooterProps {
  subtotal: number;
  bundleDiscount: number;
  appliedBonuses: AppliedBonusDiscount[];
  total: number;
  onClose: () => void;
  onCheckout: () => void;
}

/** Price breakdown and checkout action buttons at the bottom of the shopping bag drawer. */
export function CartDrawerSummaryFooter(props: CartDrawerSummaryFooterProps) {
  const { locale, t } = useLocale();

  return (
    <div class="border-t border-stone-200 bg-[#eeeeee]/40 px-6 py-5">
      <Show
        when={props.bundleDiscount > 0}
        fallback={
          <div class="flex items-center justify-between">
            <span class="text-sm font-medium text-[#7d7d7d]">{t(COPY.cart.subtotal)}</span>
            <span class="font-display text-2xl font-bold text-[#111111] tabular-nums">
              {formatEuroPrice(props.total)}
            </span>
          </div>
        }
      >
        <div class="space-y-2">
          <div class="flex items-center justify-between text-xs text-[#7d7d7d]">
            <span>{t(COPY.cart.subtotal)}</span>
            <span class="tabular-nums line-through">
              {formatEuroPrice(Math.round(props.subtotal * 100) / 100)}
            </span>
          </div>
          <div class="rounded-xl border border-[#56ab29]/30 bg-[#d3edc4]/45 px-3 py-2">
            <div class="flex items-center justify-between text-xs font-semibold text-[#36671b]">
              <span>{t(COPY.cart.packDiscount)}</span>
              <span class="tabular-nums">−{formatEuroPrice(props.bundleDiscount)}</span>
            </div>
            <div class="mt-1 flex flex-wrap gap-1">
              <For each={props.appliedBonuses}>
                {(bonus) => (
                  <span class="rounded-full bg-white/80 px-2 py-0.5 text-[10px] font-semibold text-[#36671b]">
                    {bonus.quantity > 1 ? `${bonus.quantity}× ` : ""}
                    {getLocalizedBonusTitle(bonus, locale())}
                  </span>
                )}
              </For>
            </div>
          </div>
          <div class="flex items-center justify-between pt-1">
            <span class="text-sm font-semibold text-[#111111]">{t(COPY.cart.totalToPay)}</span>
            <span class="font-display text-2xl font-bold text-[#111111] tabular-nums">
              {formatEuroPrice(props.total)}
            </span>
          </div>
        </div>
      </Show>
      <div class="mt-4 flex flex-col gap-2">
        <Button variant="brand" class="w-full" onClick={() => props.onCheckout()}>
          {t(COPY.cart.checkout)}
        </Button>
        <Button variant="ghost" class="w-full" onClick={() => props.onClose()}>
          {t(COPY.cart.continueShopping)}
        </Button>
      </div>
    </div>
  );
}
