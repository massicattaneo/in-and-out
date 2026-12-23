import type { DesktopCenter } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import { getDateStrWeekday } from "../cashDateUtils";

export interface CentersDirectoryCardProps {
  centers: DesktopCenter[];
  loading: boolean;
  error: string | null;
  todayDateStr: string;
}

function resolveCenterTodayHours(
  center: DesktopCenter,
  todayDateStr: string,
): { open: boolean; label: string } {
  const activeClosure = center.closures?.find(
    (closure) => todayDateStr >= closure.from && todayDateStr <= closure.to,
  );
  if (activeClosure) {
    return {
      open: false,
      label: activeClosure.description ? `Cerrado (${activeClosure.description})` : "Cerrado hoy",
    };
  }

  const weekday = getDateStrWeekday(todayDateStr);
  const todayHours = center.weeklyHours.find((entry) => entry.dayOfWeek === weekday);
  if (!todayHours) {
    return { open: false, label: "Cerrado hoy" };
  }
  return {
    open: true,
    label: `Hoy ${todayHours.open}–${todayHours.close}`,
  };
}

function sanitizeTelHref(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, "")}`;
}

function CenterDirectoryItem(props: { center: DesktopCenter; todayDateStr: string }) {
  const todayHours = () => resolveCenterTodayHours(props.center, props.todayDateStr);

  return (
    <article class="min-w-0 flex-1 rounded-xl border border-stone-200/80 bg-stone-50/60 p-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          <span
            class="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-black/10"
            style={{ "background-color": props.center.color || "#56ab29" }}
            aria-hidden="true"
          />
          <h3 class="text-xs font-semibold text-stone-900">{props.center.label}</h3>
        </div>
        <span
          class={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
            todayHours().open ? "bg-[#f2f9ee] text-[#36671b]" : "bg-stone-200/80 text-stone-600"
          }`}
        >
          {todayHours().label}
        </span>
      </div>

      <Show when={props.center.address}>
        <p class="mt-1.5 text-xs text-stone-600">{props.center.address}</p>
      </Show>

      <div class="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
        <Show when={props.center.phone}>
          <div class="flex items-center gap-1">
            <span class="text-[10px] font-semibold text-stone-500 uppercase">TEL:</span>
            <a
              href={sanitizeTelHref(props.center.phone)}
              class="font-medium text-stone-800 hover:text-[#36671b] hover:underline"
            >
              {props.center.phone}
            </a>
          </div>
        </Show>
        <Show when={props.center.mobile}>
          <div class="flex items-center gap-1">
            <span class="text-[10px] font-semibold text-stone-500 uppercase">MÓVIL:</span>
            <a
              href={sanitizeTelHref(props.center.mobile)}
              class="font-medium text-stone-800 hover:text-[#36671b] hover:underline"
            >
              {props.center.mobile}
            </a>
          </div>
        </Show>
      </div>
    </article>
  );
}

export function CentersDirectoryCard(props: CentersDirectoryCardProps) {
  return (
    <section
      aria-label="Directorio de centros"
      class="rounded-xl border border-stone-200/80 bg-white shadow-xs"
    >
      <div class="flex items-center justify-between border-b border-stone-100 px-4 py-3">
        <h2 class="text-sm font-semibold text-stone-900">Centros y teléfonos</h2>
        <span class="text-[11px] text-stone-500">
          {props.centers.length} {props.centers.length === 1 ? "centro" : "centros"}
        </span>
      </div>

      <div class="p-4">
        <Show when={props.error}>
          {(msg) => (
            <p
              role="alert"
              class="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
            >
              {msg()}
            </p>
          )}
        </Show>

        <Show
          when={!props.loading}
          fallback={<p class="py-4 text-center text-xs text-stone-500">Cargando centros...</p>}
        >
          <div class="flex flex-col gap-3 md:flex-row">
            <For each={props.centers}>
              {(center) => (
                <CenterDirectoryItem center={center} todayDateStr={props.todayDateStr} />
              )}
            </For>
          </div>
        </Show>
      </div>
    </section>
  );
}
