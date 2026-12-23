import type { DesktopActorKind, ListAdminDesktopSessionsOutput } from "@in-and-out/domain";
import { For } from "solid-js";
import { KIND_LABELS } from "./sessionFormatting";

export interface SessionsSummaryCardsProps {
  counts: ListAdminDesktopSessionsOutput["counts"];
}

export function SessionsSummaryCards(props: SessionsSummaryCardsProps) {
  return (
    <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <div class="rounded-xl border border-stone-200 bg-white p-4">
        <div class="text-xs font-medium tracking-wide text-stone-500 uppercase">
          Activas totales
        </div>
        <div class="mt-1 text-2xl font-semibold text-stone-900">{props.counts.activeTotal}</div>
      </div>
      <div class="rounded-xl border border-stone-200 bg-white p-4">
        <div class="text-xs font-medium tracking-wide text-amber-700 uppercase">Admins</div>
        <div class="mt-1 text-2xl font-semibold text-stone-900">{props.counts.activeAdmin}</div>
      </div>
      <div class="rounded-xl border border-stone-200 bg-white p-4">
        <div class="text-xs font-medium tracking-wide text-sky-700 uppercase">Centros</div>
        <div class="mt-1 text-2xl font-semibold text-stone-900">{props.counts.activeCenter}</div>
      </div>
      <div class="rounded-xl border border-stone-200 bg-white p-4">
        <div class="text-xs font-medium tracking-wide text-emerald-700 uppercase">Empleados</div>
        <div class="mt-1 text-2xl font-semibold text-stone-900">{props.counts.activeWorker}</div>
      </div>
    </div>
  );
}

export interface SessionsFilterBarProps {
  statusFilter: "active" | "all";
  kindFilter: "all" | DesktopActorKind;
  query: string;
  onStatusChange: (next: "active" | "all") => void;
  onKindChange: (next: "all" | DesktopActorKind) => void;
  onQueryInput: (next: string) => void;
}

export function SessionsFilterBar(props: SessionsFilterBarProps) {
  return (
    <div class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-200 bg-white p-3">
      <div class="flex flex-wrap items-center gap-2">
        <div class="inline-flex rounded-lg border border-stone-200 bg-stone-50 p-0.5 text-xs font-medium">
          <button
            type="button"
            class={`rounded-md px-2.5 py-1 ${
              props.statusFilter === "active"
                ? "bg-white text-stone-900 shadow-xs"
                : "text-stone-600 hover:text-stone-900"
            }`}
            onClick={() => props.onStatusChange("active")}
          >
            Solo activas
          </button>
          <button
            type="button"
            class={`rounded-md px-2.5 py-1 ${
              props.statusFilter === "all"
                ? "bg-white text-stone-900 shadow-xs"
                : "text-stone-600 hover:text-stone-900"
            }`}
            onClick={() => props.onStatusChange("all")}
          >
            Todas
          </button>
        </div>

        <div class="inline-flex rounded-lg border border-stone-200 bg-stone-50 p-0.5 text-xs font-medium">
          <For each={["all", "admin", "center", "worker"] as const}>
            {(k) => (
              <button
                type="button"
                class={`rounded-md px-2.5 py-1 ${
                  props.kindFilter === k
                    ? "bg-white text-stone-900 shadow-xs"
                    : "text-stone-600 hover:text-stone-900"
                }`}
                onClick={() => props.onKindChange(k)}
              >
                {k === "all" ? "Todos" : `${KIND_LABELS[k]}s`}
              </button>
            )}
          </For>
        </div>
      </div>

      <input
        type="search"
        value={props.query}
        onInput={(e) => props.onQueryInput(e.currentTarget.value)}
        placeholder="Buscar por nombre, IP o navegador..."
        class="w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm text-stone-800 placeholder:text-stone-400 focus:border-stone-500 focus:outline-none sm:w-64"
      />
    </div>
  );
}
