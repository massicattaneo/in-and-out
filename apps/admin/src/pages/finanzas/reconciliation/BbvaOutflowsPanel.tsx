import type { AdminBbvaEntry, SupplierInvoice } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import { formatEuro } from "../../../components/trimestres/quarterUtils";
import {
  formatShortDate,
  isBbvaPending,
  MATCH_STATUS_META,
  type BbvaMatchFilter,
} from "./reconciliationPresentation";
import { formatRequestBadgeLabel } from "../suppliers/supplierPresentation";

export interface BbvaOutflowsPanelProps {
  entries: readonly AdminBbvaEntry[];
  pendingCount: number;
  reconciledCount: number;
  totalCount: number;
  loading: boolean;
  busy: boolean;
  filter: BbvaMatchFilter;
  search: string;
  selectedBbvaIds: readonly string[];
  invoicesById: ReadonlyMap<string, SupplierInvoice>;
  onFilterChange: (filter: BbvaMatchFilter) => void;
  onSearchChange: (query: string) => void;
  onFocusSingle: (entryId: string) => void;
  onToggleSelect: (entryId: string) => void;
  onUnlinkPair: (bbvaId: string, invoiceId: string) => void;
  onMarkNotRequired: (entryId: string) => void;
  onRequireInvoice: (entryId: string) => void;
  onAcceptDifference: (entryId: string) => void;
  onRevertDifference: (entryId: string) => void;
  onRequestInvoice: (entryId: string) => void;
}

interface BbvaOutflowCardProps {
  entry: AdminBbvaEntry;
  selected: boolean;
  busy: boolean;
  invoicesById: ReadonlyMap<string, SupplierInvoice>;
  onFocusSingle: () => void;
  onToggleSelect: () => void;
  onUnlinkInvoice: (invoiceId: string) => void;
  onMarkNotRequired: () => void;
  onRequireInvoice: () => void;
  onAcceptDifference: () => void;
  onRevertDifference: () => void;
  onRequestInvoice: () => void;
}

function BbvaDifferenceStatus(props: {
  entry: AdminBbvaEntry;
  busy: boolean;
  onAcceptDifference: () => void;
  onRevertDifference: () => void;
}) {
  const diffEur = () => Math.abs(props.entry.amount) - props.entry.linkedInvoicesTotalEur;

  return (
    <>
      <Show when={props.entry.invoiceMatchStatus === "partial"}>
        <div class="mt-1.5 flex flex-wrap items-center justify-between gap-2">
          <p class="text-[11px] font-medium text-amber-700 tabular-nums">
            Cubierto {formatEuro(props.entry.linkedInvoicesTotalEur)} · dif. {formatEuro(diffEur())}
          </p>
          <button
            type="button"
            disabled={props.busy}
            onClick={(e) => {
              e.stopPropagation();
              props.onAcceptDifference();
            }}
            class="cursor-pointer rounded-lg border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 transition hover:bg-[#56ab29] hover:text-white disabled:opacity-50"
          >
            Aceptar diferencia
          </button>
        </div>
      </Show>

      <Show
        when={
          props.entry.invoiceMatchStatus === "matched" && props.entry.invoiceDifferenceAccepted
        }
      >
        <div class="mt-1 flex flex-wrap items-center gap-2 text-[10px] text-stone-500">
          <span>Diferencia aceptada ({formatEuro(diffEur())})</span>
          <button
            type="button"
            disabled={props.busy}
            onClick={(e) => {
              e.stopPropagation();
              props.onRevertDifference();
            }}
            class="cursor-pointer font-semibold text-indigo-600 hover:underline disabled:opacity-50"
          >
            Revertir
          </button>
        </div>
      </Show>
    </>
  );
}

function BbvaOutflowCard(props: BbvaOutflowCardProps) {
  const statusMeta = () => MATCH_STATUS_META[props.entry.invoiceMatchStatus];
  const reqBadge = () =>
    isBbvaPending(props.entry)
      ? formatRequestBadgeLabel({
          requestCount: props.entry.invoiceRequestCount,
          lastRequestedAt: props.entry.lastInvoiceRequestedAt,
        })
      : null;
  const linkedInvoices = () =>
    props.entry.linkedInvoiceIds
      .map((id) => ({ id, invoice: props.invoicesById.get(id) }))
      .filter((item) => Boolean(item.id));

  return (
    <div
      onClick={() => props.onFocusSingle()}
      class={`cursor-pointer rounded-xl border p-3 transition ${
        props.selected
          ? "border-[#56ab29] bg-[#56ab29]/8 ring-1 ring-[#56ab29]"
          : "border-stone-200 bg-white hover:border-stone-300 hover:bg-stone-50/50"
      }`}
    >
      <div class="flex items-start gap-2.5">
        <input
          type="checkbox"
          aria-label={`Seleccionar movimiento BBVA ${props.entry.description}`}
          checked={props.selected}
          onClick={(e) => e.stopPropagation()}
          onChange={() => props.onToggleSelect()}
          class="mt-0.5 h-4 w-4 cursor-pointer rounded border-stone-300 text-[#56ab29] focus:ring-[#56ab29]"
        />
        <div class="min-w-0 flex-1">
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0">
              <p class="truncate text-xs font-bold text-stone-900">
                {props.entry.supplierName || props.entry.description}
              </p>
              <p class="mt-0.5 truncate text-[11px] text-stone-500">
                {formatShortDate(props.entry.date)}
                <Show when={props.entry.supplierName}>
                  <span> · {props.entry.description}</span>
                </Show>
              </p>
            </div>
            <div class="shrink-0 text-right">
              <p class="text-xs font-bold text-stone-950 tabular-nums">
                {formatEuro(Math.abs(props.entry.amount))}
              </p>
              <Show when={!isBbvaPending(props.entry) || props.entry.invoiceMatchStatus === "partial"}>
                <span
                  class={`mt-0.5 inline-block rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${statusMeta().badgeClass}`}
                >
                  {statusMeta().label}
                </span>
              </Show>
            </div>
          </div>

          <BbvaDifferenceStatus
            entry={props.entry}
            busy={props.busy}
            onAcceptDifference={() => props.onAcceptDifference()}
            onRevertDifference={() => props.onRevertDifference()}
          />

          <Show when={linkedInvoices().length > 0}>
            <div class="mt-2 flex flex-wrap gap-1">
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
                      onClick={(e) => {
                        e.stopPropagation();
                        props.onUnlinkInvoice(id);
                      }}
                      class="cursor-pointer font-bold text-rose-600 hover:text-rose-800"
                    >
                      ×
                    </button>
                  </span>
                )}
              </For>
            </div>
          </Show>

          <Show when={isBbvaPending(props.entry)}>
            <div class="mt-1.5 flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={props.busy}
                onClick={(e) => {
                  e.stopPropagation();
                  props.onRequestInvoice();
                }}
                class="cursor-pointer text-[11px] font-semibold text-amber-800 hover:text-amber-950 hover:underline"
              >
                {(props.entry.invoiceRequestCount ?? 0) > 0 ? "Recordatorio" : "Pedir factura"}
              </button>
              <Show when={reqBadge()}>
                {(label) => (
                  <span class="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                    {label()}
                  </span>
                )}
              </Show>
              <Show when={props.entry.invoiceMatchStatus === "unmatched"}>
                <button
                  type="button"
                  disabled={props.busy}
                  onClick={(e) => {
                    e.stopPropagation();
                    props.onMarkNotRequired();
                  }}
                  class="cursor-pointer text-[11px] font-medium text-stone-400 hover:text-stone-700 hover:underline"
                >
                  No requiere factura
                </button>
              </Show>
            </div>
          </Show>

          <Show when={props.entry.invoiceMatchStatus === "not_required"}>
            <div class="mt-1.5">
              <button
                type="button"
                disabled={props.busy}
                onClick={(e) => {
                  e.stopPropagation();
                  props.onRequireInvoice();
                }}
                class="cursor-pointer text-[11px] font-medium text-indigo-600 hover:underline"
              >
                Volver a exigir factura
              </button>
            </div>
          </Show>
        </div>
      </div>
    </div>
  );
}

export function BbvaOutflowsPanel(props: BbvaOutflowsPanelProps) {
  const filterPills = () =>
    [
      { id: "pending", label: "Pendientes", count: props.pendingCount },
      { id: "reconciled", label: "Conciliados", count: props.reconciledCount },
      { id: "all", label: "Todos", count: props.totalCount },
    ] as const;

  return (
    <section class="flex min-h-0 flex-col rounded-2xl border border-stone-200 bg-white p-4 shadow-xs lg:col-span-6">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 class="text-sm font-bold text-stone-900">1. Gastos BBVA</h2>
        <div class="flex gap-1">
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
      </div>

      <input
        type="search"
        aria-label="Buscar gastos BBVA"
        placeholder="Buscar proveedor, concepto o importe..."
        value={props.search}
        onInput={(e) => props.onSearchChange(e.currentTarget.value)}
        class="mt-2.5 w-full rounded-xl border border-stone-200 bg-stone-50/70 px-3 py-1.5 text-xs text-stone-900 placeholder:text-stone-400 focus:border-[#56ab29] focus:bg-white focus:outline-none"
      />

      <div class="mt-3 max-h-[520px] min-h-0 flex-1 space-y-2 overflow-y-auto pr-1 lg:max-h-none">
        <Show
          when={!props.loading}
          fallback={
            <p class="py-10 text-center text-xs text-stone-400">Cargando movimientos BBVA...</p>
          }
        >
          <Show
            when={props.entries.length > 0}
            fallback={
              <p class="rounded-xl border border-dashed border-stone-200 py-10 text-center text-xs text-stone-400">
                {props.filter === "pending"
                  ? "¡Todo conciliado en este periodo!"
                  : "No hay movimientos BBVA en esta vista."}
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
                  onFocusSingle={() => props.onFocusSingle(entry.id)}
                  onToggleSelect={() => props.onToggleSelect(entry.id)}
                  onUnlinkInvoice={(invoiceId) => props.onUnlinkPair(entry.id, invoiceId)}
                  onMarkNotRequired={() => props.onMarkNotRequired(entry.id)}
                  onRequireInvoice={() => props.onRequireInvoice(entry.id)}
                  onAcceptDifference={() => props.onAcceptDifference(entry.id)}
                  onRevertDifference={() => props.onRevertDifference(entry.id)}
                  onRequestInvoice={() => props.onRequestInvoice(entry.id)}
                />
              )}
            </For>
          </Show>
        </Show>
      </div>
    </section>
  );
}
