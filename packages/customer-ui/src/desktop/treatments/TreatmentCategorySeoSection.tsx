import type { PublicCenter } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import { getCenterDisplayName } from "../centerHelpers";
import { useCenters } from "../centersStore";
import { useLocale } from "../i18n";
import { getCenterDetailHref } from "./customerSitePaths";
import { findCategorySeoGuide, getCategoryFaqs } from "./treatmentCategorySeo";
import type { TreatmentTypeTab } from "./treatmentSpecialties";

export interface TreatmentCategorySeoSectionProps {
  category: TreatmentTypeTab;
  centers?: PublicCenter[];
}

const FALLBACK_STUDIO_LINKS: ReadonlyArray<{ id: string; label: string }> = [
  { id: "salitre", label: "Salitre" },
  { id: "buenaventura", label: "Buenaventura" },
  { id: "portanueva", label: "Puertanueva" },
];

/** Editorial guide, FAQ accordion, and Málaga studio links rendered below the treatment category grid. */
export function TreatmentCategorySeoSection(props: TreatmentCategorySeoSectionProps) {
  const { locale } = useLocale();
  const centersStore = useCenters();

  const guide = () => findCategorySeoGuide(props.category.type);
  const faqs = () => getCategoryFaqs(props.category.type, locale());
  const studioLinks = () => {
    const liveCenters = props.centers ?? centersStore.centers();
    if (liveCenters.length > 0) {
      return liveCenters.map((center) => ({
        id: center.id,
        label: getCenterDisplayName(center),
        address: center.address,
      }));
    }
    return FALLBACK_STUDIO_LINKS.map((item) => ({
      ...item,
      address: undefined as string | undefined,
    }));
  };

  return (
    <Show when={guide()}>
      {(activeGuide) => (
        <aside class="mt-14 space-y-8">
          <div class="rounded-3xl border border-black/8 bg-white p-6 shadow-2xs md:p-10">
            <p class="text-xs font-semibold tracking-[0.2em] text-[#36671b] uppercase">
              {locale() === "en" ? "Málaga Treatment Guide" : "Guía en Málaga"}
            </p>
            <h2 class="font-display mt-2 text-2xl font-bold tracking-tight text-[#111111] uppercase md:text-3xl">
              {activeGuide().introHeading[locale()]}
            </h2>

            <div class="mt-4 space-y-3 text-sm leading-relaxed text-[#555555] md:text-base">
              <For each={activeGuide().introParagraphs}>
                {(paragraph) => <p>{paragraph[locale()]}</p>}
              </For>
            </div>

            <Show when={activeGuide().highlights.length > 0}>
              <ul class="mt-6 grid grid-cols-1 gap-3 md:grid-cols-3">
                <For each={activeGuide().highlights}>
                  {(highlight) => (
                    <li class="flex items-start gap-2.5 rounded-2xl border border-black/6 bg-[#f7f7f6] p-4 text-xs leading-relaxed font-medium text-[#111111] md:text-sm">
                      <span
                        class="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#56ab29]"
                        aria-hidden="true"
                      />
                      <span>{highlight[locale()]}</span>
                    </li>
                  )}
                </For>
              </ul>
            </Show>

            <div class="mt-6 border-t border-stone-200 pt-5">
              <p class="text-xs font-semibold tracking-wider text-[#7d7d7d] uppercase">
                {locale() === "en"
                  ? "Available at our 3 Málaga studios"
                  : "Disponible en nuestros 3 centros de Málaga"}
              </p>
              <div class="mt-3 flex flex-wrap gap-2">
                <For each={studioLinks()}>
                  {(studio) => (
                    <a
                      href={getCenterDetailHref(studio.id, locale())}
                      class="inline-flex items-center gap-2 rounded-full border border-black/10 bg-[#f7f7f6] px-4 py-2 text-xs font-semibold text-[#111111] transition-colors hover:border-[#56ab29] hover:bg-[#edf7e6] hover:text-[#2d6912]"
                    >
                      <span>In&amp;Out {studio.label}</span>
                      <Show when={studio.address}>
                        {(addr) => <span class="hidden text-[#666666] sm:inline">· {addr()}</span>}
                      </Show>
                    </a>
                  )}
                </For>
              </div>
            </div>
          </div>

          <Show when={faqs().length > 0}>
            <div class="rounded-3xl border border-black/8 bg-white p-6 shadow-2xs md:p-10">
              <h2 class="font-display text-xl font-bold tracking-tight text-[#111111] uppercase md:text-2xl">
                {locale() === "en" ? "Frequently asked questions" : "Preguntas frecuentes"}
              </h2>
              <div class="mt-5 divide-y divide-stone-200">
                <For each={faqs()}>
                  {(faq) => (
                    <details class="group py-4 first:pt-0 last:pb-0">
                      <summary class="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-semibold text-[#111111] transition-colors hover:text-[#36671b] md:text-base">
                        <span>{faq.question}</span>
                        <span
                          aria-hidden="true"
                          class="shrink-0 text-lg leading-none text-[#56ab29] transition-transform group-open:rotate-45"
                        >
                          +
                        </span>
                      </summary>
                      <p class="mt-3 pr-6 text-sm leading-relaxed text-[#555555]">{faq.answer}</p>
                    </details>
                  )}
                </For>
              </div>
            </div>
          </Show>
        </aside>
      )}
    </Show>
  );
}
