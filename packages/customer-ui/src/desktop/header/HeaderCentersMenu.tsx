import { For, Show, Suspense } from "solid-js";
import {
  getCenterDisplayName,
  getCenterSectionHref,
  getCenterTodayHours,
  isCenterOpenToday,
} from "../centerHelpers";
import { useCenters } from "../centersStore";
import { COPY, useLocale } from "../i18n";
import { getLocaleBasePath } from "../treatmentHelpers";

export interface HeaderCentersMenuProps {
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
  containerRef: (el: HTMLDivElement) => void;
}

/** Dropdown button and popover listing Malaga studios with today's hours. */
export function HeaderCentersMenu(props: HeaderCentersMenuProps) {
  const { locale, t } = useLocale();
  const { centers, selectCenter } = useCenters();

  return (
    <div class="relative shrink-0" ref={(el) => props.containerRef(el)}>
      <button
        type="button"
        class={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-2 text-[13px] font-medium whitespace-nowrap transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#d3ff00]/60 ${
          props.open
            ? "bg-white/10 text-white"
            : "text-stone-200 hover:bg-white/10 hover:text-white"
        }`}
        aria-expanded={props.open}
        onClick={() => props.onToggle()}
      >
        <span>{t(COPY.nav.centers)}</span>
        <span class="h-1.5 w-1.5 shrink-0 rounded-full bg-[#56ab29]" aria-hidden="true" />
        <svg
          class={`h-3.5 w-3.5 shrink-0 opacity-70 transition-transform ${
            props.open ? "rotate-180" : ""
          }`}
          viewBox="0 0 20 20"
          fill="currentColor"
          aria-hidden="true"
        >
          <path
            fill-rule="evenodd"
            d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
            clip-rule="evenodd"
          />
        </svg>
      </button>

      <Show when={props.open}>
        <div class="animate-fade-up absolute top-full left-1/2 mt-2 w-[25rem] max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-2xl border border-stone-200 bg-white p-3 whitespace-normal text-[#111111] shadow-2xl">
          <Suspense>
            <div class="mb-2 flex items-center justify-between gap-2 px-2.5 pt-1">
              <span class="text-xs font-semibold tracking-wider text-[#7d7d7d] uppercase">
                Málaga · {centers().length} {t(COPY.nav.centers)}
              </span>
              <a
                href={`${getLocaleBasePath(locale())}#centers`}
                class="shrink-0 text-xs font-medium whitespace-nowrap text-[#36671b] hover:underline"
                onClick={() => props.onClose()}
              >
                {t(COPY.nav.hoursLabel)} →
              </a>
            </div>
            <div class="space-y-1">
              <For each={centers()}>
                {(center) => (
                  <a
                    href={getCenterSectionHref(center.id, locale())}
                    onClick={() => {
                      selectCenter(center.id, { syncUrl: true });
                      props.onClose();
                    }}
                    class="flex items-start justify-between gap-3 rounded-xl p-2.5 transition-colors hover:bg-[#eeeeee]"
                  >
                    <div class="min-w-0 flex-1">
                      <div class="truncate text-sm font-semibold text-[#111111]">
                        {getCenterDisplayName(center)}
                      </div>
                      <div class="text-xs leading-snug text-[#7d7d7d]">{center.address}</div>
                    </div>
                    <span
                      class={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-medium whitespace-nowrap tabular-nums ${
                        isCenterOpenToday(center) === false
                          ? "bg-stone-200 text-stone-600"
                          : "bg-[#d3edc4] text-[#36671b]"
                      }`}
                    >
                      {getCenterTodayHours(center, locale()) ?? center.phone}
                    </span>
                  </a>
                )}
              </For>
            </div>
          </Suspense>
        </div>
      </Show>
    </div>
  );
}
