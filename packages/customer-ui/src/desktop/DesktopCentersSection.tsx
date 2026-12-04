import type { BeautyCenterSlug } from "@in-and-out/domain";
import { Button } from "@in-and-out/ui";
import { createMemo, createSignal, For } from "solid-js";
import { COPY, useLocale } from "./i18n";
import { CENTERS } from "./mockCatalog";

export interface DesktopCentersSectionProps {
  onBookCenter?: (centerSlug: string) => void;
}

/** Interactive 3-center Málaga studio switcher with schedule and directions. */
export function DesktopCentersSection(props: DesktopCentersSectionProps) {
  const { t } = useLocale();
  const [selectedSlug, setSelectedSlug] = createSignal<BeautyCenterSlug>("center-1");

  const activeCenter = createMemo(
    () => CENTERS.find((c) => c.slug === selectedSlug()) ?? CENTERS[0],
  );

  return (
    <section id="centers" class="mx-auto max-w-7xl px-6 py-20 xl:px-8">
      <div class="flex flex-col justify-between gap-6 md:flex-row md:items-end">
        <div>
          <p class="text-xs font-semibold tracking-[0.2em] text-[#36671b] uppercase">
            {t(COPY.centers.eyebrow)}
          </p>
          <h2 class="font-display mt-2 text-3xl font-bold tracking-tight text-[#111111] uppercase md:text-4xl">
            {t(COPY.centers.title)}
          </h2>
        </div>

        <div class="inline-flex flex-wrap gap-2 rounded-2xl bg-white p-1.5 shadow-xs ring-1 ring-black/5">
          <For each={CENTERS}>
            {(center) => (
              <button
                type="button"
                onClick={() => setSelectedSlug(center.slug)}
                aria-pressed={selectedSlug() === center.slug}
                class={`cursor-pointer rounded-xl px-4 py-2 text-xs font-semibold transition-all duration-200 ${
                  selectedSlug() === center.slug
                    ? "bg-[#111111] text-white shadow-xs"
                    : "text-[#7d7d7d] hover:bg-[#eeeeee] hover:text-[#111111]"
                }`}
              >
                {t(center.name)}
              </button>
            )}
          </For>
        </div>
      </div>

      <div class="mt-8 grid grid-cols-1 overflow-hidden rounded-3xl border border-black/8 bg-white shadow-sm lg:grid-cols-12">
        <div class="relative min-h-72 overflow-hidden lg:col-span-6">
          <img
            src={activeCenter().image}
            alt={t(activeCenter().name)}
            class="h-full w-full object-cover transition-transform duration-500"
          />
          <div class="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent" />
          <div class="absolute right-6 bottom-6 left-6 flex items-end justify-between gap-4 text-white">
            <div>
              <span class="inline-flex items-center gap-2 rounded-full bg-[#56ab29] px-3 py-1 text-[11px] font-semibold uppercase">
                <span class="h-1.5 w-1.5 rounded-full bg-[#d3ff00]" />
                {t(COPY.nav.openNow)} · {activeCenter().openToday}
              </span>
              <h3 class="font-display mt-2 text-2xl font-bold uppercase">
                {t(activeCenter().name)}
              </h3>
              <p class="text-sm text-stone-200">{activeCenter().address}</p>
            </div>
          </div>
        </div>

        <div class="flex flex-col justify-between p-8 lg:col-span-6 lg:p-10">
          <div class="grid grid-cols-1 gap-8 sm:grid-cols-2">
            <div>
              <h4 class="text-xs font-semibold tracking-widest text-[#7d7d7d] uppercase">
                {t(COPY.centers.phone)}
              </h4>
              <p class="mt-2 text-base font-semibold text-[#111111] tabular-nums">
                (+34) {activeCenter().phone}
              </p>
              <p class="mt-1 text-xs text-[#7d7d7d]">
                {t(COPY.centers.mobile)}: (+34) {activeCenter().mobile}
              </p>
            </div>

            <div>
              <h4 class="text-xs font-semibold tracking-widest text-[#7d7d7d] uppercase">
                {t(COPY.centers.scheduleTitle)}
              </h4>
              <ul class="mt-2 space-y-1.5 text-xs">
                <For each={activeCenter().schedule}>
                  {(row) => (
                    <li class="flex items-center justify-between gap-4 border-b border-stone-100 pb-1">
                      <span class="text-[#7d7d7d]">{t(row.day)}</span>
                      <span class="font-semibold text-[#111111] tabular-nums">{t(row.hours)}</span>
                    </li>
                  )}
                </For>
              </ul>
            </div>
          </div>

          <div class="mt-8 flex flex-wrap items-center gap-3 border-t border-stone-200 pt-6">
            <Button variant="brand" onClick={() => props.onBookCenter?.(activeCenter().slug)}>
              {t(COPY.centers.bookHere)}
            </Button>
            <a
              href={activeCenter().mapsUrl}
              target="_blank"
              rel="noreferrer"
              class="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#111111]/20 px-5 py-2.5 text-sm font-medium text-[#111111] transition-colors hover:bg-[#eeeeee]"
            >
              {t(COPY.centers.directions)} ↗
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
