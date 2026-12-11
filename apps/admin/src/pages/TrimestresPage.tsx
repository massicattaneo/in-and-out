import type { AdminApiClient } from "@in-and-out/api-client";
import type { AdminBbvaEntry } from "@in-and-out/domain";
import { createEffect, createMemo, createSignal, For, Match, Switch } from "solid-js";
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
    <div class="space-y-4">
      <QuarterSelectorBar
        options={quarterOptions}
        selectedIds={selectedIds()}
        periodLabel={period().periodLabel}
        onToggleQuarter={handleToggleQuarter}
        onSelectSingle={handleSelectSingle}
      />

      <div class="grid grid-cols-1 gap-4 lg:grid-cols-12">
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
          <section class="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
            <div
              class="flex flex-wrap gap-1 border-b border-stone-200 pb-3"
              role="tablist"
              aria-label="Secciones de trimestres"
            >
              <For each={TABS}>
                {(tab) => {
                  const active = () => activeTab() === tab.id;
                  return (
                    <button
                      type="button"
                      role="tab"
                      aria-selected={active()}
                      onClick={() => setActiveTab(tab.id)}
                      class={`cursor-pointer rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                        active()
                          ? "bg-stone-900 text-white"
                          : "bg-stone-100 text-stone-600 hover:bg-stone-200 hover:text-stone-900"
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                }}
              </For>
            </div>

            <div class="mt-4">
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
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
