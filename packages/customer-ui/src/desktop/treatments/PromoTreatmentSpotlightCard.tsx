import type { PublicTreatment } from "@in-and-out/domain";
import { RouterContext } from "@solidjs/router";
import { createSignal, Show, useContext } from "solid-js";
import { useCustomerPlatform } from "../../CustomerHomePage";
import { treatmentToCartItem } from "../cartHelpers";
import { useCart } from "../cartStore";
import { useCenters } from "../centersStore";
import { getLocalizedItemPromotionTitle } from "../highlightHelpers";
import { COPY, useLocale, type Locale } from "../i18n";
import {
  formatEuroPrice,
  formatTreatmentDescription,
  getBookingHref,
  getCategoryHref,
  getLocalizedTreatmentDescription,
  getLocalizedTreatmentTitle,
  getLocalizedTreatmentType,
  getTreatmentFallbackImage,
  getTreatmentHref,
  navigateInternalUrl,
  resolveTreatmentImage,
} from "../treatmentHelpers";

export interface PromoTreatmentSpotlightCardProps {
  treatment: PublicTreatment;
  allTreatments: readonly PublicTreatment[];
  featured: boolean;
  onBookTreatment?: (treatmentId: string) => void;
}

function getPromoDiscountPercent(price: number, promoPrice: number): number {
  if (price <= 0 || promoPrice >= price) return 0;
  return Math.round(((price - promoPrice) / price) * 100);
}

function formatPromoBadgeLabel(
  treatment: PublicTreatment,
  locale: Locale,
  fallbackLabel: string,
  promoPrice: number,
): string {
  const label = getLocalizedItemPromotionTitle(treatment, locale) ?? fallbackLabel;
  const pct = getPromoDiscountPercent(treatment.price, promoPrice);
  if (pct <= 0) return label;
  return locale === "en" ? `${label} · ${pct}% OFF` : `${label} · -${pct}%`;
}

export function PromoTreatmentSpotlightCard(props: PromoTreatmentSpotlightCardProps) {
  const { locale, t } = useLocale();
  const { addItem, items } = useCart();
  const { selectedCenterId } = useCenters();
  const platform = useCustomerPlatform();
  const router = useContext(RouterContext);

  const displayTitle = () => getLocalizedTreatmentTitle(props.treatment, locale());
  const displayType = () => getLocalizedTreatmentType(props.treatment, locale());
  const cleanDescription = () =>
    formatTreatmentDescription(getLocalizedTreatmentDescription(props.treatment, locale()));
  const categoryHref = () => getCategoryHref(props.treatment, locale());
  const treatmentHref = () => getTreatmentHref(props.treatment, props.allTreatments, locale());
  const resolvedPhoto = () => resolveTreatmentImage(props.treatment, platform().apiBaseUrl);
  const fallbackPhoto = () => getTreatmentFallbackImage(props.treatment.type);
  const [failedPhoto, setFailedPhoto] = createSignal<string | null>(null);
  const imgSrc = () => (failedPhoto() === resolvedPhoto() ? fallbackPhoto() : resolvedPhoto());
  const promoPrice = () => props.treatment.promoPrice ?? props.treatment.price;
  const promoBadgeLabel = () =>
    formatPromoBadgeLabel(props.treatment, locale(), t(COPY.categories.inPromo), promoPrice());
  const inCart = () => items().some((item) => item.id === props.treatment.id);

  const handleBookClick = () => {
    if (props.onBookTreatment) {
      props.onBookTreatment(props.treatment.id);
      return;
    }
    navigateInternalUrl(
      router,
      getBookingHref(locale(), {
        treatmentIds: [props.treatment.id],
        centerId: selectedCenterId(),
      }),
    );
  };

  return (
    <article
      class={`group relative overflow-hidden rounded-3xl bg-[#111111] text-white shadow-sm ${
        props.featured ? "grid grid-cols-1 lg:grid-cols-12" : "flex flex-col justify-between"
      }`}
    >
      <div
        class="pointer-events-none absolute -top-20 -right-20 h-64 w-64 rounded-full bg-[#56ab29]/20 blur-3xl"
        aria-hidden="true"
      />

      <a
        href={treatmentHref()}
        class={`relative block overflow-hidden bg-black ${
          props.featured
            ? "aspect-[16/10] lg:col-span-5 lg:aspect-auto lg:min-h-68"
            : "aspect-[16/9]"
        }`}
      >
        <img
          src={imgSrc()}
          alt={displayTitle()}
          loading="lazy"
          decoding="async"
          onError={() => setFailedPhoto(resolvedPhoto())}
          class="card-photo-zoom h-full w-full object-cover"
        />
        <div class="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent lg:bg-gradient-to-r lg:from-transparent lg:via-black/20 lg:to-black/70" />
      </a>

      <div
        class={`relative z-10 flex flex-col justify-between p-6 md:p-7 ${
          props.featured ? "lg:col-span-7" : "flex-1"
        }`}
      >
        <div>
          <div class="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold">
            <div class="flex flex-wrap items-center gap-2">
              <span class="rounded-full bg-[#d3ff00] px-3 py-1 font-bold tracking-wide text-[#111111] uppercase">
                {promoBadgeLabel()}
              </span>
              <a
                href={categoryHref()}
                class="rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-stone-200 transition-colors hover:bg-white/20"
              >
                {displayType()}
              </a>
            </div>
            <span class="text-stone-300 tabular-nums">
              {props.treatment.averageDuration} {t(COPY.categories.durationMin)}
            </span>
          </div>

          <a href={treatmentHref()} class="mt-4 block">
            <h3 class="font-display text-2xl font-bold tracking-tight text-white uppercase transition-colors group-hover:text-[#d3ff00] md:text-3xl">
              {displayTitle()}
            </h3>
            <Show when={cleanDescription().length > 0}>
              <p class="mt-2 line-clamp-3 text-sm leading-relaxed text-stone-300">
                {cleanDescription()}
              </p>
            </Show>
          </a>
        </div>

        <div class="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-white/15 pt-4">
          <div class="flex items-baseline gap-2.5">
            <span class="font-display text-2xl font-bold text-[#d3ff00] tabular-nums md:text-3xl">
              {formatEuroPrice(promoPrice())}
            </span>
            <Show when={promoPrice() < props.treatment.price}>
              <span class="text-sm text-stone-400 tabular-nums line-through">
                {formatEuroPrice(props.treatment.price)}
              </span>
            </Show>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleBookClick}
              class="cursor-pointer rounded-xl border border-white/25 bg-white/10 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/20"
            >
              {t(COPY.categories.bookTreatment)}
            </button>
            <button
              type="button"
              onClick={() => addItem(treatmentToCartItem(props.treatment))}
              class={`cursor-pointer rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
                inCart()
                  ? "bg-[#d3ff00] text-[#111111]"
                  : "bg-[#56ab29] text-white hover:bg-[#36671b]"
              }`}
            >
              {inCart() ? t(COPY.shop.added) : t(COPY.shop.addToCart)}
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
