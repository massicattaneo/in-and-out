import {
  BBVA_DEFAULT_EXPENSE_TYPES,
  type AdminBbvaEntry,
  type BbvaEntryType,
} from "@in-and-out/domain";
import { createEffect, createMemo, createSignal, For, Show } from "solid-js";
import { BBVA_TYPE_META, formatEuro, formatLongDateEs } from "./quarterUtils";

export interface BbvaExpensesPanelProps {
  entries: readonly AdminBbvaEntry[];
  loading: boolean;
  error: string | null;
  periodLabel: string;
  fromMs: number;
  toMs: number;
  apiBaseUrl: string;
  getBearerToken: () => string | null;
}

export function BbvaExpensesPanel(props: BbvaExpensesPanelProps) {
  const [searchText, setSearchText] = createSignal("");
  const [selectedTypes, setSelectedTypes] = createSignal<BbvaEntryType[]>([]);
  const [checkedIds, setCheckedIds] = createSignal<string[]>([]);
  const [exporting, setExporting] = createSignal(false);
  const [exportError, setExportError] = createSignal<string | null>(null);

  const negativeEntries = createMemo(() => props.entries.filter((item) => item.amount < 0));

  const availableTypes = createMemo<BbvaEntryType[]>(() => {
    const seen = new Set<BbvaEntryType>();
    for (const item of negativeEntries()) {
      seen.add(item.type);
    }
    return Array.from(seen);
  });

  createEffect(() => {
    const available = availableTypes();
    const defaults = BBVA_DEFAULT_EXPENSE_TYPES.filter((type) => available.includes(type));
    setSelectedTypes(defaults.length > 0 ? defaults : available);
  });

  const entriesBySelectedTypes = createMemo(() => {
    const types = selectedTypes();
    return negativeEntries().filter((item) => types.includes(item.type));
  });

  const filteredEntries = createMemo(() => {
    const q = searchText().trim().toLowerCase();
    const base = entriesBySelectedTypes();
    if (!q) return base;
    return base.filter(
      (item) =>
        item.description.toLowerCase().includes(q) ||
        item.amount.toString().includes(q) ||
        BBVA_TYPE_META[item.type].label.toLowerCase().includes(q),
    );
  });

  const filteredTotalEur = createMemo(() => {
    let sum = 0;
    for (const item of filteredEntries()) {
      sum -= item.amount;
    }
    return sum;
  });

  const toggleType = (type: BbvaEntryType) => {
    setSelectedTypes((prev) =>
      prev.includes(type) ? prev.filter((t) => t !== type) : [...prev, type],
    );
  };

  const toggleChecked = (id: string) => {
    setCheckedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const handleExportXlsx = async () => {
    if (exporting() || props.entries.length === 0) return;
    setExporting(true);
    setExportError(null);
    try {
      const token = props.getBearerToken();
      const response = await fetch(`${props.apiBaseUrl}/api/admin/finance/bbva-export`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          fromMs: props.fromMs,
          toMs: props.toMs,
          checkedIds: checkedIds(),
          periodLabel: props.periodLabel,
        }),
      });

      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(data?.error ?? "No se pudo exportar el archivo XLSX.");
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `Gastos BBVA In&Out ${props.periodLabel}.xlsx`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 500);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : "Error al exportar XLSX.");
    } finally {
      setExporting(false);
    }
  };

  return (
    <section class="flex flex-col rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 class="text-base font-semibold text-stone-900">Gastos BBVA</h2>
          <p class="text-xs text-stone-500">
            Revisa y marca los gastos conciliados antes de descargar el Excel.
          </p>
        </div>

        <button
          type="button"
          disabled={exporting() || props.entries.length === 0}
          onClick={() => void handleExportXlsx()}
          class="cursor-pointer rounded-xl bg-stone-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-stone-800 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {exporting() ? "Generando XLSX..." : "Descargar XLSX"}
        </button>
      </div>

      <Show when={exportError()}>
        {(msg) => (
          <p
            role="alert"
            class="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
          >
            {msg()}
          </p>
        )}
      </Show>

      <div class="mt-3 flex flex-col gap-2.5">
        <input
          type="search"
          aria-label="Filtrar gastos BBVA"
          placeholder="Filtrar por descripción, importe o tipo..."
          value={searchText()}
          onInput={(e) => setSearchText(e.currentTarget.value)}
          class="w-full rounded-xl border border-stone-200 bg-stone-50/70 px-3 py-2 text-xs text-stone-900 placeholder:text-stone-400 focus:border-[#56ab29] focus:bg-white focus:outline-none"
        />

        <Show when={availableTypes().length > 0}>
          <div class="flex flex-wrap gap-1.5" role="group" aria-label="Tipologías BBVA">
            <For each={availableTypes()}>
              {(type) => {
                const active = () => selectedTypes().includes(type);
                const meta = () => BBVA_TYPE_META[type];
                return (
                  <button
                    type="button"
                    aria-pressed={active()}
                    onClick={() => toggleType(type)}
                    class={`cursor-pointer rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                      active()
                        ? "border-stone-900 bg-stone-900 text-white"
                        : "border-stone-200 bg-white text-stone-600 hover:bg-stone-50"
                    }`}
                  >
                    {meta().label}
                  </button>
                );
              }}
            </For>
          </div>
        </Show>
      </div>

      <div class="mt-3 flex flex-wrap items-center justify-between gap-2 border-y border-stone-200 py-2 text-xs">
        <div class="font-semibold text-stone-900">
          Total filtrado: <span class="text-[#3d7c1c]">{formatEuro(filteredTotalEur())}</span>
        </div>
        <div class="flex items-center gap-3 text-stone-500">
          <span>
            {filteredEntries().length}/{entriesBySelectedTypes().length} movimientos
          </span>
          <Show when={checkedIds().length > 0}>
            <span class="rounded-full bg-[#56ab29]/15 px-2 py-0.5 font-semibold text-[#3d7c1c]">
              Marcados: {checkedIds().length}
            </span>
          </Show>
        </div>
      </div>

      <Show when={props.error}>
        {(msg) => (
          <p
            role="alert"
            class="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
          >
            {msg()}
          </p>
        )}
      </Show>

      <div class="mt-2 max-h-[540px] divide-y divide-stone-100 overflow-y-auto pr-1">
        <Show
          when={!props.loading}
          fallback={
            <div class="py-10 text-center text-xs text-stone-400">
              Cargando movimientos BBVA...
            </div>
          }
        >
          <Show
            when={filteredEntries().length > 0}
            fallback={
              <div class="py-10 text-center text-xs text-stone-400">
                No hay gastos BBVA que coincidan con los filtros en este periodo.
              </div>
            }
          >
            <For each={filteredEntries()}>
              {(entry) => {
                const isChecked = () => checkedIds().includes(entry.id);
                const meta = () => BBVA_TYPE_META[entry.type];
                return (
                  <label
                    class={`flex cursor-pointer items-start gap-3 rounded-lg px-2 py-2.5 transition hover:bg-stone-50 ${
                      isChecked() ? "bg-[#56ab29]/5" : ""
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isChecked()}
                      onChange={() => toggleChecked(entry.id)}
                      class="mt-0.5 h-4 w-4 rounded border-stone-300 text-[#56ab29] focus:ring-[#56ab29]"
                    />
                    <div class="min-w-0 flex-1">
                      <div class="flex flex-wrap items-center justify-between gap-2">
                        <div class="flex items-center gap-2">
                          <span class="text-xs font-medium text-stone-700">
                            {formatLongDateEs(entry.date)}
                          </span>
                          <span
                            class={`rounded-md border px-1.5 py-0.5 text-[10px] font-medium ${meta().badgeClass}`}
                          >
                            {meta().label}
                          </span>
                        </div>
                        <span class="text-xs font-semibold text-stone-900 tabular-nums">
                          {formatEuro(entry.amount)}
                        </span>
                      </div>
                      <p class="mt-1 truncate text-xs text-stone-500" title={entry.description}>
                        {entry.description}
                      </p>
                    </div>
                  </label>
                );
              }}
            </For>
          </Show>
        </Show>
      </div>
    </section>
  );
}
