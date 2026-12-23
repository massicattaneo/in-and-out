import type {
  AdminBbvaEntry,
  AdminReconciliationOverviewResponse,
  SupplierInvoice,
} from "@in-and-out/domain";
import { For, Show } from "solid-js";
import { BBVA_TYPE_META, formatEuro } from "../../../components/trimestres/quarterUtils";
import {
  formatShortDate,
  MATCH_STATUS_META,
  type BbvaMatchFilter,
} from "./reconciliationPresentation";

export interface BbvaOutflowsPanelProps {
  entries: readonly AdminBbvaEntry[];
  totalEntriesCount: number;
  summary: AdminReconciliationOverviewResponse["summary"] | undefined;
  loading: boolean;
  busy: boolean;
  filter: BbvaMatchFilter;
  search: string;
  selectedBbvaIds: readonly string[];
  invoicesById: ReadonlyMap<string, SupplierInvoice>;
  onFilterChange: (filter: BbvaMatchFilter) => void;
  onSearchChange: (query: string) => void;
  onToggleSelect: (entryId: string) => void;
  onUnlinkPair: (bbvaId: string, invoiceId: string) => void;
  onMarkNotRequired: (entryId: string) => void;
  onRequireInvoice: (entryId: string) => void;
}

interface BbvaOutflowCardProps {
  entry: AdminBbvaEntry;
  selected: boolean;
  busy: boolean;
  invoicesById: ReadonlyMap<string, SupplierInvoice>;
  onToggleSelect: () => void;
  onUnlinkInvoice: (invoiceId: string) => void;
  onMarkNotRequired: () => void;
  onRequireInvoice: () => void;
}

function BbvaOutflowCard(props: BbvaOutflowCardProps) {
  const statusMeta = () => MATCH_STATUS_META[props.entry.invoiceMatchStatus];
  const typeMeta = () => BBVA_TYPE_META[props.entry.type];
  const linkedInvoices = () =>
    props.entry.linkedInvoiceIds
      .map((id) => ({ id, invoice: props.invoicesById.get(id) }))
      .filter((item) => Boolean(item.id));

  return (
    <div
      class={`rounded-xl border p-2.5 transition ${
        props.selected
          ? "border-[#56ab29] bg-[#56ab29]/5 ring-1 ring-[#56ab29]"
          : "border-stone-200 bg-white hover:border-stone-300"
      }`}
    >
      <div class="flex items-start gap-2.5">
        <input
          type="checkbox"
          aria-label={`Seleccionar movimiento BBVA ${props.entry.description}`}
          checked={props.selected}
          onChange={() => props.onToggleSelect()}
          class="mt-0.5 h-4 w-4 cursor-pointer rounded border-stone-300 text-[#56ab29] focus:ring-[#56ab29]"
        />
        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap items-center justify-between gap-1.5">
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="text-[11px] font-semibold text-stone-700">
                {formatShortDate(props.entry.date)}
              </span>
              <span
                class={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${statusMeta().badgeClass}`}
              >
                {statusMeta().label}
              </span>
              <span
                class={`rounded-md border px-1.5 py-0.5 text-[10px] font-medium ${typeMeta().badgeClass}`}
              >
                {typeMeta().label}
              </span>
            </div>
            <span class="text-xs font-bold text-stone-900 tabular-nums">
              {formatEuro(Math.abs(props.entry.amount))}
            </span>
          </div>

          <p class="mt-1 truncate text-xs font-medium text-stone-900">
            {props.entry.supplierName || props.entry.description}
          </p>
          <Show when={props.entry.supplierName}>
            <p class="truncate text-[11px] text-stone-400" title={props.entry.description}>
              {props.entry.description}
            </p>
          </Show>

          <Show when={props.entry.invoiceMatchStatus === "partial"}>
            <p class="mt-1 text-[11px] font-medium text-amber-700 tabular-nums">
              Cubierto {formatEuro(props.entry.linkedInvoicesTotalEur)} de{" "}
              {formatEuro(Math.abs(props.entry.amount))} (dif.{" "}
              {formatEuro(Math.abs(props.entry.amount) - props.entry.linkedInvoicesTotalEur)})
            </p>
          </Show>

          <Show when={linkedInvoices().length > 0}>
            <div class="mt-1.5 flex flex-wrap gap-1">
              <For each={linkedInvoices()}>
                {({ id, invoice }) => (
                  <span class="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-900">
                    <span>
                      {invoice
                        ? `${invoice.supplierName || invoice.fromName || "Factura"} · ${formatEuro(invoice.totalEur ?? 0)}`
                        : `Factura #${id.slice(-6)}`}
                    </span>
                    <button
                      type="button"
                      title="Desvincular factura"
                      disabled={props.busy}
                      onClick={() => props.onUnlinkInvoice(id)}
                      class="cursor-pointer font-bold text-rose-600 hover:text-rose-800"
                    >
                      ×
                    </button>
                  </span>
                )}
              </For>
            </div>
          </Show>

          <div class="mt-1.5 flex flex-wrap items-center gap-2">
            <Show when={props.entry.invoiceMatchStatus === "unmatched"}>
              <button
                type="button"
                disabled={props.busy}
                onClick={() => props.onMarkNotRequired()}
                class="cursor-pointer text-[10px] font-semibold text-stone-500 hover:text-stone-800 hover:underline"
              >
                Marcar "No requiere factura"
              </button>
            </Show>
            <Show
              when={
                props.entry.invoiceMatchStatus === "not_required" && props.entry.invoiceNotRequired
              }
            >
              <button
                type="button"
                disabled={props.busy}
                onClick={() => props.onRequireInvoice()}
                class="cursor-pointer text-[10px] font-semibold text-indigo-600 hover:underline"
              >
                Volver a exigir factura
              </button>
            </Show>
          </div>
        </div>
      </div>
    </div>
  );
}

export function BbvaOutflowsPanel(props: BbvaOutflowsPanelProps) {
  const filterPills = () =>
    [
      { id: "unmatched", label: "Sin factura", count: props.summary?.unmatchedCount ?? 0 },
      { id: "partial", label: "Parciales", count: props.summary?.partialCount ?? 0 },
      { id: "matched", label: "Cuadradas", count: props.summary?.matchedCount ?? 0 },
      { id: "not_required", label: "No requiere", count: props.summary?.notRequiredCount ?? 0 },
      { id: "all", label: "Todas", count: props.totalEntriesCount },
    ] as const;

  return (
    <section class="flex flex-col rounded-2xl border border-stone-200 bg-white p-4 shadow-xs lg:col-span-6">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 class="text-sm font-bold text-stone-900">Salidas BBVA</h2>
          <p class="text-[11px] text-stone-500">
            Selecciona uno o varios pagos para cruzarlos con facturas de la derecha.
          </p>
        </div>
        <span class="text-xs font-semibold text-stone-500 tabular-nums">
          {props.entries.length} movimientos
        </span>
      </div>

      <div class="mt-3 flex flex-wrap gap-1">
        <For each={filterPills()}>
          {(pill) => (
            <button
              type="button"
              onClick={() => props.onFilterChange(pill.id)}
              class={`cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                props.filter === pill.id
                  ? "bg-stone-900 text-white"
                  : "bg-stone-100 text-stone-600 hover:bg-stone-200"
              }`}
            >
              {pill.label} ({pill.count})
            </button>
          )}
        </For>
      </div>

      <input
        type="search"
        aria-label="Buscar salidas BBVA"
        placeholder="Buscar proveedor, concepto o importe..."
        value={props.search}
        onInput={(e) => props.onSearchChange(e.currentTarget.value)}
        class="mt-2.5 w-full rounded-xl border border-stone-200 bg-stone-50/70 px-3 py-1.5 text-xs text-stone-900 placeholder:text-stone-400 focus:border-[#56ab29] focus:bg-white focus:outline-none"
      />

      <div class="mt-3 max-h-[620px] space-y-2 overflow-y-auto pr-1">
        <Show
          when={!props.loading}
          fallback={
            <p class="py-10 text-center text-xs text-stone-400">Cargando movimientos BBVA...</p>
          }
        >
          <Show
            when={props.entries.length > 0}
            fallback={
              <p class="rounded-xl border border-dashed border-stone-200 py-8 text-center text-xs text-stone-400">
                No hay movimientos BBVA en esta vista.
              </p>
            }
          >
            <For each={props.entries}>
              {(entry) => (
                <BbvaOutflowCard
                  entry={entry}
                  selected={props.selectedBbvaIds.includes(entry.id)}
                  busy={props.busy}
                  invoicesById={props.invoicesById}
                  onToggleSelect={() => props.onToggleSelect(entry.id)}
                  onUnlinkInvoice={(invoiceId) => props.onUnlinkPair(entry.id, invoiceId)}
                  onMarkNotRequired={() => props.onMarkNotRequired(entry.id)}
                  onRequireInvoice={() => props.onRequireInvoice(entry.id)}
                />
              )}
            </For>
          </Show>
        </Show>
      </div>
    </section>
  );
}
