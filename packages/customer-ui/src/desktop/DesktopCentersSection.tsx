import type { PublicCenter } from "@in-and-out/domain";
import { Button } from "@in-and-out/ui";
import { RouterContext } from "@solidjs/router";
import { For, Show, Suspense, useContext } from "solid-js";
import {
  getCenterClosureOnDate,
  getCenterDisplayName,
  getCenterImage,
  getCenterMapsUrl,
  getCenterScheduleRows,
  getCenterTodayHours,
  isCenterOpenToday,
} from "./centerHelpers";
import { useCenters } from "./centersStore";
import { COPY, useLocale } from "./i18n";
import { getBookingHref, navigateInternalUrl } from "./treatmentHelpers";

export interface DesktopCentersSectionProps {
  centers?: PublicCenter[];
  onBookCenter?: (centerId: string) => void;
}

function DesktopCentersSectionContent(props: DesktopCentersSectionProps) {
  const { locale, t } = useLocale();
  const centersStore = useCenters();
  const router = useContext(RouterContext);

  const centers = () => props.centers ?? centersStore.centers();
  const isLoading = () => (props.centers ? false : centersStore.loading());
  const hasError = () => (props.centers ? false : Boolean(centersStore.error()));

  const activeCenter = () => {
    const list = centers();
    if (list.length === 0) return undefined;
    const selected = centersStore.selectedCenterId();
    return list.find((c) => c.id === selected) ?? list[0];
  };

  return (
    <>
      <div class="flex flex-col justify-between gap-6 md:flex-row md:items-end">
        <div>
          <p class="text-xs font-semibold tracking-[0.2em] text-[#36671b] uppercase">
            {t(COPY.centers.eyebrow)}
          </p>
          <h2 class="font-display mt-2 text-3xl font-bold tracking-tight text-[#111111] uppercase md:text-4xl">
            {t(COPY.centers.title)}
          </h2>
        </div>

        <Show when={centers().length > 0}>
          <div class="inline-flex flex-wrap gap-2 rounded-2xl bg-white p-1.5 shadow-xs ring-1 ring-black/5">
            <For each={centers()}>
              {(center) => {
                const isSelected = () => activeCenter()?.id === center.id;
                return (
                  <button
                    type="button"
                    onClick={() => centersStore.selectCenter(center.id, { syncUrl: true })}
                    aria-pressed={isSelected()}
                    class={`cursor-pointer rounded-xl px-4 py-2 text-xs font-semibold transition-all duration-200 ${
                      isSelected()
                        ? "bg-[#111111] text-white shadow-xs"
                        : "text-[#7d7d7d] hover:bg-[#eeeeee] hover:text-[#111111]"
                    }`}
                  >
                    {getCenterDisplayName(center)}
                  </button>
                );
              }}
            </For>
          </div>
        </Show>
      </div>

      <Show
        when={activeCenter()}
        fallback={
          <div class="mt-8 rounded-3xl border border-black/8 bg-white p-8 text-center shadow-sm">
            <Show
              when={hasError()}
              fallback={
                <p class="text-sm text-[#7d7d7d]">
                  {isLoading() ? t(COPY.centers.loading) : t(COPY.centers.empty)}
                </p>
              }
            >
              <p class="text-sm text-[#7d7d7d]">{t(COPY.centers.error)}</p>
              <div class="mt-4">
                <Button variant="secondary" onClick={() => centersStore.refetch()}>
                  {t(COPY.centers.retry)}
                </Button>
              </div>
            </Show>
          </div>
        }
      >
        {(center) => {
          const scheduleRows = () => getCenterScheduleRows(center());
          const todayHours = () => getCenterTodayHours(center(), locale());
          const openToday = () => isCenterOpenToday(center());
          const todayClosure = () => getCenterClosureOnDate(center());

          return (
            <div class="mt-8 grid grid-cols-1 overflow-hidden rounded-3xl border border-black/8 bg-white shadow-sm lg:grid-cols-12">
              <div class="relative min-h-72 overflow-hidden lg:col-span-6">
                <img
                  src={getCenterImage(center().id)}
                  alt={getCenterDisplayName(center())}
                  loading="lazy"
                  decoding="async"
                  class="h-full w-full object-cover transition-transform duration-500"
                />
                <div class="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent" />
                <div class="absolute right-6 bottom-6 left-6 flex items-end justify-between gap-4 text-white">
                  <div>
                    <Show when={todayHours()}>
                      {(hours) => (
                        <span
                          class={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-[11px] font-semibold uppercase ${
                            openToday() === false
                              ? "bg-stone-800/90 text-stone-200"
                              : "bg-[#56ab29] text-white"
                          }`}
                        >
                          <span
                            class={`h-1.5 w-1.5 rounded-full ${
                              openToday() === false ? "bg-stone-400" : "bg-[#d3ff00]"
                            }`}
                          />
                          {openToday() === false
                            ? todayClosure()?.description
                              ? `${t(COPY.centers.closedToday)} · ${todayClosure()!.description}`
                              : t(COPY.centers.closedToday)
                            : `${t(COPY.nav.openNow)} · ${hours()}`}
                        </span>
                      )}
                    </Show>
                    <h3 class="font-display mt-2 text-2xl font-bold uppercase">
                      {getCenterDisplayName(center())}
                    </h3>
                    <p class="text-sm text-stone-200">{center().address}</p>
                  </div>
                </div>
              </div>

              <div class="flex flex-col justify-between p-8 lg:col-span-6 lg:p-10">
                <div class="grid grid-cols-1 gap-3 sm:gap-8 sm:grid-cols-2">
                  <div>
                    <h4 class="text-xs font-semibold tracking-widest text-[#7d7d7d] uppercase">
                      {t(COPY.centers.phone)}
                    </h4>
                    <p class="mt-2 text-base font-semibold text-[#111111] tabular-nums">
                      (+34) {center().phone}
                    </p>
                    <Show when={center().mobile}>
                      <p class="mt-1 text-xs text-[#7d7d7d]">
                        {t(COPY.centers.mobile)}: (+34) {center().mobile}
                      </p>
                    </Show>

                    <Show when={center().rooms.length > 0}>
                      <h4 class="mt-6 text-xs font-semibold tracking-widest text-[#7d7d7d] uppercase">
                        {t(COPY.centers.roomsTitle)}
                      </h4>
                      <div class="mt-2 flex flex-wrap gap-1.5">
                        <For each={center().rooms}>
                          {(room) => (
                            <span class="rounded-full bg-[#eeeeee] px-2.5 py-1 text-xs font-medium text-[#111111]">
                              {room}
                            </span>
                          )}
                        </For>
                      </div>
                    </Show>
                  </div>

                  <Show when={scheduleRows().length > 0}>
                    <div>
                      <h4 class="text-xs font-semibold tracking-widest text-[#7d7d7d] uppercase">
                        {t(COPY.centers.scheduleTitle)}
                      </h4>
                      <ul class="mt-2 space-y-1.5 text-xs">
                        <For each={scheduleRows()}>
                          {(row) => (
                            <li class="flex items-center justify-between gap-4 border-b border-stone-100 pb-1">
                              <span class="text-[#7d7d7d]">{t(row.day)}</span>
                              <span class="font-semibold text-[#111111] tabular-nums">
                                {t(row.hours)}
                              </span>
                            </li>
                          )}
                        </For>
                      </ul>
                    </div>
                  </Show>
                </div>

                <div class="mt-8 flex flex-wrap items-center gap-3 border-t border-stone-200 pt-6">
                  <Button
                    variant="brand"
                    onClick={() => {
                      const cId = center().id;
                      if (props.onBookCenter) {
                        props.onBookCenter(cId);
                        return;
                      }
                      navigateInternalUrl(router, getBookingHref(locale(), { centerId: cId }));
                    }}
                  >
                    {t(COPY.centers.bookHere)}
                  </Button>
                  <a
                    href={getCenterMapsUrl(center())}
                    target="_blank"
                    rel="noreferrer"
                    class="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#111111]/20 px-5 py-2.5 text-sm font-medium text-[#111111] transition-colors hover:bg-[#eeeeee]"
                  >
                    {t(COPY.centers.directions)} ↗
                  </a>
                </div>
              </div>
            </div>
          );
        }}
      </Show>
    </>
  );
}

/** Interactive Málaga beauty centers switcher backed by database center records. */
export function DesktopCentersSection(props: DesktopCentersSectionProps) {
  const { t } = useLocale();

  return (
    <section id="centers" class="mx-auto max-w-7xl px-2 sm:px-6 py-20 xl:px-8">
      <Suspense
        fallback={
          <div>
            <p class="text-xs font-semibold tracking-[0.2em] text-[#36671b] uppercase">
              {t(COPY.centers.eyebrow)}
            </p>
            <h2 class="font-display mt-2 text-3xl font-bold tracking-tight text-[#111111] uppercase md:text-4xl">
              {t(COPY.centers.title)}
            </h2>
            <div class="mt-8 rounded-3xl border border-black/8 bg-white p-8 text-center shadow-sm">
              <p class="text-sm text-[#7d7d7d]">{t(COPY.centers.loading)}</p>
            </div>
          </div>
        }
      >
        <DesktopCentersSectionContent centers={props.centers} onBookCenter={props.onBookCenter} />
      </Suspense>
    </section>
  );
}
