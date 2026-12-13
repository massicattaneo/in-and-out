import type { AdminApiClient } from "@in-and-out/api-client";
import type { AdminStatisticsOverviewResponse, LegacyCenterId } from "@in-and-out/domain";
import { useSearchParams } from "@solidjs/router";
import { createEffect, createMemo, createSignal, For, Show } from "solid-js";
import { ClientPortfolioTab } from "../components/clientes/ClientPortfolioTab";
import { NewslettersTab } from "../components/clientes/NewslettersTab";
import { ClientsRetentionTab } from "../components/estadisticas/ClientsRetentionTab";
import {
  getPresetDateRange,
  type StatsPeriodPreset,
} from "../components/estadisticas/statsFormatters";

export interface ClientesPageProps {
  adminClient: AdminApiClient;
}

type ClientesTabId = "estadisticas" | "cartera" | "newsletters";

const TABS: ReadonlyArray<{ id: ClientesTabId; label: string }> = [
  { id: "estadisticas", label: "Fidelización" },
  { id: "cartera", label: "Cartera y Stats" },
  { id: "newsletters", label: "Newsletters" },
];

const PRESETS: ReadonlyArray<{ id: StatsPeriodPreset; label: string }> = [
  { id: "thisMonth", label: "Este mes" },
  { id: "prevMonth", label: "Mes anterior" },
  { id: "thisQuarter", label: "Este trimestre" },
  { id: "prevQuarter", label: "Trimestre anterior" },
  { id: "thisYear", label: "Este año" },
  { id: "lastYear", label: "Año pasado" },
];

const VALID_PRESETS = new Set<StatsPeriodPreset>(PRESETS.map((p) => p.id));
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function readStringParam(value: string | string[] | undefined): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value[0] ?? "";
  return "";
}

export function ClientesPage(props: ClientesPageProps) {
  const [searchParams, setSearchParams] = useSearchParams<{
    tab?: string;
    preset?: string;
    from?: string;
    to?: string;
    center?: string;
  }>();

  const defaultRange = getPresetDateRange("thisMonth");

  const activeTab = (): ClientesTabId => {
    const raw = readStringParam(searchParams.tab);
    if (raw === "cartera" || raw === "newsletters") return raw;
    return "estadisticas";
  };

  const resolvedPeriod = createMemo(() => {
    const rawPreset = readStringParam(searchParams.preset) as StatsPeriodPreset;
    const rawFrom = readStringParam(searchParams.from);
    const rawTo = readStringParam(searchParams.to);
    const hasValidPreset = VALID_PRESETS.has(rawPreset);
    const hasValidFrom = ISO_DATE_RE.test(rawFrom);
    const hasValidTo = ISO_DATE_RE.test(rawTo);

    if (hasValidFrom && hasValidTo) {
      if (hasValidPreset) {
        const expected = getPresetDateRange(rawPreset);
        if (expected.fromDate === rawFrom && expected.toDate === rawTo) {
          return {
            preset: rawPreset as StatsPeriodPreset | "custom",
            fromDate: rawFrom,
            toDate: rawTo,
          };
        }
      }
      return { preset: "custom" as StatsPeriodPreset | "custom", fromDate: rawFrom, toDate: rawTo };
    }

    if (hasValidPreset) {
      const range = getPresetDateRange(rawPreset);
      return {
        preset: rawPreset as StatsPeriodPreset | "custom",
        fromDate: range.fromDate,
        toDate: range.toDate,
      };
    }

    return {
      preset: "thisMonth" as StatsPeriodPreset | "custom",
      fromDate: hasValidFrom ? rawFrom : defaultRange.fromDate,
      toDate: hasValidTo ? rawTo : defaultRange.toDate,
    };
  });

  const activePreset = () => resolvedPeriod().preset;
  const fromDate = () => resolvedPeriod().fromDate;
  const toDate = () => resolvedPeriod().toDate;
  const centerId = (): LegacyCenterId | "" =>
    readStringParam(searchParams.center) as LegacyCenterId | "";

  const [overview, setOverview] = createSignal<AdminStatisticsOverviewResponse | null>(null);
  const [loadingOverview, setLoadingOverview] = createSignal(true);
  const [overviewError, setOverviewError] = createSignal<string | null>(null);
  let centerSelectRef: HTMLSelectElement | undefined;

  // Keep <select> visually synced with ?center= when options re-render after overview() loads.
  createEffect(() => {
    const selected = centerId();
    void overview();
    if (centerSelectRef) {
      centerSelectRef.value = selected;
    }
  });

  let overviewSeq = 0;

  createEffect(() => {
    const from = fromDate();
    const to = toDate();
    const center = centerId();
    const seq = ++overviewSeq;

    setLoadingOverview(true);
    setOverviewError(null);

    void props.adminClient.statistics.overview
      .query({
        fromDate: from,
        toDate: to,
        ...(center ? { centerId: center } : {}),
      })
      .then((res) => {
        if (seq !== overviewSeq) return;
        setOverview(res);
      })
      .catch((err) => {
        if (seq !== overviewSeq) return;
        setOverviewError(
          err instanceof Error
            ? err.message
            : "No se pudieron cargar las estadísticas de clientas.",
        );
      })
      .finally(() => {
        if (seq === overviewSeq) setLoadingOverview(false);
      });
  });

  const handlePresetClick = (preset: StatsPeriodPreset) => {
    const range = getPresetDateRange(preset);
    setSearchParams({
      preset,
      from: range.fromDate,
      to: range.toDate,
    });
  };

  const centerOptions = createMemo(() =>
    (overview()?.filters.centers ?? [])
      .filter((c) => c.isPhysical)
      .map((c) => ({
        id: c.id,
        index: c.index,
        label: c.label,
      })),
  );

  return (
    <section aria-label="Clientes" class="h-full overflow-y-auto bg-[#eeeeee] p-4 md:p-6">
      <div class="mx-auto flex w-full max-w-6xl flex-col gap-5">
        {/* Header + Tabs */}
        <div class="rounded-2xl border border-stone-200/90 bg-white p-5 shadow-xs">
          <div class="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <h1 class="text-lg font-semibold tracking-tight text-stone-900">Clientes</h1>
              <p class="mt-0.5 text-xs text-stone-500">
                Fidelización, segmentación de cartera y envío de campañas de newsletter.
              </p>
            </div>

            <div
              role="tablist"
              aria-label="Secciones de clientes"
              class="flex flex-wrap gap-1 rounded-xl bg-stone-100 p-1"
            >
              <For each={TABS}>
                {(tab) => {
                  const selected = () => activeTab() === tab.id;
                  return (
                    <button
                      type="button"
                      role="tab"
                      aria-selected={selected()}
                      onClick={() => setSearchParams({ tab: tab.id })}
                      class={
                        selected()
                          ? "cursor-pointer rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-stone-950 shadow-xs transition"
                          : "cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium text-stone-600 transition hover:text-stone-900"
                      }
                    >
                      {tab.label}
                    </button>
                  );
                }}
              </For>
            </div>
          </div>

          {/* Period & Center filters (only on Estadísticas tab) */}
          <Show when={activeTab() === "estadisticas"}>
            <div class="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-stone-100 pt-4">
              <div class="flex flex-wrap items-center gap-1.5">
                <For each={PRESETS}>
                  {(preset) => (
                    <button
                      type="button"
                      onClick={() => handlePresetClick(preset.id)}
                      class={
                        activePreset() === preset.id
                          ? "cursor-pointer rounded-lg bg-stone-900 px-2.5 py-1 text-xs font-semibold text-white"
                          : "cursor-pointer rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-50"
                      }
                    >
                      {preset.label}
                    </button>
                  )}
                </For>
              </div>

              <div class="flex flex-wrap items-center gap-2">
                <input
                  type="date"
                  aria-label="Desde"
                  value={fromDate()}
                  onInput={(e) => setSearchParams({ preset: undefined, from: e.currentTarget.value })}
                  class="rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs text-stone-800"
                />
                <span class="text-xs text-stone-400">→</span>
                <input
                  type="date"
                  aria-label="Hasta"
                  value={toDate()}
                  onInput={(e) => setSearchParams({ preset: undefined, to: e.currentTarget.value })}
                  class="rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs text-stone-800"
                />
                <select
                  ref={centerSelectRef}
                  aria-label="Filtrar por centro"
                  value={centerId()}
                  onChange={(e) =>
                    setSearchParams({ center: e.currentTarget.value || undefined })
                  }
                  class="rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs text-stone-800"
                >
                  <option value="" selected={centerId() === ""}>
                    Todos los centros
                  </option>
                  <For each={overview()?.filters.centers ?? []}>
                    {(c) => (
                      <option value={c.id} selected={centerId() === c.id}>
                        {c.label}
                      </option>
                    )}
                  </For>
                </select>
              </div>
            </div>
          </Show>
        </div>

        {/* Tab content */}
        <Show when={activeTab() === "estadisticas"}>
          <Show when={overviewError()}>
            <div class="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {overviewError()}
            </div>
          </Show>
          <Show
            when={!loadingOverview() || overview() !== null}
            fallback={
              <div class="rounded-2xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-500">
                Cargando estadísticas de clientas...
              </div>
            }
          >
            <Show when={overview()}>
              {(data) => <ClientsRetentionTab data={data()} />}
            </Show>
          </Show>
        </Show>

        <Show when={activeTab() === "cartera"}>
          <ClientPortfolioTab adminClient={props.adminClient} centers={centerOptions()} />
        </Show>

        <Show when={activeTab() === "newsletters"}>
          <NewslettersTab adminClient={props.adminClient} centers={centerOptions()} />
        </Show>
      </div>
    </section>
  );
}
