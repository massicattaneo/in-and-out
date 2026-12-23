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

interface ResolvedClientPeriod {
  preset: StatsPeriodPreset | "custom";
  fromDate: string;
  toDate: string;
}

function resolveClientPeriod(
  params: {
    preset?: string | string[];
    from?: string | string[];
    to?: string | string[];
  },
  defaultRange: { fromDate: string; toDate: string },
): ResolvedClientPeriod {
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

interface ClientesPeriodFilterBarProps {
  activePreset: StatsPeriodPreset | "custom";
  fromDate: string;
  toDate: string;
  centerId: LegacyCenterId | "";
  centers: ReadonlyArray<{ id: LegacyCenterId; label: string }>;
  onSelectPreset: (preset: StatsPeriodPreset) => void;
  onFromDateInput: (value: string) => void;
  onToDateInput: (value: string) => void;
  onCenterChange: (value: string) => void;
}

function ClientesPeriodFilterBar(props: ClientesPeriodFilterBarProps) {
  let centerSelectRef: HTMLSelectElement | undefined;

  // Keep <select> visually synced with ?center= when options re-render after overview() loads.
  createEffect(() => {
    const selected = props.centerId;
    void props.centers;
    if (centerSelectRef) {
      centerSelectRef.value = selected;
    }
  });

  return (
    <div class="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-stone-100 pt-4">
      <div class="flex flex-wrap items-center gap-1.5">
        <For each={PRESETS}>
          {(preset) => (
            <button
              type="button"
              onClick={() => props.onSelectPreset(preset.id)}
              class={
                props.activePreset === preset.id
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
          value={props.fromDate}
          onInput={(e) => props.onFromDateInput(e.currentTarget.value)}
          class="rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs text-stone-800"
        />
        <span class="text-xs text-stone-400">→</span>
        <input
          type="date"
          aria-label="Hasta"
          value={props.toDate}
          onInput={(e) => props.onToDateInput(e.currentTarget.value)}
          class="rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs text-stone-800"
        />
        <select
          ref={centerSelectRef}
          aria-label="Filtrar por centro"
          value={props.centerId}
          onChange={(e) => props.onCenterChange(e.currentTarget.value)}
          class="rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs text-stone-800"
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
    </div>
  );
}

function ClientesTabBar(props: {
  activeTab: ClientesTabId;
  onSelectTab: (tab: ClientesTabId) => void;
}) {
  return (
    <div
      role="tablist"
      aria-label="Secciones de clientes"
      class="flex flex-wrap gap-1 rounded-xl bg-stone-100 p-1"
    >
      <For each={TABS}>
        {(tab) => {
          const selected = () => props.activeTab === tab.id;
          return (
            <button
              type="button"
              role="tab"
              aria-selected={selected()}
              onClick={() => props.onSelectTab(tab.id)}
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
  );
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

  const resolvedPeriod = createMemo(() =>
    resolveClientPeriod(
      { preset: searchParams.preset, from: searchParams.from, to: searchParams.to },
      defaultRange,
    ),
  );

  const activePreset = () => resolvedPeriod().preset;
  const fromDate = () => resolvedPeriod().fromDate;
  const toDate = () => resolvedPeriod().toDate;
  const centerId = (): LegacyCenterId | "" =>
    readStringParam(searchParams.center) as LegacyCenterId | "";

  const [overview, setOverview] = createSignal<AdminStatisticsOverviewResponse | null>(null);
  const [loadingOverview, setLoadingOverview] = createSignal(true);
  const [overviewError, setOverviewError] = createSignal<string | null>(null);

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

            <ClientesTabBar
              activeTab={activeTab()}
              onSelectTab={(tab) => setSearchParams({ tab })}
            />
          </div>

          {/* Period & Center filters (only on Estadísticas tab) */}
          <Show when={activeTab() === "estadisticas"}>
            <ClientesPeriodFilterBar
              activePreset={activePreset()}
              fromDate={fromDate()}
              toDate={toDate()}
              centerId={centerId()}
              centers={overview()?.filters.centers ?? []}
              onSelectPreset={handlePresetClick}
              onFromDateInput={(from) => setSearchParams({ preset: undefined, from })}
              onToDateInput={(to) => setSearchParams({ preset: undefined, to })}
              onCenterChange={(center) => setSearchParams({ center: center || undefined })}
            />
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
            <Show when={overview()}>{(data) => <ClientsRetentionTab data={data()} />}</Show>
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
