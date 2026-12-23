import { RouterContext } from "@solidjs/router";
import { For, onCleanup, onMount, Show, useContext } from "solid-js";
import { isServer } from "solid-js/web";
import { CartDrawerItemRow } from "./cart/CartDrawerItemRow";
import { CartDrawerSummaryFooter } from "./cart/CartDrawerSummaryFooter";
import { useCart } from "./cartStore";
import { COPY, useLocale } from "./i18n";
import { getProductsBasePath } from "./productHelpers";
import { getCheckoutBasePath, navigateInternalUrl } from "./treatmentHelpers";

export interface CartDrawerProps {
  onCheckoutClick?: () => void;
  /** Called right before navigating away from the drawer (e.g. checkout or shop link). */
  onBeforeNavigate?: () => void;
}

function CartDrawerHeader(props: { totalCount: number; onClose: () => void }) {
  const { t } = useLocale();

  return (
    <div class="flex items-start justify-between border-b border-stone-200 px-6 py-5">
      <div>
        <div class="flex items-center gap-2.5">
          <h2 class="font-display text-2xl font-bold tracking-tight uppercase">
            {t(COPY.cart.title)}
          </h2>
          <Show when={props.totalCount > 0}>
            <span class="rounded-full bg-[#d3edc4] px-2.5 py-0.5 text-xs font-semibold text-[#36671b] tabular-nums">
              {props.totalCount}{" "}
              {props.totalCount === 1 ? t(COPY.cart.itemSingle) : t(COPY.cart.itemsCount)}
            </span>
          </Show>
        </div>
        <p class="mt-1 text-xs text-[#7d7d7d]">{t(COPY.cart.subtitle)}</p>
      </div>

      <button
        type="button"
        onClick={() => props.onClose()}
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
  );
}

function CartDrawerEmptyState(props: { onExploreShop: () => void }) {
  const { locale, t } = useLocale();

  return (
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
      <h3 class="mt-4 text-base font-semibold text-[#111111]">{t(COPY.cart.emptyTitle)}</h3>
      <p class="mt-1.5 max-w-xs text-sm text-[#7d7d7d]">{t(COPY.cart.emptyDesc)}</p>
      <a
        href={getProductsBasePath(locale())}
        onClick={() => props.onExploreShop()}
        class="mt-6 inline-flex items-center rounded-xl bg-[#111111] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-black"
      >
        {t(COPY.cart.exploreShop)}
      </a>
    </div>
  );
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

  const handleExploreShop = () => {
    closeDrawer();
    props.onBeforeNavigate?.();
  };

  const handleCheckout = () => {
    closeDrawer();
    props.onBeforeNavigate?.();
    if (props.onCheckoutClick) {
      props.onCheckoutClick();
    } else {
      navigateInternalUrl(router, getCheckoutBasePath(locale()));
    }
  };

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
          <CartDrawerHeader totalCount={totalCount()} onClose={closeDrawer} />

          <div class="flex-1 overflow-y-auto px-6 py-5">
            <Show
              when={items().length > 0}
              fallback={<CartDrawerEmptyState onExploreShop={handleExploreShop} />}
            >
              <ul class="space-y-4">
                <For each={items()}>
                  {(item) => (
                    <CartDrawerItemRow
                      item={item}
                      onUpdateQuantity={updateQuantity}
                      onRemove={removeItem}
                    />
                  )}
                </For>
              </ul>
            </Show>
          </div>

          <Show when={items().length > 0}>
            <CartDrawerSummaryFooter
              subtotal={subtotal()}
              bundleDiscount={bundleDiscount()}
              appliedBonuses={appliedBonuses()}
              total={total()}
              onClose={closeDrawer}
              onCheckout={handleCheckout}
            />
          </Show>
        </aside>
      </div>
    </Show>
  );
}
