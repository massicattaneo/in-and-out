import type { PublicTreatment } from "@in-and-out/domain";
import { createMemo, For, Show, Suspense } from "solid-js";
import { COPY, useLocale } from "./i18n";
import {
  buildTreatmentSpecialties,
  getPrimaryCategorySlugForSpecialty,
  getTreatmentsBasePath,
} from "./treatmentHelpers";
import { useTreatments } from "./treatmentsStore";

export interface DesktopTreatmentsSectionProps {
  treatments?: PublicTreatment[];
  onBookTreatment?: (treatmentId: string) => void;
}

function DesktopTreatmentsSectionContent(props: DesktopTreatmentsSectionProps) {
  const { locale, t } = useLocale();
  const treatmentsStore = useTreatments();

  const treatments = () => props.treatments ?? treatmentsStore.treatments();
  const specialties = createMemo(() => buildTreatmentSpecialties(treatments()));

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
        <div class="flex flex-col items-start gap-3 md:items-end">
          <p class="max-w-md text-sm text-[#7d7d7d] md:text-right">
            <Show when={treatments().length > 0} fallback={t(COPY.categories.subtitle)}>
              <span class="font-semibold text-[#111111]">
                {treatments().length} {t(COPY.categories.treatmentsCount)}
              </span>{" "}
              · {t(COPY.categories.subtitle)}
            </Show>
          </p>
          <a
            href={getTreatmentsBasePath(locale())}
            class="text-sm font-semibold text-[#111111] underline decoration-[#56ab29] decoration-2 underline-offset-4 hover:text-[#36671b]"
          >
            {t(COPY.categories.viewMenuCta)} →
          </a>
        </div>
      </div>

      {/* 4 Editorial Specialty Cards: horizontal snap carousel on mobile, grid on tablet/desktop */}
      <div class="-mx-2 mt-8 flex snap-x snap-mandatory scroll-px-2 [scrollbar-width:none] gap-3 overflow-x-auto overscroll-x-contain px-2 pb-2 sm:mx-0 sm:mt-10 sm:grid sm:grid-cols-2 sm:gap-6 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-4 [&::-webkit-scrollbar]:hidden">
        <For each={specialties()}>
          {(cat) => {
            const href = () => {
              const base = getTreatmentsBasePath(locale());
              const slug = getPrimaryCategorySlugForSpecialty(treatments(), cat.id, locale());
              return slug ? `${base}/${slug}` : base;
            };
            return (
              <a
                href={href()}
                class="group relative flex aspect-[4/5] w-[78vw] max-w-[310px] shrink-0 snap-start flex-col justify-end overflow-hidden rounded-3xl bg-[#111111] text-left text-white shadow-sm transition-shadow hover:shadow-lg sm:w-auto sm:max-w-none sm:shrink"
              >
                <picture>
                  <source srcset={cat.image.replace(/\.jpg$/, ".webp")} type="image/webp" />
                  <img
                    src={cat.image}
                    alt={t(cat.title)}
                    loading="lazy"
                    decoding="async"
                    class="card-photo-zoom absolute inset-0 h-full w-full object-cover"
                  />
                </picture>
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
                    <span aria-hidden="true">→</span>
                  </span>
                </div>
              </a>
            );
          }}
        </For>
      </div>
    </>
  );
}

/** Displays the editorial treatment specialties overview on the home page with links to the dedicated treatment menu. */
export function DesktopTreatmentsSection(props: DesktopTreatmentsSectionProps) {
  const { t } = useLocale();
  return (
    <section id="treatments" class="bg-white py-20">
      <div class="mx-auto max-w-7xl px-2 sm:px-6 xl:px-8">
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
