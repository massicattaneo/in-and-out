import type { DesktopTodayBookingsResponse } from "@in-and-out/domain";
import { For, Show } from "solid-js";

export type TodayCenterBadge = DesktopTodayBookingsResponse["centers"][number];
export type TodayBookingsStatusFilter = "all" | "recent" | "now" | "upcoming";

export interface TodayBookingsToolbarProps {
  centers: readonly TodayCenterBadge[];
  centerCounts: ReadonlyMap<string, number>;
  totalCount: number;
  recentCount: number;
  nowCount: number;
  upcomingCount: number;
  statusFilter: TodayBookingsStatusFilter;
  centerFilter: string;
  query: string;
  onStatusChange: (next: TodayBookingsStatusFilter) => void;
  onCenterChange: (next: string) => void;
  onQueryChange: (next: string) => void;
}

export function TodayBookingsToolbar(props: TodayBookingsToolbarProps) {
  const pillClass = (active: boolean) =>
    active
      ? "cursor-pointer rounded-full bg-stone-900 px-2.5 py-1 text-[11px] font-semibold text-white transition"
      : "cursor-pointer rounded-full border border-stone-200 bg-white px-2.5 py-1 text-[11px] font-medium text-stone-600 transition hover:border-stone-300 hover:text-stone-900";

  return (
    <div class="mb-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200/80 bg-white px-3 py-2 shadow-xs">
      <div class="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          aria-pressed={props.statusFilter === "all"}
          onClick={() => props.onStatusChange("all")}
          class={pillClass(props.statusFilter === "all")}
        >
          Todas ({props.totalCount})
        </button>
        <Show when={props.recentCount > 0 || props.statusFilter === "recent"}>
          <button
            type="button"
            aria-pressed={props.statusFilter === "recent"}
            onClick={() => props.onStatusChange("recent")}
            class={`inline-flex items-center gap-1.5 ${pillClass(props.statusFilter === "recent")}`}
          >
            <Show when={props.recentCount > 0}>
              <span class="h-1.5 w-1.5 rounded-full bg-amber-500" />
            </Show>
            Sin pagar ({props.recentCount})
          </button>
        </Show>
        <button
          type="button"
          aria-pressed={props.statusFilter === "now"}
          onClick={() => props.onStatusChange("now")}
          class={`inline-flex items-center gap-1.5 ${pillClass(props.statusFilter === "now")}`}
        >
          <Show when={props.nowCount > 0}>
            <span class="h-1.5 w-1.5 rounded-full bg-[#56ab29]" />
          </Show>
          En curso ({props.nowCount})
        </button>
        <button
          type="button"
          aria-pressed={props.statusFilter === "upcoming"}
          onClick={() => props.onStatusChange("upcoming")}
          class={pillClass(props.statusFilter === "upcoming")}
        >
          Próximas ({props.upcomingCount})
        </button>

        <Show when={props.centers.length > 1}>
          <span aria-hidden="true" class="mx-1 hidden h-4 w-px bg-stone-200 sm:inline-block" />
          <button
            type="button"
            aria-pressed={props.centerFilter === "all"}
            onClick={() => props.onCenterChange("all")}
            class={pillClass(props.centerFilter === "all")}
          >
            Todos los centros
          </button>
          <For each={props.centers}>
            {(center) => (
              <button
                type="button"
                aria-pressed={props.centerFilter === center.id}
                onClick={() => props.onCenterChange(center.id)}
                class={`inline-flex items-center gap-1.5 ${pillClass(
                  props.centerFilter === center.id,
                )}`}
              >
                <span
                  class="inline-block h-2 w-2 rounded-full border border-black/15"
                  style={{ "background-color": center.color }}
                />
                <span>{center.label}</span>
                <span class="opacity-70">({props.centerCounts.get(center.id) ?? 0})</span>
              </button>
            )}
          </For>
        </Show>
      </div>

      <div class="relative w-full sm:w-64">
        <input
          type="search"
          aria-label="Filtrar citas de hoy"
          value={props.query}
          onInput={(e) => props.onQueryChange(e.currentTarget.value)}
          placeholder="Filtrar clienta, empleada, servicio..."
          class="w-full rounded-lg border border-stone-200 bg-stone-50/70 py-1 pr-7 pl-2.5 text-xs text-stone-900 placeholder:text-stone-400 focus:border-[#56ab29] focus:bg-white focus:outline-none"
        />
        <Show when={props.query}>
          <button
            type="button"
            aria-label="Limpiar filtro"
            onClick={() => props.onQueryChange("")}
            class="absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer text-xs text-stone-400 hover:text-stone-700"
          >
            ×
          </button>
        </Show>
      </div>
    </div>
  );
}
