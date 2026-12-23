import type { PublicProduct } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import { COPY, useLocale } from "../i18n";
import { ProductCard } from "../ProductCard";

export interface RelatedProductsSectionProps {
  relatedProducts: PublicProduct[];
  brandHref: string;
}

export function RelatedProductsSection(props: RelatedProductsSectionProps) {
  const { t } = useLocale();

  return (
    <Show when={props.relatedProducts.length > 0}>
      <div class="mt-14">
        <div class="flex flex-col justify-between gap-2 md:flex-row md:items-end">
          <div>
            <p class="text-xs font-semibold tracking-[0.2em] text-[#36671b] uppercase">
              {t(COPY.productsPage.relatedEyebrow)}
            </p>
            <h2 class="font-display mt-2 text-2xl font-bold tracking-tight text-[#111111] uppercase md:text-3xl">
              {t(COPY.productsPage.relatedTitle)}
            </h2>
          </div>
          <a
            href={props.brandHref}
            class="text-sm font-semibold text-[#111111] underline decoration-[#56ab29] decoration-2 underline-offset-4 hover:text-[#36671b]"
          >
            {t(COPY.productsPage.viewBrand)} →
          </a>
        </div>

        <div class="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          <For each={props.relatedProducts}>{(rel) => <ProductCard product={rel} />}</For>
        </div>
      </div>
    </Show>
  );
}
