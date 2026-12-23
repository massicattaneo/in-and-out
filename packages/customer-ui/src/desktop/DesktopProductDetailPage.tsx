import type { PublicProduct } from "@in-and-out/domain";
import { useParams } from "@solidjs/router";
import { Show, Suspense } from "solid-js";
import { COPY, useLocale } from "./i18n";
import {
  getProductBrandHref,
  getProductHref,
  getProductsBasePath,
  type ProductBrandTab,
} from "./productHelpers";
import { createProductDetailState } from "./products/createProductDetailState";
import { ProductDetailArticle } from "./products/ProductDetailArticle";
import { ProductDetailBanner } from "./products/ProductDetailBanner";
import { RelatedProductsSection } from "./products/RelatedProductsSection";
import { SeoHead } from "./seo";

export interface DesktopProductDetailPageProps {
  categorySlug?: string;
  productSlug?: string;
  products?: PublicProduct[];
}

function ProductNotFoundCard(props: { brandTab?: ProductBrandTab }) {
  const { locale, t } = useLocale();
  return (
    <div class="rounded-3xl border border-black/8 bg-white p-10 text-center">
      <h1 class="font-display text-2xl font-bold text-[#111111] uppercase">
        {t(COPY.productsPage.productNotFoundTitle)}
      </h1>
      <p class="mt-2 text-sm text-[#7d7d7d]">{t(COPY.productsPage.productNotFoundDesc)}</p>
      <div class="mt-6 flex flex-wrap justify-center gap-3">
        <Show when={props.brandTab}>
          {(brand) => (
            <a
              href={getProductBrandHref(brand(), locale())}
              class="inline-flex items-center gap-2 rounded-xl border border-black/15 bg-white px-5 py-2.5 text-xs font-semibold text-[#111111] transition-colors hover:bg-[#eeeeee]"
            >
              <span aria-hidden="true">←</span>
              <span>{brand().displayBrand}</span>
            </a>
          )}
        </Show>
        <a
          href={getProductsBasePath(locale())}
          class="inline-flex items-center gap-2 rounded-xl bg-[#111111] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#56ab29]"
        >
          <span>{t(COPY.productsPage.backToShop)}</span>
        </a>
      </div>
    </div>
  );
}

function DesktopProductDetailPageContent(props: DesktopProductDetailPageProps) {
  const { locale, t } = useLocale();
  const state = createProductDetailState(props);

  return (
    <>
      <Show when={state.product()}>
        {(current) => (
          <SeoHead
            title={`${state.displayTitle()} · ${state.displayBrand()} | In&Out Belleza Málaga`}
            description={state.seoDescription()}
            canonicalPath={state.canonicalPath()}
            alternates={{
              es: getProductHref(current(), state.products(), "es"),
              en: getProductHref(current(), state.products(), "en"),
            }}
            image={state.resolvedSrc()}
            ogType="product"
            jsonLd={state.jsonLd()}
          />
        )}
      </Show>

      <ProductDetailBanner
        product={state.product()}
        brandTab={state.brandTab()}
        displayBrand={state.displayBrand()}
        displayTitle={state.displayTitle()}
      />

      <section class="mx-auto max-w-7xl px-2 py-12 sm:px-6 xl:px-8">
        <Show
          when={!state.hasError()}
          fallback={
            <div class="rounded-3xl border border-black/8 bg-white p-10 text-center">
              <p class="text-sm text-[#7d7d7d]">{t(COPY.productsPage.error)}</p>
              <button
                type="button"
                onClick={() => state.refetch()}
                class="mt-4 cursor-pointer rounded-xl bg-[#111111] px-4 py-2 text-xs font-semibold text-white hover:bg-[#56ab29]"
              >
                {t(COPY.productsPage.retry)}
              </button>
            </div>
          }
        >
          <Show
            when={!state.isLoading() || state.products().length > 0}
            fallback={
              <div class="rounded-3xl border border-black/8 bg-white p-10 text-center text-sm text-[#7d7d7d]">
                {t(COPY.productsPage.loading)}
              </div>
            }
          >
            <Show
              when={state.product()}
              fallback={<ProductNotFoundCard brandTab={state.brandTab()} />}
            >
              {(current) => {
                const backBrandHref = () => getProductBrandHref(current(), locale());
                return (
                  <>
                    <ProductDetailArticle
                      product={current()}
                      brandHref={backBrandHref()}
                      displayTitle={state.displayTitle()}
                      displayBrand={state.displayBrand()}
                      displayCategory={state.displayCategory()}
                      displayQuantity={state.displayQuantity()}
                      cleanDescription={state.cleanDescription()}
                      imgSrc={state.imgSrc()}
                      showPrice={state.showPrice()}
                      effectivePrice={state.effectivePrice()}
                      hasPromo={state.hasPromo()}
                      isAuthenticated={state.authenticated()}
                      isInCart={state.isInCart()}
                      loginRedirectHref={state.loginRedirectHref()}
                      onImageError={state.handleImageError}
                      onAddToCart={state.handleAddToCart}
                    />

                    <RelatedProductsSection
                      relatedProducts={state.relatedProducts()}
                      brandHref={backBrandHref()}
                    />
                  </>
                );
              }}
            </Show>
          </Show>
        </Show>
      </section>
    </>
  );
}

function RoutedProductDetailPageContent(
  props: Omit<DesktopProductDetailPageProps, "categorySlug" | "productSlug">,
) {
  const params = useParams<{ categorySlug: string; productSlug: string }>();
  return (
    <DesktopProductDetailPageContent
      categorySlug={params.categorySlug ?? ""}
      productSlug={params.productSlug ?? ""}
      products={props.products}
    />
  );
}

/** SEO-ready individual product detail page displaying database photo, description, pricing visibility policy, bag action, and Schema.org Product JSON-LD. */
export function DesktopProductDetailPage(props: DesktopProductDetailPageProps) {
  const { t } = useLocale();
  return (
    <div class="bg-[#eeeeee] text-[#111111]">
      <Suspense
        fallback={
          <div class="mx-auto max-w-7xl px-2 py-16 text-center text-sm text-[#7d7d7d] sm:px-6 xl:px-8">
            {t(COPY.productsPage.loading)}
          </div>
        }
      >
        <Show
          when={props.categorySlug !== undefined && props.productSlug !== undefined}
          fallback={<RoutedProductDetailPageContent products={props.products} />}
        >
          <DesktopProductDetailPageContent
            categorySlug={props.categorySlug}
            productSlug={props.productSlug}
            products={props.products}
          />
        </Show>
      </Suspense>
    </div>
  );
}
