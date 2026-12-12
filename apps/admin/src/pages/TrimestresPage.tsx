import type { AdminApiClient } from "@in-and-out/api-client";
import type { AdminBbvaEntry } from "@in-and-out/domain";
import { createEffect, createMemo, createSignal, For, Match, Show, Switch } from "solid-js";
import { BbvaExpensesPanel } from "../components/trimestres/BbvaExpensesPanel";
import { BbvaUploadTab } from "../components/trimestres/BbvaUploadTab";
import { BenefitsTab } from "../components/trimestres/BenefitsTab";
import { QuarterBillsTab } from "../components/trimestres/QuarterBillsTab";
import { QuarterCompareTab } from "../components/trimestres/QuarterCompareTab";
import { QuarterSelectorBar } from "../components/trimestres/QuarterSelectorBar";
import {
  buildQuarterOptions,
  computePeriodBounds,
  getDefaultQuarterOption,
} from "../components/trimestres/quarterUtils";

type TrimestresTabId = "extractos" | "facturas" | "beneficios" | "compara";

const TABS: ReadonlyArray<{ id: TrimestresTabId; label: string }> = [
  { id: "extractos", label: "Extractos BBVA" },
  { id: "facturas", label: "Facturas" },
  { id: "beneficios", label: "Beneficios" },
  { id: "compara", label: "Compara" },
];

export interface TrimestresPageProps {
  adminClient: AdminApiClient;
  apiBaseUrl: string;
  getBearerToken: () => string | null;
}

export function TrimestresPage(props: TrimestresPageProps) {
  const quarterOptions = buildQuarterOptions(12);
  const defaultQuarter = getDefaultQuarterOption(quarterOptions);

  const [selectedIds, setSelectedIds] = createSignal<string[]>([defaultQuarter.id]);
  const [activeTab, setActiveTab] = createSignal<TrimestresTabId>("extractos");
  const [refreshNonce, setRefreshNonce] = createSignal(0);

  const [bbvaEntries, setBbvaEntries] = createSignal<AdminBbvaEntry[]>([]);
  const [loadingBbva, setLoadingBbva] = createSignal(true);
  const [bbvaError, setBbvaError] = createSignal<string | null>(null);

  const selectedQuarters = createMemo(() =>
    quarterOptions.filter((q) => selectedIds().includes(q.id)),
  );

  const period = createMemo(
    () =>
      computePeriodBounds(selectedQuarters()) ?? {
        fromMs: defaultQuarter.fromMs,
        toMs: defaultQuarter.toMs,
        periodLabel: defaultQuarter.label,
      },
  );

  const handleToggleQuarter = (quarterId: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(quarterId)) {
        if (prev.length === 1) return prev; // Keep at least one quarter selected
        return prev.filter((id) => id !== quarterId);
      }
      return [...prev, quarterId];
    });
  };

  const handleSelectSingle = (quarterId: string) => {
    setSelectedIds([quarterId]);
  };

  createEffect(() => {
    const { fromMs, toMs } = period();
    void refreshNonce();
    let cancelled = false;

    setLoadingBbva(true);
    setBbvaError(null);

    void props.adminClient.finance.bbvaList
      .query({ fromMs, toMs })
      .then((res) => {
        if (cancelled) return;
        setBbvaEntries(res.items);
      })
      .catch((err) => {
        if (cancelled) return;
        setBbvaError(
          err instanceof Error ? err.message : "No se pudieron cargar los movimientos BBVA.",
        );
      })
      .finally(() => {
        if (!cancelled) setLoadingBbva(false);
      });

    return () => {
      cancelled = true;
    };
  });

  return (
    <div class="flex h-full flex-col overflow-hidden bg-[#eeeeee]">
      {/* Sticky Header & Global Quarter Filter Bar */}
      <div class="shrink-0 border-b border-stone-200/90 bg-white px-5 py-4 shadow-2xs">
        <div class="mx-auto max-w-7xl space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 class="text-lg font-bold tracking-tight text-stone-950">Trimestres y BBVA</h1>
              <p class="text-xs text-stone-500">
                Selecciona uno o varios trimestres para revisar gastos BBVA, IVA y beneficios
              </p>
            </div>

            <div class="flex flex-wrap items-center gap-2">
              <Show when={period().periodLabel}>
                <span class="rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1 text-xs font-medium text-stone-700">
                  {period().periodLabel}
                </span>
              </Show>
              <span
                class={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                  selectedIds().length === 1
                    ? "bg-[#56ab29]/15 text-[#3d7c1c]"
                    : "bg-amber-50 text-amber-800"
                }`}
              >
                {selectedIds().length === 1
                  ? "1 trimestre · Emisión habilitada"
                  : `${selectedIds().length} trimestres · Modo consulta`}
              </span>
            </div>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-3 border-t border-stone-100 pt-3">
            <QuarterSelectorBar
              options={quarterOptions}
              selectedIds={selectedIds()}
              onToggleQuarter={handleToggleQuarter}
              onSelectSingle={handleSelectSingle}
            />

            <div class="flex flex-wrap gap-1" role="tablist" aria-label="Secciones de trimestres">
              <For each={TABS}>
                {(tab) => {
                  const active = () => activeTab() === tab.id;
                  return (
                    <button
                      type="button"
                      role="tab"
                      aria-selected={active()}
                      onClick={() => setActiveTab(tab.id)}
                      class={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                        active()
                          ? "bg-[#56ab29] text-white shadow-2xs"
                          : "text-stone-600 hover:bg-stone-100 hover:text-stone-900"
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                }}
              </For>
            </div>
          </div>
        </div>
      </div>

      {/* Main Scrollable Content */}
      <div class="min-h-0 flex-1 overflow-y-auto p-5">
        <div class="mx-auto max-w-7xl space-y-5">
          <div class="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div class="lg:col-span-7">
              <BbvaExpensesPanel
                entries={bbvaEntries()}
                loading={loadingBbva()}
                error={bbvaError()}
                periodLabel={period().periodLabel}
                fromMs={period().fromMs}
                toMs={period().toMs}
                apiBaseUrl={props.apiBaseUrl}
                getBearerToken={props.getBearerToken}
              />
            </div>

            <div class="lg:col-span-5">
              <section class="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
                <Switch>
                  <Match when={activeTab() === "extractos"}>
                    <BbvaUploadTab
                      apiBaseUrl={props.apiBaseUrl}
                      getBearerToken={props.getBearerToken}
                      onUploaded={() => setRefreshNonce((n) => n + 1)}
                    />
                  </Match>
                  <Match when={activeTab() === "facturas"}>
                    <QuarterBillsTab
                      adminClient={props.adminClient}
                      apiBaseUrl={props.apiBaseUrl}
                      getBearerToken={props.getBearerToken}
                      fromMs={period().fromMs}
                      toMs={period().toMs}
                      periodLabel={period().periodLabel}
                      canEmit={selectedIds().length === 1}
                      refreshNonce={refreshNonce()}
                      onBillsUpdated={() => setRefreshNonce((n) => n + 1)}
                    />
                  </Match>
                  <Match when={activeTab() === "beneficios"}>
                    <BenefitsTab
                      adminClient={props.adminClient}
                      fromMs={period().fromMs}
                      toMs={period().toMs}
                      refreshNonce={refreshNonce()}
                    />
                  </Match>
                  <Match when={activeTab() === "compara"}>
                    <QuarterCompareTab
                      adminClient={props.adminClient}
                      refreshNonce={refreshNonce()}
                    />
                  </Match>
                </Switch>
              </section>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
