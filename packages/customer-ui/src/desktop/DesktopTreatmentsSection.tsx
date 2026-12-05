import type { PublicTreatment } from "@in-and-out/domain";
import { createMemo, createSignal, For, Show, Suspense } from "solid-js";
import { COPY, useLocale } from "./i18n";
import {
  buildTreatmentSpecialties,
  formatEuroPrice,
  getTreatmentTypeTabs,
  resolveTreatmentImage,
  resolveTreatmentSpecialty,
  type TreatmentSpecialtyId,
} from "./treatmentHelpers";
import { useTreatments } from "./treatmentsStore";

export interface DesktopTreatmentsSectionProps {
  treatments?: PublicTreatment[];
  onBookTreatment?: (treatmentId: string) => void;
}

type TreatmentFilter =
  | { kind: "all" }
  | { kind: "specialty"; id: TreatmentSpecialtyId }
  | { kind: "type"; type: string };

const INITIAL_ALL_LIMIT = 9;

function DesktopTreatmentsSectionContent(props: DesktopTreatmentsSectionProps) {
  const { t } = useLocale();
  const treatmentsStore = useTreatments();
  const [filter, setFilter] = createSignal<TreatmentFilter>({ kind: "all" });
  const [showAll, setShowAll] = createSignal(false);

  const treatments = () => props.treatments ?? treatmentsStore.treatments();
  const isLoading = () => (props.treatments ? false : treatmentsStore.loading());
  const hasError = () => (props.treatments ? false : Boolean(treatmentsStore.error()));

  const specialties = createMemo(() => buildTreatmentSpecialties(treatments()));
  const typeTabs = createMemo(() => getTreatmentTypeTabs(treatments()));

  const filteredTreatments = createMemo(() => {
    const current = filter();
    const list = treatments();
    if (current.kind === "all") return list;
    if (current.kind === "specialty") {
      return list.filter((tr) => resolveTreatmentSpecialty(tr.type) === current.id);
    }
    return list.filter((tr) => tr.type === current.type);
  });

  const visibleTreatments = createMemo(() => {
    const list = filteredTreatments();
    const current = filter();
    if (current.kind !== "all" || showAll()) return list;
    return list.slice(0, INITIAL_ALL_LIMIT);
  });

  const selectSpecialty = (id: TreatmentSpecialtyId) => {
    const current = filter();
    if (current.kind === "specialty" && current.id === id) {
      setFilter({ kind: "all" });
    } else {
      setFilter({ kind: "specialty", id });
    }
    setShowAll(false);
  };

  return (
    <>
      <div class="flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <p class="text-xs font-semibold tracking-[0.2em] text-[#36671b] uppercase">
            {t(COPY.categories.eyebrow)}
          </p>
          <h2 class="font-display mt-2 text-3xl font-bold tracking-tight uppercase md:text-4xl">
            {t(COPY.categories.title)}
          </h2>
        </div>
        <p class="max-w-md text-sm text-[#7d7d7d]">
          <Show when={treatments().length > 0} fallback={t(COPY.categories.subtitle)}>
            <span class="font-semibold text-[#111111]">
              {treatments().length} {t(COPY.categories.treatmentsCount)}
            </span>{" "}
            · {t(COPY.categories.subtitle)}
          </Show>
        </p>
      </div>

      {/* 4 Editorial Specialty Cards backed by live DB counts */}
      <div class="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
        <For each={specialties()}>
          {(cat) => {
            const isSelected = () => {
              const current = filter();
              return current.kind === "specialty" && current.id === cat.id;
            };
            return (
              <button
                type="button"
                onClick={() => selectSpecialty(cat.id)}
                aria-pressed={isSelected()}
                class={`group relative flex aspect-[4/5] cursor-pointer flex-col justify-end overflow-hidden rounded-3xl bg-[#111111] text-left text-white shadow-sm transition-all ${
                  isSelected() ? "ring-4 ring-[#56ab29] ring-offset-2" : ""
                }`}
              >
                <img
                  src={cat.image}
                  alt={t(cat.title)}
                  class="card-photo-zoom absolute inset-0 h-full w-full object-cover"
                />
                <div class="absolute inset-0 bg-gradient-to-t from-black/88 via-black/25 to-transparent" />

                <div class="relative z-10 p-6">
                  <div class="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                    <span class="rounded-full bg-white/15 px-2.5 py-0.5 backdrop-blur-xs">
                      {cat.count} {t(COPY.categories.treatmentsCount)}
                    </span>
                    <Show when={cat.promoCount > 0}>
                      <span class="rounded-full bg-[#56ab29] px-2.5 py-0.5 text-white">
                        {cat.promoCount} {t(COPY.categories.inPromo)}
                      </span>
                    </Show>
                  </div>
                  <h3 class="font-display mt-3 text-2xl font-bold uppercase">{t(cat.title)}</h3>
                  <p class="mt-1.5 text-xs leading-relaxed text-stone-300">{t(cat.description)}</p>
                  <span class="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#d3ff00] transition-transform duration-200 group-hover:translate-x-1">
                    <span>{t(COPY.categories.exploreCategory)}</span>
                    <span>→</span>
                  </span>
                </div>
              </button>
            );
          }}
        </For>
      </div>

      {/* Live Treatment Menu from MongoDB */}
      <div class="mt-12 rounded-3xl border border-black/8 bg-[#f7f7f6] p-6 md:p-8">
        <Show
          when={!hasError()}
          fallback={
            <div class="py-8 text-center">
              <p class="text-sm text-[#7d7d7d]">{t(COPY.categories.error)}</p>
              <button
                type="button"
                onClick={() => treatmentsStore.refetch()}
                class="mt-4 cursor-pointer rounded-xl bg-[#111111] px-4 py-2 text-xs font-semibold text-white hover:bg-[#56ab29]"
              >
                {t(COPY.categories.retry)}
              </button>
            </div>
          }
        >
          <Show
            when={!isLoading() || treatments().length > 0}
            fallback={
              <div class="py-8 text-center text-sm text-[#7d7d7d]">
                {t(COPY.categories.loading)}
              </div>
            }
          >
            <Show
              when={treatments().length > 0}
              fallback={
                <div class="py-8 text-center text-sm text-[#7d7d7d]">
                  {t(COPY.categories.empty)}
                </div>
              }
            >
              <div class="flex flex-col gap-4 border-b border-black/8 pb-5 md:flex-row md:items-center md:justify-between">
                <h3 class="font-display text-xl font-bold tracking-tight text-[#111111] uppercase">
                  {t(COPY.categories.menuTitle)}
                </h3>

                <div class="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setFilter({ kind: "all" });
                      setShowAll(false);
                    }}
                    class={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                      filter().kind === "all"
                        ? "bg-[#111111] text-white"
                        : "bg-white text-[#555555] ring-1 ring-black/10 hover:text-[#111111]"
                    }`}
                  >
                    {t(COPY.categories.allFilter)} ({treatments().length})
                  </button>

                  <For each={typeTabs()}>
                    {(tab) => {
                      const isActive = () => {
                        const current = filter();
                        return current.kind === "type" && current.type === tab.type;
                      };
                      return (
                        <button
                          type="button"
                          onClick={() => {
                            setFilter({ kind: "type", type: tab.type });
                            setShowAll(true);
                          }}
                          class={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                            isActive()
                              ? "bg-[#111111] text-white"
                              : "bg-white text-[#555555] ring-1 ring-black/10 hover:text-[#111111]"
                          }`}
                        >
                          {tab.type} ({tab.count})
                        </button>
                      );
                    }}
                  </For>
                </div>
              </div>

              <div class="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                <For each={visibleTreatments()}>
                  {(treatment) => (
                    <article class="flex flex-col justify-between rounded-2xl border border-black/8 bg-white p-5 shadow-2xs transition-shadow hover:shadow-sm">
                      <div>
                        <div class="flex items-center justify-between gap-2 text-[11px] font-semibold">
                          <span class="rounded-full bg-[#eeeeee] px-2.5 py-0.5 text-[#36671b]">
                            {treatment.type}
                          </span>
                          <span class="text-[#7d7d7d] tabular-nums">
                            {treatment.averageDuration} {t(COPY.categories.durationMin)}
                          </span>
                        </div>
                        <h4 class="mt-3 text-base font-bold text-[#111111]">{treatment.title}</h4>
                        <Show when={treatment.description.trim().length > 0}>
                          <p class="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#7d7d7d]">
                            {treatment.description}
                          </p>
                        </Show>
                      </div>

                      <div class="mt-4 flex items-center justify-between gap-3 border-t border-stone-100 pt-3.5">
                        <div class="flex items-baseline gap-2">
                          <span class="font-display text-lg font-bold text-[#111111] tabular-nums">
                            {formatEuroPrice(treatment.promoPrice ?? treatment.price)}
                          </span>
                          <Show
                            when={
                              treatment.promoPrice !== undefined &&
                              treatment.promoPrice < treatment.price
                            }
                          >
                            <span class="text-xs text-[#7d7d7d] tabular-nums line-through">
                              {formatEuroPrice(treatment.price)}
                            </span>
                          </Show>
                        </div>

                        <button
                          type="button"
                          onClick={() => props.onBookTreatment?.(treatment.id)}
                          data-treatment-photo={resolveTreatmentImage(treatment)}
                          class="cursor-pointer rounded-xl bg-[#111111] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#56ab29]"
                        >
                          {t(COPY.categories.bookTreatment)}
                        </button>
                      </div>
                    </article>
                  )}
                </For>
              </div>

              <Show
                when={filter().kind === "all" && filteredTreatments().length > INITIAL_ALL_LIMIT}
              >
                <div class="mt-6 flex justify-center">
                  <button
                    type="button"
                    onClick={() => setShowAll((prev) => !prev)}
                    class="cursor-pointer rounded-xl border border-black/15 bg-white px-5 py-2.5 text-xs font-semibold text-[#111111] transition-colors hover:bg-[#111111] hover:text-white"
                  >
                    {showAll()
                      ? t(COPY.categories.showLess)
                      : `${t(COPY.categories.showMore)} (${filteredTreatments().length})`}
                  </button>
                </div>
              </Show>
            </Show>
          </Show>
        </Show>
      </div>
    </>
  );
}

/** Displays live treatment specialties and filterable catalog items from MongoDB. */
export function DesktopTreatmentsSection(props: DesktopTreatmentsSectionProps) {
  const { t } = useLocale();
  return (
    <section id="treatments" class="bg-white py-20">
      <div class="mx-auto max-w-7xl px-6 xl:px-8">
        <Suspense
          fallback={
            <div class="py-8 text-center text-sm text-[#7d7d7d]">{t(COPY.categories.loading)}</div>
          }
        >
          <DesktopTreatmentsSectionContent {...props} />
        </Suspense>
      </div>
    </section>
  );
}
