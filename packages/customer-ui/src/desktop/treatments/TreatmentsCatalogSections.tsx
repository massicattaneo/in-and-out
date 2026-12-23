import type { PublicTreatment } from "@in-and-out/domain";
import { createSignal, For, Show } from "solid-js";
import { COPY, useLocale } from "../i18n";
import { TreatmentCard } from "../TreatmentCard";
import { getCategoryHref, type TreatmentTypeTab } from "../treatmentHelpers";
import { PromoTreatmentSpotlightCard } from "./PromoTreatmentSpotlightCard";

function CategoryShowcaseCard(props: { category: TreatmentTypeTab }) {
  const { locale, t } = useLocale();
  const [failedImage, setFailedImage] = createSignal<string | null>(null);
  const imgSrc = () =>
    failedImage() === props.category.image ? props.category.fallbackImage : props.category.image;

  return (
    <a
      href={getCategoryHref(props.category, locale())}
      class="group relative flex aspect-[16/10] min-h-56 flex-col justify-end overflow-hidden rounded-3xl bg-[#111111] text-white shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-xl"
    >
      <img
        src={imgSrc()}
        alt={props.category.displayType}
        loading="lazy"
        decoding="async"
        onError={() => setFailedImage(props.category.image)}
        class="card-photo-zoom absolute inset-0 h-full w-full object-cover"
      />
      <div class="absolute inset-0 bg-gradient-to-t from-black/92 via-black/45 to-black/15 transition-opacity duration-300 group-hover:via-black/35" />

      <Show when={props.category.promoCount > 0}>
        <div class="absolute top-4 right-4 z-10">
          <span class="rounded-full bg-[#d3ff00] px-3 py-1 text-[11px] font-bold tracking-wide text-[#111111] uppercase shadow-xs">
            {props.category.promoCount} {t(COPY.categories.inPromo)}
          </span>
        </div>
      </Show>

      <div class="relative z-10 p-6">
        <h3 class="font-display text-2xl font-bold tracking-tight text-white uppercase transition-colors group-hover:text-[#d3ff00]">
          {props.category.displayType}
        </h3>
        <div class="mt-2 flex items-center justify-between gap-3 border-t border-white/15 pt-3 text-xs">
          <p class="font-medium text-stone-200 tabular-nums">
            {props.category.count} {t(COPY.categories.treatmentsCount)}
          </p>
          <span class="inline-flex items-center gap-1.5 font-semibold text-[#d3ff00] transition-transform duration-200 group-hover:translate-x-1">
            <span>{t(COPY.categories.viewCategory)}</span>
            <span aria-hidden="true">→</span>
          </span>
        </div>
      </div>
    </a>
  );
}

export function PromoTreatmentsSection(props: {
  promoTreatments: readonly PublicTreatment[];
  allTreatments: readonly PublicTreatment[];
  onBookTreatment?: (treatmentId: string) => void;
}) {
  const { t } = useLocale();

  return (
    <Show when={props.promoTreatments.length > 0}>
      <section aria-labelledby="promo-treatments-heading" class="mb-14">
        <div class="flex flex-col justify-between gap-3 md:flex-row md:items-end">
          <div>
            <p class="text-xs font-semibold tracking-[0.2em] text-[#36671b] uppercase">
              {t(COPY.categories.promoTreatmentsEyebrow)}
            </p>
            <h2
              id="promo-treatments-heading"
              class="font-display mt-2 text-2xl font-bold tracking-tight text-[#111111] uppercase md:text-3xl"
            >
              {t(COPY.categories.promoTreatmentsTitle)}
            </h2>
          </div>
          <p class="max-w-md text-sm text-[#7d7d7d]">
            {t(COPY.categories.promoTreatmentsSubtitle)}
          </p>
        </div>

        <div
          class={`mt-6 grid grid-cols-1 gap-5 ${
            props.promoTreatments.length > 1 ? "lg:grid-cols-2" : ""
          }`}
        >
          <For each={props.promoTreatments}>
            {(treatment) => (
              <PromoTreatmentSpotlightCard
                treatment={treatment}
                allTreatments={props.allTreatments}
                featured={props.promoTreatments.length === 1}
                onBookTreatment={props.onBookTreatment}
              />
            )}
          </For>
        </div>
      </section>
    </Show>
  );
}

export function MostRequestedTreatmentsSection(props: {
  treatments: readonly PublicTreatment[];
  onBookTreatment?: (treatmentId: string) => void;
}) {
  const { t } = useLocale();

  return (
    <Show when={props.treatments.length > 0}>
      <section aria-labelledby="most-requested-heading">
        <div class="flex flex-col justify-between gap-3 md:flex-row md:items-end">
          <div>
            <p class="text-xs font-semibold tracking-[0.2em] text-[#36671b] uppercase">
              {t(COPY.categories.mostRequestedEyebrow)}
            </p>
            <h2
              id="most-requested-heading"
              class="font-display mt-2 text-2xl font-bold tracking-tight text-[#111111] uppercase md:text-3xl"
            >
              {t(COPY.categories.mostRequestedTitle)}
            </h2>
          </div>
          <p class="max-w-md text-sm text-[#7d7d7d]">{t(COPY.categories.mostRequestedSubtitle)}</p>
        </div>

        <div class="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-6">
          <For each={props.treatments}>
            {(treatment, index) => (
              <TreatmentCard
                treatment={treatment}
                rank={index() + 1}
                onBookTreatment={props.onBookTreatment}
                class={index() < 2 ? "lg:col-span-3" : "lg:col-span-2"}
              />
            )}
          </For>
        </div>
      </section>
    </Show>
  );
}

export function TreatmentCategoriesSection(props: { categories: readonly TreatmentTypeTab[] }) {
  const { t } = useLocale();

  return (
    <Show when={props.categories.length > 0}>
      <div id="categories" class="mt-16">
        <div class="flex flex-col justify-between gap-3 md:flex-row md:items-end">
          <div>
            <p class="text-xs font-semibold tracking-[0.2em] text-[#36671b] uppercase">
              {t(COPY.categories.categoriesSectionEyebrow)}
            </p>
            <h2 class="font-display mt-2 text-2xl font-bold tracking-tight text-[#111111] uppercase md:text-3xl">
              {t(COPY.categories.categoriesSectionTitle)}
            </h2>
          </div>
          <p class="max-w-md text-sm text-[#7d7d7d]">
            {t(COPY.categories.categoriesSectionSubtitle)}
          </p>
        </div>

        <div class="mt-6 grid grid-cols-1 gap-3 sm:gap-6 md:grid-cols-2 lg:grid-cols-3">
          <For each={props.categories}>
            {(category) => <CategoryShowcaseCard category={category} />}
          </For>
        </div>
      </div>
    </Show>
  );
}
