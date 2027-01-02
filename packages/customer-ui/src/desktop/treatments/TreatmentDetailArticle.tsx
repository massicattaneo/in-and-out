import type { PublicTreatment } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import { getCenterDisplayName } from "../centerHelpers";
import { useCenters } from "../centersStore";
import { getLocalizedItemPromotionTitle } from "../highlightHelpers";
import { COPY, useLocale } from "../i18n";
import { formatEuroPrice, getCenterDetailHref, resolveTreatmentImage } from "../treatmentHelpers";

export interface TreatmentDetailArticleProps {
  treatment: PublicTreatment;
  displayTitle: string;
  displayType: string;
  cleanDescription: string;
  effectivePrice: number;
  backCategoryHref: string;
  isInCart: boolean;
  onBookTreatment: () => void;
  onAddToCart: () => void;
}

const DEFAULT_STUDIO_LINKS: ReadonlyArray<{ id: string; label: string }> = [
  { id: "salitre", label: "Salitre" },
  { id: "buenaventura", label: "Buenaventura" },
  { id: "portanueva", label: "Puertanueva" },
];

function TreatmentDetailFactsList(props: { treatment: PublicTreatment }) {
  const { locale, t } = useLocale();
  const centersStore = useCenters();

  const studioLinks = () => {
    const live = centersStore.centers();
    if (live.length > 0) {
      return live.map((center) => ({ id: center.id, label: getCenterDisplayName(center) }));
    }
    return DEFAULT_STUDIO_LINKS;
  };

  return (
    <dl class="mt-8 grid grid-cols-1 gap-4 rounded-2xl border border-black/8 bg-[#f7f7f6] p-5 sm:grid-cols-3">
      <div>
        <dt class="text-[11px] font-semibold tracking-wider text-[#7d7d7d] uppercase">
          {t(COPY.categories.durationLabel)}
        </dt>
        <dd class="mt-1 text-sm font-bold text-[#111111] tabular-nums">
          {props.treatment.averageDuration} {t(COPY.categories.minutesFull)}
        </dd>
      </div>
      <div>
        <dt class="text-[11px] font-semibold tracking-wider text-[#7d7d7d] uppercase">
          {t(COPY.categories.availabilityLabel)}
        </dt>
        <dd class="mt-1 text-sm font-bold text-[#111111]">
          {props.treatment.canBookOnline
            ? t(COPY.categories.bookOnlineAvailable)
            : t(COPY.categories.bookInStudioOnly)}
        </dd>
      </div>
      <div>
        <dt class="text-[11px] font-semibold tracking-wider text-[#7d7d7d] uppercase">
          {t(COPY.categories.studiosLabel)}
        </dt>
        <dd class="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm font-bold text-[#111111]">
          <For each={studioLinks()}>
            {(studio, index) => (
              <>
                <Show when={index() > 0}>
                  <span aria-hidden="true" class="text-[#7d7d7d]">
                    ·
                  </span>
                </Show>
                <a
                  href={getCenterDetailHref(studio.id, locale())}
                  class="underline decoration-black/20 underline-offset-2 transition-colors hover:text-[#36671b] hover:decoration-[#56ab29]"
                >
                  {studio.label}
                </a>
              </>
            )}
          </For>
        </dd>
      </div>
    </dl>
  );
}

export function TreatmentDetailArticle(props: TreatmentDetailArticleProps) {
  const { locale, t } = useLocale();

  const hasPromo = () =>
    props.treatment.promoPrice !== undefined && props.treatment.promoPrice < props.treatment.price;

  return (
    <article class="grid grid-cols-1 gap-3 overflow-hidden rounded-3xl border border-black/8 bg-white p-6 shadow-xs sm:gap-8 md:p-10 lg:grid-cols-12">
      <div class="relative overflow-hidden rounded-2xl bg-[#111111] lg:col-span-5">
        <img
          src={resolveTreatmentImage(props.treatment)}
          alt={props.displayTitle}
          class="aspect-[4/3] h-full w-full object-cover lg:aspect-[4/5]"
        />
        <div class="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent" />
        <div class="absolute top-4 left-4 flex flex-wrap gap-2">
          <a
            href={props.backCategoryHref}
            class="rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-[#36671b] backdrop-blur-xs transition-colors hover:bg-white"
          >
            {props.displayType}
          </a>
          <Show when={hasPromo()}>
            <span class="rounded-full bg-[#d3ff00] px-3 py-1 text-xs font-bold text-[#111111] uppercase">
              {getLocalizedItemPromotionTitle(props.treatment, locale()) ??
                t(COPY.categories.inPromo)}
            </span>
          </Show>
        </div>
      </div>

      <div class="flex flex-col justify-between lg:col-span-7">
        <div>
          <a
            href={props.backCategoryHref}
            class="inline-flex items-center gap-1.5 text-xs font-semibold text-[#36671b] transition-colors hover:text-[#111111]"
          >
            <span aria-hidden="true">←</span>
            <span>{props.displayType}</span>
          </a>

          <h1 class="font-display mt-3 text-3xl font-bold tracking-tight text-[#111111] uppercase md:text-5xl">
            {props.displayTitle}
          </h1>

          <p class="mt-2 text-xs font-semibold tracking-wide text-[#36671b] uppercase">
            {locale() === "en"
              ? `${props.displayType} in Málaga · Salitre, Buenaventura & Puertanueva`
              : `${props.displayType} en Málaga · Salitre, Buenaventura y Puertanueva`}
          </p>

          <p class="mt-5 text-sm leading-relaxed text-[#555555] md:text-base">
            {props.cleanDescription || t(COPY.categories.defaultTreatmentDesc)}
          </p>

          <TreatmentDetailFactsList treatment={props.treatment} />
        </div>

        <div class="mt-8 flex flex-col justify-between gap-4 border-t border-stone-200 pt-6 sm:flex-row sm:items-center">
          <div class="flex items-baseline gap-3">
            <span class="font-display text-3xl font-bold text-[#111111] tabular-nums md:text-4xl">
              {formatEuroPrice(props.effectivePrice)}
            </span>
            <Show when={hasPromo()}>
              <span class="text-base text-[#7d7d7d] tabular-nums line-through">
                {formatEuroPrice(props.treatment.price)}
              </span>
            </Show>
          </div>

          <div class="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => props.onBookTreatment()}
              class="cursor-pointer rounded-xl border border-black/15 bg-white px-5 py-3 text-sm font-semibold text-[#111111] transition-colors hover:bg-[#eeeeee]"
            >
              {t(COPY.categories.bookTreatment)}
            </button>
            <button
              type="button"
              onClick={() => props.onAddToCart()}
              class={`cursor-pointer rounded-xl px-6 py-3 text-sm font-semibold transition-colors ${
                props.isInCart
                  ? "bg-[#d3edc4] text-[#36671b]"
                  : "bg-[#56ab29] text-white hover:bg-[#36671b]"
              }`}
            >
              {props.isInCart ? t(COPY.shop.added) : t(COPY.shop.addToCart)}
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
