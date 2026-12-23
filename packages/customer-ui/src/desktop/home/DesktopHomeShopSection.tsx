import { For, Show, Suspense } from "solid-js";
import { useCart } from "../cartStore";
import { COPY, useLocale } from "../i18n";
import { PARTNER_BRANDS, SHOP_PRODUCTS, type ShopProductItem } from "../mockCatalog";
import { ProductCard } from "../ProductCard";
import { getProductsBasePath } from "../productHelpers";
import { useProducts } from "../productsStore";
import { formatEuroPrice } from "../treatmentHelpers";

function ShowcaseFallbackProductCard(props: {
  product: ShopProductItem;
  inCart: boolean;
  onAddToCart: () => void;
}) {
  const { t } = useLocale();

  return (
    <article class="group flex w-[78vw] max-w-[310px] shrink-0 snap-start flex-col overflow-hidden rounded-3xl border border-black/8 bg-white shadow-xs transition-shadow hover:shadow-md sm:w-auto sm:max-w-none sm:shrink">
      <div class="relative aspect-square overflow-hidden bg-[#eeeeee]">
        <img
          src={props.product.image}
          alt={t(props.product.title)}
          loading="lazy"
          decoding="async"
          class="card-photo-zoom h-full w-full object-cover"
        />
        <Show when={props.product.badge}>
          {(badge) => (
            <span class="absolute top-3 left-3 rounded-full bg-[#111111] px-2.5 py-1 text-[10px] font-bold tracking-wider text-[#d3ff00] uppercase">
              {t(badge())}
            </span>
          )}
        </Show>
      </div>

      <div class="flex flex-1 flex-col justify-between p-5">
        <div>
          <div class="text-[11px] font-semibold tracking-wider text-[#36671b] uppercase">
            {props.product.brand}
          </div>
          <h3 class="mt-1 text-base font-bold text-[#111111]">{t(props.product.title)}</h3>
          <p class="mt-0.5 text-xs text-[#7d7d7d]">{t(props.product.subtitle)}</p>
        </div>

        <div class="mt-5 flex items-center justify-between border-t border-stone-100 pt-4">
          <div class="flex items-baseline gap-2">
            <span class="font-display text-xl font-bold text-[#111111] tabular-nums">
              {formatEuroPrice(props.product.price)}
            </span>
            <Show when={props.product.originalPrice}>
              {(orig) => (
                <span class="text-xs text-[#7d7d7d] tabular-nums line-through">
                  {formatEuroPrice(orig())}
                </span>
              )}
            </Show>
          </div>

          <button
            type="button"
            onClick={() => props.onAddToCart()}
            class={`cursor-pointer rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
              props.inCart
                ? "bg-[#d3edc4] text-[#36671b]"
                : "bg-[#111111] text-white hover:bg-[#56ab29]"
            }`}
          >
            {props.inCart ? t(COPY.shop.added) : t(COPY.shop.addToCart)}
          </button>
        </div>
      </div>
    </article>
  );
}

/** Shop showcase with continuous partner brand marquee and live or fallback product cards. */
export function DesktopHomeShopSection() {
  const { locale, t } = useLocale();
  const { addItem, items } = useCart();
  const productsStore = useProducts();

  const liveShowcaseProducts = () => {
    const best = productsStore.bestSellers();
    if (best.length > 0) return best.slice(0, 4);
    return productsStore.products().slice(0, 4);
  };

  const isInCart = (id: string) => items().some((item) => item.id === id);

  return (
    <section id="shop" class="py-20">
      <div class="mx-auto max-w-7xl px-2 sm:px-6 xl:px-8">
        <div class="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <p class="text-xs font-semibold tracking-[0.2em] text-[#36671b] uppercase">
              {t(COPY.shop.eyebrow)}
            </p>
            <h2 class="font-display mt-2 text-3xl font-bold tracking-tight uppercase md:text-4xl">
              {t(COPY.shop.title)}
            </h2>
          </div>
          <div class="flex flex-col items-start gap-2 md:items-end">
            <p class="max-w-md text-sm text-[#7d7d7d] md:text-right">{t(COPY.shop.subtitle)}</p>
            <a
              href={getProductsBasePath(locale())}
              class="text-sm font-semibold text-[#111111] underline decoration-[#56ab29] decoration-2 underline-offset-4 hover:text-[#36671b]"
            >
              {t(COPY.shop.viewAllCta)} →
            </a>
          </div>
        </div>
      </div>

      {/* Continuous CSS Marquee */}
      <div class="mt-10 overflow-hidden border-y border-black/8 bg-white py-5">
        <div class="animate-marquee items-center gap-12">
          <For each={[...PARTNER_BRANDS, ...PARTNER_BRANDS]}>
            {(brand) => (
              <span class="font-display text-xl font-bold tracking-wider text-stone-400 uppercase transition-colors hover:text-[#111111]">
                {brand}
              </span>
            )}
          </For>
        </div>
      </div>

      <Suspense>
        <Show
          when={liveShowcaseProducts().length > 0}
          fallback={
            <div class="mx-auto mt-8 flex max-w-7xl snap-x snap-mandatory scroll-px-2 [scrollbar-width:none] gap-3 overflow-x-auto overscroll-x-contain px-2 pb-2 sm:mt-10 sm:grid sm:grid-cols-2 sm:gap-6 sm:overflow-visible sm:px-6 sm:pb-0 lg:grid-cols-4 xl:px-8 [&::-webkit-scrollbar]:hidden">
              <For each={SHOP_PRODUCTS}>
                {(product) => (
                  <ShowcaseFallbackProductCard
                    product={product}
                    inCart={isInCart(product.id)}
                    onAddToCart={() =>
                      addItem({
                        id: product.id,
                        kind: "product",
                        title: product.title,
                        subtitle: { es: product.brand, en: product.brand },
                        price: product.price,
                        image: product.image,
                      })
                    }
                  />
                )}
              </For>
            </div>
          }
        >
          <div class="mx-auto mt-8 flex max-w-7xl snap-x snap-mandatory scroll-px-2 [scrollbar-width:none] gap-3 overflow-x-auto overscroll-x-contain px-2 pb-2 sm:mt-10 sm:grid sm:grid-cols-2 sm:gap-6 sm:overflow-visible sm:px-6 sm:pb-0 lg:grid-cols-4 xl:px-8 [&::-webkit-scrollbar]:hidden">
            <For each={liveShowcaseProducts()}>
              {(product, index) => (
                <div class="flex w-[78vw] max-w-[310px] shrink-0 snap-start sm:w-auto sm:max-w-none sm:shrink [&>*]:w-full">
                  <ProductCard product={product} rank={index() + 1} />
                </div>
              )}
            </For>
          </div>
        </Show>
      </Suspense>
    </section>
  );
}
