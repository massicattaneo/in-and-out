import type { AdminWorktimeCenterOption } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import { DATE_PRESETS, type DatePreset } from "./worktimeReport";

export interface WorktimeFilterBarProps {
  preset: DatePreset;
  fromDate: string;
  toDate: string;
  centerIndex: string;
  centers: ReadonlyArray<AdminWorktimeCenterOption>;
  isValidRange: boolean;
  isLoading: boolean;
  downloadingPdf: boolean;
  onApplyPreset: (preset: Exclude<DatePreset, "custom">) => void;
  onFromDateChange: (value: string) => void;
  onToDateChange: (value: string) => void;
  onCenterChange: (value: string) => void;
  onDownloadPdf: () => void;
}

export function WorktimeFilterBar(props: WorktimeFilterBarProps) {
  return (
    <div class="rounded-2xl border border-stone-200/90 bg-white p-4 shadow-xs">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex flex-wrap items-center gap-2.5">
          <div class="inline-flex flex-wrap gap-1 rounded-xl bg-stone-100 p-1">
            <For each={DATE_PRESETS}>
              {(item) => {
                const active = () => props.preset === item.id;
                return (
                  <button
                    type="button"
                    aria-pressed={active()}
                    onClick={() => props.onApplyPreset(item.id)}
                    class={
                      active()
                        ? "cursor-pointer rounded-lg bg-white px-2.5 py-1.5 text-xs font-semibold text-stone-900 shadow-xs transition"
                        : "cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-medium text-stone-600 transition hover:text-stone-900"
                    }
                  >
                    {item.label}
                  </button>
                );
              }}
            </For>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <label class="flex items-center gap-1.5 text-xs font-medium text-stone-600">
              <span>Desde</span>
              <input
                type="date"
                aria-label="Fecha desde"
                value={props.fromDate}
                onChange={(e) => props.onFromDateChange(e.currentTarget.value)}
                class="rounded-xl border border-stone-200 bg-white px-2.5 py-1.5 text-xs text-stone-900"
              />
            </label>

            <label class="flex items-center gap-1.5 text-xs font-medium text-stone-600">
              <span>Hasta</span>
              <input
                type="date"
                aria-label="Fecha hasta"
                value={props.toDate}
                onChange={(e) => props.onToDateChange(e.currentTarget.value)}
                class="rounded-xl border border-stone-200 bg-white px-2.5 py-1.5 text-xs text-stone-900"
              />
            </label>

            <select
              aria-label="Filtrar por centro"
              value={props.centerIndex}
              onChange={(e) => props.onCenterChange(e.currentTarget.value)}
              class="rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-800"
            >
              <option value="all" selected={props.centerIndex === "all"}>
                Todos los centros
              </option>
              <For each={props.centers}>
                {(c) => (
                  <option value={String(c.index)} selected={props.centerIndex === String(c.index)}>
                    {c.label}
                  </option>
                )}
              </For>
            </select>
          </div>
        </div>

        <div class="flex items-center gap-2.5">
          <Show when={props.isLoading}>
            <span
              role="status"
              aria-live="polite"
              class="inline-flex items-center gap-1.5 rounded-full bg-stone-100 px-2.5 py-1 text-[11px] font-medium text-stone-600"
            >
              <span class="h-2.5 w-2.5 animate-spin rounded-full border-2 border-stone-300 border-t-[#56ab29]" />
              Actualizando…
            </span>
          </Show>

          <button
            type="button"
            disabled={props.downloadingPdf || !props.isValidRange}
            onClick={() => props.onDownloadPdf()}
            class="cursor-pointer rounded-xl bg-stone-900 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-stone-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {props.downloadingPdf ? "Generando PDF…" : "Descargar PDF Libro Firmas"}
          </button>
        </div>
      </div>

      <Show when={!props.isValidRange}>
        <p role="alert" class="mt-2 text-xs font-medium text-rose-600">
          La fecha final debe ser igual o posterior a la fecha inicial.
        </p>
      </Show>
    </div>
  );
}
