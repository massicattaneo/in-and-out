import type { PublicTreatment } from "@in-and-out/domain";
import { RouterContext } from "@solidjs/router";
import { Show, useContext } from "solid-js";
import { useCart } from "./cartStore";
import { useCenters } from "./centersStore";
import { COPY, useLocale } from "./i18n";
import {
  formatEuroPrice,
  formatTreatmentDescription,
  getBookingHref,
  getCategoryHref,
  getLocalizedTreatmentDescription,
  getLocalizedTreatmentTitle,
  getLocalizedTreatmentType,
  getTreatmentHref,
  navigateInternalUrl,
  resolveTreatmentImage,
} from "./treatmentHelpers";
import { useTreatments } from "./treatmentsStore";

export interface TreatmentCardProps {
  treatment: PublicTreatment;
  rank?: number;
  onBookTreatment?: (treatmentId: string) => void;
  class?: string;
}

/** Displays a single public treatment card with link to its detail page, category link, duration, pricing, booking CTA, and add-to-bag action. */
export function TreatmentCard(props: TreatmentCardProps) {
  const { locale, t } = useLocale();
  const { addItem, items } = useCart();
  const { treatments } = useTreatments();
  const { selectedCenterId } = useCenters();
  const router = useContext(RouterContext);

  const displayTitle = () => getLocalizedTreatmentTitle(props.treatment, locale());
  const displayType = () => getLocalizedTreatmentType(props.treatment, locale());
  const cleanDescription = () =>
    formatTreatmentDescription(getLocalizedTreatmentDescription(props.treatment, locale()));
  const categoryHref = () => getCategoryHref(props.treatment, locale());
  const treatmentHref = () => getTreatmentHref(props.treatment, treatments(), locale());
  const effectivePrice = () => props.treatment.promoPrice ?? props.treatment.price;
  const inCart = () => items().some((item) => item.id === props.treatment.id);

  const handleAddToCart = () => {
    const tr = props.treatment;
    const enTitle = getLocalizedTreatmentTitle(tr, "en");
    const enType = getLocalizedTreatmentType(tr, "en");
    addItem({
      id: tr.id,
      kind: "treatment",
      title: { es: tr.title, en: enTitle },
      subtitle: {
        es: `${tr.type} · ${tr.averageDuration} ${COPY.categories.durationMin.es}`,
        en: `${enType} · ${tr.averageDuration} ${COPY.categories.durationMin.en}`,
      },
      price: effectivePrice(),
      image: resolveTreatmentImage(tr),
    });
  };

  return (
    <article
      class={`flex flex-col justify-between rounded-2xl border border-black/8 bg-white p-5 shadow-2xs transition-shadow hover:shadow-sm ${props.class ?? ""}`}
    >
      <div>
        <div class="flex items-center justify-between gap-2 text-[11px] font-semibold">
          <div class="flex flex-wrap items-center gap-1.5">
            <Show when={props.rank !== undefined}>
              <span class="rounded-full bg-[#111111] px-2.5 py-0.5 text-[#d3ff00] tabular-nums">
                {t(COPY.categories.mostRequestedBadge)} #{props.rank}
              </span>
            </Show>
            <a
              href={categoryHref()}
              class="rounded-full bg-[#eeeeee] px-2.5 py-0.5 text-[#36671b] transition-colors hover:bg-[#d3edc4]"
            >
              {displayType()}
            </a>
          </div>
          <span class="shrink-0 text-[#7d7d7d] tabular-nums">
            {props.treatment.averageDuration} {t(COPY.categories.durationMin)}
          </span>
        </div>

        <a href={treatmentHref()} class="group/card mt-3 block">
          <h3 class="text-base font-bold text-[#111111] transition-colors group-hover/card:text-[#36671b]">
            {displayTitle()}
          </h3>
          <Show when={cleanDescription().length > 0}>
            <p class="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#7d7d7d]">
              {cleanDescription()}
            </p>
          </Show>
        </a>
      </div>

      <div class="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-stone-100 pt-3.5">
        <div class="flex items-baseline gap-2">
          <span class="font-display text-lg font-bold text-[#111111] tabular-nums">
            {formatEuroPrice(effectivePrice())}
          </span>
          <Show
            when={
              props.treatment.promoPrice !== undefined &&
              props.treatment.promoPrice < props.treatment.price
            }
          >
            <span class="text-xs text-[#7d7d7d] tabular-nums line-through">
              {formatEuroPrice(props.treatment.price)}
            </span>
          </Show>
        </div>

        <div class="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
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
            }}
            class="cursor-pointer rounded-xl border border-black/15 bg-white px-3 py-2 text-xs font-semibold text-[#111111] transition-colors hover:bg-[#eeeeee]"
          >
            {t(COPY.categories.bookTreatment)}
          </button>
          <button
            type="button"
            onClick={handleAddToCart}
            data-treatment-photo={resolveTreatmentImage(props.treatment)}
            class={`cursor-pointer rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
              inCart()
                ? "bg-[#d3edc4] text-[#36671b]"
                : "bg-[#111111] text-white hover:bg-[#56ab29]"
            }`}
          >
            {inCart() ? t(COPY.shop.added) : t(COPY.shop.addToCart)}
          </button>
        </div>
      </div>
    </article>
  );
}
