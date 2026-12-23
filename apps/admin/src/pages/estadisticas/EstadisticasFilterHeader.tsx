import type { LegacyCenterId } from "@in-and-out/domain";
import { For } from "solid-js";
import {
  getPresetDateRange,
  type StatsPeriodPreset,
} from "../../components/estadisticas/statsFormatters";

export type EstadisticasTab = "overview" | "team" | "heatmap" | "services";

export const VALID_TABS = new Set<EstadisticasTab>(["overview", "team", "heatmap", "services"]);

const PRESETS: ReadonlyArray<{ id: StatsPeriodPreset; label: string }> = [
  { id: "thisMonth", label: "Este mes" },
  { id: "prevMonth", label: "Mes anterior" },
  { id: "thisQuarter", label: "Este trimestre" },
  { id: "prevQuarter", label: "Trimestre anterior" },
  { id: "thisYear", label: "Este año" },
  { id: "lastYear", label: "Año pasado" },
];

const TABS: ReadonlyArray<{ id: EstadisticasTab; label: string }> = [
  { id: "overview", label: "Resumen y Tendencias" },
  { id: "team", label: "Ranking de Equipo" },
  { id: "heatmap", label: "Mapa de Demanda" },
  { id: "services", label: "Servicios y Catálogo" },
];

const VALID_PRESETS = new Set<StatsPeriodPreset>(PRESETS.map((p) => p.id));
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function readStringParam(value: string | string[] | undefined): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value[0] ?? "";
  return "";
}

export interface ResolvedStatisticsPeriod {
  preset: StatsPeriodPreset | "custom";
  fromDate: string;
  toDate: string;
}

export function resolveStatisticsPeriod(
  params: {
    preset?: string | string[];
    from?: string | string[];
    to?: string | string[];
  },
  defaultRange: { fromDate: string; toDate: string },
): ResolvedStatisticsPeriod {
  const rawPreset = readStringParam(params.preset) as StatsPeriodPreset;
  const rawFrom = readStringParam(params.from);
  const rawTo = readStringParam(params.to);
  const hasValidPreset = VALID_PRESETS.has(rawPreset);
  const hasValidFrom = ISO_DATE_RE.test(rawFrom);
  const hasValidTo = ISO_DATE_RE.test(rawTo);

  if (hasValidFrom && hasValidTo) {
    const expected = hasValidPreset ? getPresetDateRange(rawPreset) : null;
    const matchesPreset =
      expected !== null && expected.fromDate === rawFrom && expected.toDate === rawTo;
    return {
      preset: matchesPreset ? rawPreset : "custom",
      fromDate: rawFrom,
      toDate: rawTo,
    };
  }

  if (hasValidPreset) {
    const range = getPresetDateRange(rawPreset);
    return { preset: rawPreset, fromDate: range.fromDate, toDate: range.toDate };
  }

  return {
    preset: "thisMonth",
    fromDate: hasValidFrom ? rawFrom : defaultRange.fromDate,
    toDate: hasValidTo ? rawTo : defaultRange.toDate,
  };
}

export interface EstadisticasFilterHeaderProps {
  activePreset: StatsPeriodPreset | "custom";
  activeTab: EstadisticasTab;
  fromDate: string;
  toDate: string;
  centerId: LegacyCenterId | "";
  centers: ReadonlyArray<{ id: LegacyCenterId; label: string }>;
  onSelectPreset: (preset: StatsPeriodPreset) => void;
  onFromDateInput: (value: string) => void;
  onToDateInput: (value: string) => void;
  onCenterChange: (value: string) => void;
  onSelectTab: (tab: EstadisticasTab) => void;
}

export function EstadisticasFilterHeader(props: EstadisticasFilterHeaderProps) {
  return (
    <div class="shrink-0 border-b border-stone-200/90 bg-white px-5 py-4 shadow-2xs">
      <div class="mx-auto max-w-7xl space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 class="text-lg font-bold tracking-tight text-stone-950">Estadísticas</h1>
            <p class="text-xs text-stone-500">
              Inteligencia de negocio · comparativa automática frente al periodo anterior
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-1.5">
            <For each={PRESETS}>
              {(preset) => (
                <button
                  type="button"
                  onClick={() => props.onSelectPreset(preset.id)}
                  class={`cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                    props.activePreset === preset.id
                      ? "bg-[#111111] text-white shadow-2xs"
                      : "bg-stone-100 text-stone-700 hover:bg-stone-200"
                  }`}
                >
                  {preset.label}
                </button>
              )}
            </For>
          </div>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-3 border-t border-stone-100 pt-3">
          <div class="flex flex-wrap items-center gap-2">
            <label class="flex items-center gap-1.5 text-xs text-stone-600">
              <span class="font-medium">Desde</span>
              <input
                type="date"
                aria-label="Fecha desde"
                value={props.fromDate}
                onInput={(e) => props.onFromDateInput(e.currentTarget.value)}
                class="rounded-lg border border-stone-300 bg-stone-50/70 px-2.5 py-1 text-xs text-stone-900 focus:border-[#56ab29] focus:bg-white focus:outline-none"
              />
            </label>

            <label class="flex items-center gap-1.5 text-xs text-stone-600">
              <span class="font-medium">Hasta</span>
              <input
                type="date"
                aria-label="Fecha hasta"
                value={props.toDate}
                onInput={(e) => props.onToDateInput(e.currentTarget.value)}
                class="rounded-lg border border-stone-300 bg-stone-50/70 px-2.5 py-1 text-xs text-stone-900 focus:border-[#56ab29] focus:bg-white focus:outline-none"
              />
            </label>

            <select
              aria-label="Filtrar por centro"
              value={props.centerId}
              onChange={(e) => props.onCenterChange(e.currentTarget.value)}
              class="rounded-lg border border-stone-300 bg-stone-50/70 px-2.5 py-1 text-xs text-stone-900 focus:border-[#56ab29] focus:bg-white focus:outline-none"
            >
              <option value="" selected={props.centerId === ""}>
                Todos los centros
              </option>
              <For each={props.centers}>
                {(c) => (
                  <option value={c.id} selected={props.centerId === c.id}>
                    {c.label}
                  </option>
                )}
              </For>
            </select>
          </div>

          <div class="flex flex-wrap gap-1" role="tablist" aria-label="Secciones de estadísticas">
            <For each={TABS}>
              {(tab) => (
                <button
                  type="button"
                  role="tab"
                  aria-selected={props.activeTab === tab.id}
                  onClick={() => props.onSelectTab(tab.id)}
                  class={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    props.activeTab === tab.id
                      ? "bg-[#56ab29] text-white shadow-2xs"
                      : "text-stone-600 hover:bg-stone-100 hover:text-stone-900"
                  }`}
                >
                  {tab.label}
                </button>
              )}
            </For>
          </div>
        </div>
      </div>
    </div>
  );
}
