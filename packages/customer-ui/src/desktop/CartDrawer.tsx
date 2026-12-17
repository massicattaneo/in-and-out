import { Button } from "@in-and-out/ui";
import { RouterContext } from "@solidjs/router";
import { For, onCleanup, onMount, Show, useContext } from "solid-js";
import { isServer } from "solid-js/web";
import { useCustomerPlatform } from "../CustomerHomePage";
import { useCart } from "./cartStore";
import { COPY, useLocale } from "./i18n";
import { getProductsBasePath } from "./productHelpers";
import {
  buildGiftPdfPreviewUrl,
  formatEuroPrice,
  getCheckoutBasePath,
  getLocalizedBonusTitle,
  navigateInternalUrl,
} from "./treatmentHelpers";

export interface CartDrawerProps {
  onCheckoutClick?: () => void;
  /** Called right before navigating away from the drawer (e.g. checkout or shop link). */
  onBeforeNavigate?: () => void;
}

/** Slide-over shopping bag drawer accessible from any view in the desktop web app. */
export function CartDrawer(props: CartDrawerProps) {
  const {
    items,
    isOpen,
    totalCount,
    subtotal,
    bundleDiscount,
    appliedBonuses,
    total,
    closeDrawer,
    updateQuantity,
    removeItem,
  } = useCart();
  const { locale, t } = useLocale();
  const platform = useCustomerPlatform();
  const router = useContext(RouterContext);

  onMount(() => {
    if (isServer) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && isOpen()) {
        closeDrawer();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    onCleanup(() => document.removeEventListener("keydown", onKeyDown));
  });

  return (
    <Show when={isOpen()}>
      <div
        class="fixed inset-0 z-50 flex justify-end"
        role="dialog"
        aria-modal="true"
        aria-label={t(COPY.cart.title)}
      >
        <button
          type="button"
          aria-label="Close bag"
          onClick={closeDrawer}
          class="animate-backdrop-in fixed inset-0 cursor-pointer bg-black/55 backdrop-blur-xs"
        />

        <aside class="animate-drawer-in relative z-10 flex h-full w-full max-w-md flex-col bg-white text-[#111111] shadow-2xl">
          <div class="flex items-start justify-between border-b border-stone-200 px-6 py-5">
            <div>
              <div class="flex items-center gap-2.5">
                <h2 class="font-display text-2xl font-bold tracking-tight uppercase">
                  {t(COPY.cart.title)}
                </h2>
                <Show when={totalCount() > 0}>
                  <span class="rounded-full bg-[#d3edc4] px-2.5 py-0.5 text-xs font-semibold text-[#36671b] tabular-nums">
                    {totalCount()}{" "}
                    {totalCount() === 1 ? t(COPY.cart.itemSingle) : t(COPY.cart.itemsCount)}
                  </span>
                </Show>
              </div>
              <p class="mt-1 text-xs text-[#7d7d7d]">{t(COPY.cart.subtitle)}</p>
            </div>

            <button
              type="button"
              onClick={closeDrawer}
              aria-label="Close"
              class="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl text-[#7d7d7d] transition-colors hover:bg-[#eeeeee] hover:text-[#111111]"
            >
              <svg
                class="h-5 w-5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                aria-hidden="true"
              >
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          </div>

          <div class="flex-1 overflow-y-auto px-6 py-5">
            <Show
              when={items().length > 0}
              fallback={
                <div class="flex h-full flex-col items-center justify-center py-12 text-center">
                  <div class="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#eeeeee] text-[#56ab29]">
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
                  <h3 class="mt-4 text-base font-semibold text-[#111111]">
                    {t(COPY.cart.emptyTitle)}
                  </h3>
                  <p class="mt-1.5 max-w-xs text-sm text-[#7d7d7d]">{t(COPY.cart.emptyDesc)}</p>
                  <a
                    href={getProductsBasePath(locale())}
                    onClick={() => {
                      closeDrawer();
                      props.onBeforeNavigate?.();
                    }}
                    class="mt-6 inline-flex items-center rounded-xl bg-[#111111] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-black"
                  >
                    {t(COPY.cart.exploreShop)}
                  </a>
                </div>
              }
            >
              <ul class="space-y-4">
                <For each={items()}>
                  {(item) => (
                    <li class="flex gap-4 rounded-2xl border border-stone-200/80 bg-[#eeeeee]/45 p-3.5">
                      <Show when={item.image}>
                        {(src) => (
                          <img
                            src={src()}
                            alt={t(item.title)}
                            class="h-20 w-20 shrink-0 rounded-xl object-cover"
                          />
                        )}
                      </Show>
                      <div class="flex min-w-0 flex-1 flex-col justify-between">
                        <div>
                          <div class="flex items-start justify-between gap-2">
                            <span class="rounded-md bg-white px-2 py-0.5 text-[10px] font-semibold tracking-wider text-[#36671b] uppercase">
                              {t(COPY.cart.types[item.kind])}
                            </span>
                            <button
                              type="button"
                              onClick={() => removeItem(item.id)}
                              class="cursor-pointer text-xs text-[#7d7d7d] transition-colors hover:text-[#111111]"
                            >
                              {t(COPY.cart.remove)}
                            </button>
                          </div>
                          <h3 class="mt-1 truncate text-sm font-semibold text-[#111111]">
                            {t(item.title)}
                          </h3>
                          <Show when={item.subtitle}>
                            {(sub) => <p class="truncate text-xs text-[#7d7d7d]">{t(sub())}</p>}
                          </Show>
                          <Show when={item.appliedBonuses && item.appliedBonuses.length > 0}>
                            <div class="mt-1 flex flex-wrap gap-1">
                              <For each={item.appliedBonuses}>
                                {(bonus) => (
                                  <span class="rounded-full bg-[#d3edc4] px-2 py-0.5 text-[10px] font-semibold text-[#36671b]">
                                    {bonus.quantity > 1 ? `${bonus.quantity}× ` : ""}
                                    {getLocalizedBonusTitle(bonus, locale())} (−
                                    {formatEuroPrice(bonus.savings)})
                                  </span>
                                )}
                              </For>
                            </div>
                          </Show>
                          <Show when={item.giftConfig}>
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
                              onClick={() => updateQuantity(item.id, -1)}
                              class="cursor-pointer px-2.5 py-1 text-sm font-medium text-[#111111] hover:bg-stone-100"
                            >
                              −
                            </button>
                            <span class="px-2 text-xs font-semibold tabular-nums">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              aria-label="Increase quantity"
                              onClick={() => updateQuantity(item.id, 1)}
                              class="cursor-pointer px-2.5 py-1 text-sm font-medium text-[#111111] hover:bg-stone-100"
                            >
                              +
                            </button>
                          </div>
                          <div class="flex items-baseline gap-1.5">
                            <Show
                              when={
                                item.originalPrice !== undefined && item.originalPrice > item.price
                              }
                            >
                              <span class="text-xs text-[#7d7d7d] tabular-nums line-through">
                                {formatEuroPrice(
                                  Math.round(item.originalPrice! * item.quantity * 100) / 100,
                                )}
                              </span>
                            </Show>
                            <span class="text-sm font-bold text-[#111111] tabular-nums">
                              {formatEuroPrice(Math.round(item.price * item.quantity * 100) / 100)}
                            </span>
                          </div>
                        </div>
                      </div>
                    </li>
                  )}
                </For>
              </ul>
            </Show>
          </div>

          <Show when={items().length > 0}>
            <div class="border-t border-stone-200 bg-[#eeeeee]/40 px-6 py-5">
              <Show
                when={bundleDiscount() > 0}
                fallback={
                  <div class="flex items-center justify-between">
                    <span class="text-sm font-medium text-[#7d7d7d]">{t(COPY.cart.subtotal)}</span>
                    <span class="font-display text-2xl font-bold text-[#111111] tabular-nums">
                      {formatEuroPrice(total())}
                    </span>
                  </div>
                }
              >
                <div class="space-y-2">
                  <div class="flex items-center justify-between text-xs text-[#7d7d7d]">
                    <span>{t(COPY.cart.subtotal)}</span>
                    <span class="tabular-nums line-through">
                      {formatEuroPrice(Math.round(subtotal() * 100) / 100)}
                    </span>
                  </div>
                  <div class="rounded-xl border border-[#56ab29]/30 bg-[#d3edc4]/45 px-3 py-2">
                    <div class="flex items-center justify-between text-xs font-semibold text-[#36671b]">
                      <span>{t(COPY.cart.packDiscount)}</span>
                      <span class="tabular-nums">−{formatEuroPrice(bundleDiscount())}</span>
                    </div>
                    <div class="mt-1 flex flex-wrap gap-1">
                      <For each={appliedBonuses()}>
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
                    <span class="text-sm font-semibold text-[#111111]">
                      {t(COPY.cart.totalToPay)}
                    </span>
                    <span class="font-display text-2xl font-bold text-[#111111] tabular-nums">
                      {formatEuroPrice(total())}
                    </span>
                  </div>
                </div>
              </Show>
              <div class="mt-4 flex flex-col gap-2">
                <Button
                  variant="brand"
                  class="w-full"
                  onClick={() => {
                    closeDrawer();
                    props.onBeforeNavigate?.();
                    if (props.onCheckoutClick) {
                      props.onCheckoutClick();
                    } else {
                      navigateInternalUrl(router, getCheckoutBasePath(locale()));
                    }
                  }}
                >
                  {t(COPY.cart.checkout)}
                </Button>
                <Button variant="ghost" class="w-full" onClick={closeDrawer}>
                  {t(COPY.cart.continueShopping)}
                </Button>
              </div>
            </div>
          </Show>
        </aside>
      </div>
    </Show>
  );
}
