import type { AdminBbvaEntry, SupplierInvoice } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import { formatEuro } from "../../../components/trimestres/quarterUtils";
import { formatShortDate, type InvoiceLinkFilter } from "./reconciliationPresentation";

export interface SupplierInvoicesPanelProps {
  invoices: readonly SupplierInvoice[];
  allInvoices: readonly SupplierInvoice[];
  apiBaseUrl: string;
  loading: boolean;
  busy: boolean;
  extractingId: string | null;
  filter: InvoiceLinkFilter;
  search: string;
  selectedInvoiceIds: readonly string[];
  bbvaById: ReadonlyMap<string, AdminBbvaEntry>;
  onFilterChange: (filter: InvoiceLinkFilter) => void;
  onSearchChange: (query: string) => void;
  onToggleSelect: (invoiceId: string) => void;
  onUnlinkPair: (bbvaId: string, invoiceId: string) => void;
  onExtractOcr: (invoiceId: string) => void;
}

interface SupplierInvoiceCardProps {
  invoice: SupplierInvoice;
  apiBaseUrl: string;
  selected: boolean;
  busy: boolean;
  extractingId: string | null;
  bbvaById: ReadonlyMap<string, AdminBbvaEntry>;
  onToggleSelect: () => void;
  onUnlinkBbva: (bbvaId: string) => void;
  onExtractOcr: () => void;
}

function SupplierInvoiceCard(props: SupplierInvoiceCardProps) {
  const linkedPayments = () =>
    props.invoice.linkedBbvaIds.map((id) => ({ id, bbva: props.bbvaById.get(id) }));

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
          aria-label={`Seleccionar factura ${props.invoice.supplierName ?? props.invoice.fileName ?? props.invoice.id}`}
          checked={props.selected}
          onChange={() => props.onToggleSelect()}
          class="mt-0.5 h-4 w-4 cursor-pointer rounded border-stone-300 text-[#56ab29] focus:ring-[#56ab29]"
        />
        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap items-center justify-between gap-1.5">
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="truncate text-xs font-bold text-stone-900">
                {props.invoice.supplierName ||
                  props.invoice.fromName ||
                  props.invoice.subject ||
                  "Sin emisor"}
              </span>
              <Show when={props.invoice.linkedBbvaIds.length > 0}>
                <span class="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                  {props.invoice.linkedBbvaIds.length === 1
                    ? "1 pago BBVA"
                    : `${props.invoice.linkedBbvaIds.length} pagos BBVA`}
                </span>
              </Show>
            </div>
            <div class="text-right">
              <span class="text-xs font-bold text-stone-900 tabular-nums">
                {props.invoice.totalEur !== null
                  ? formatEuro(props.invoice.totalEur)
                  : "Sin importe"}
              </span>
              <Show when={props.invoice.vatEur !== null}>
                <span class="ml-1.5 text-[10px] text-stone-500 tabular-nums">
                  IVA {formatEuro(props.invoice.vatEur!)}
                </span>
              </Show>
            </div>
          </div>

          <p class="mt-0.5 truncate text-[11px] text-stone-500">
            {formatShortDate(props.invoice.invoiceDateMs ?? props.invoice.emailDateMs)}
            {props.invoice.invoiceNumber ? ` · Nº ${props.invoice.invoiceNumber}` : ""}
            {props.invoice.supplierNif ? ` · ${props.invoice.supplierNif}` : ""}
          </p>

          <Show when={linkedPayments().length > 0}>
            <div class="mt-1.5 flex flex-wrap gap-1">
              <For each={linkedPayments()}>
                {({ id, bbva }) => (
                  <span class="inline-flex items-center gap-1 rounded-md border border-stone-200 bg-stone-50 px-1.5 py-0.5 text-[10px] font-medium text-stone-700">
                    <span>
                      {bbva
                        ? `${formatShortDate(bbva.date)} · ${formatEuro(Math.abs(bbva.amount))}`
                        : `BBVA #${id.slice(-6)}`}
                    </span>
                    <button
                      type="button"
                      title="Desvincular pago BBVA"
                      disabled={props.busy}
                      onClick={() => props.onUnlinkBbva(id)}
                      class="cursor-pointer font-bold text-rose-600 hover:text-rose-800"
                    >
                      ×
                    </button>
                  </span>
                )}
              </For>
            </div>
          </Show>

          <div class="mt-1.5 flex flex-wrap items-center gap-2.5">
            <Show when={props.invoice.fileId}>
              <a
                href={`${props.apiBaseUrl}/api/admin/finance/supplier-invoices/${props.invoice.id}/pdf`}
                target="_blank"
                rel="noreferrer"
                class="text-[10px] font-semibold text-[#3d7c1c] hover:underline"
              >
                Ver PDF ↗
              </a>
              <Show
                when={
                  props.invoice.totalEur === null || props.invoice.extractionStatus !== "parsed"
                }
              >
                <button
                  type="button"
                  disabled={Boolean(props.extractingId)}
                  onClick={() => props.onExtractOcr()}
                  class="cursor-pointer text-[10px] font-semibold text-indigo-600 hover:underline disabled:opacity-50"
                >
                  {props.extractingId === props.invoice.id ? "Leyendo OCR..." : "Extraer con OCR"}
                </button>
              </Show>
            </Show>
          </div>
        </div>
      </div>
    </div>
  );
}

export function SupplierInvoicesPanel(props: SupplierInvoicesPanelProps) {
  const filterPills = () =>
    [
      {
        id: "unlinked",
        label: "Sin vincular",
        count: props.allInvoices.filter((invoice) => invoice.linkedBbvaIds.length === 0).length,
      },
      {
        id: "linked",
        label: "Vinculadas",
        count: props.allInvoices.filter((invoice) => invoice.linkedBbvaIds.length > 0).length,
      },
      { id: "all", label: "Todas", count: props.allInvoices.length },
    ] as const;

  return (
    <section class="flex flex-col rounded-2xl border border-stone-200 bg-white p-4 shadow-xs lg:col-span-6">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 class="text-sm font-bold text-stone-900">Facturas recibidas (±30 días)</h2>
          <p class="text-[11px] text-stone-500">
            Selecciona una o varias facturas para vincularlas con los pagos BBVA marcados.
          </p>
        </div>
        <span class="text-xs font-semibold text-stone-500 tabular-nums">
          {props.invoices.length} facturas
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
        aria-label="Buscar facturas recibidas"
        placeholder="Buscar proveedor, NIF, nº factura o importe..."
        value={props.search}
        onInput={(e) => props.onSearchChange(e.currentTarget.value)}
        class="mt-2.5 w-full rounded-xl border border-stone-200 bg-stone-50/70 px-3 py-1.5 text-xs text-stone-900 placeholder:text-stone-400 focus:border-[#56ab29] focus:bg-white focus:outline-none"
      />

      <div class="mt-3 max-h-[620px] space-y-2 overflow-y-auto pr-1">
        <Show
          when={!props.loading}
          fallback={<p class="py-10 text-center text-xs text-stone-400">Cargando facturas...</p>}
        >
          <Show
            when={props.invoices.length > 0}
            fallback={
              <p class="rounded-xl border border-dashed border-stone-200 py-8 text-center text-xs text-stone-400">
                No hay facturas en esta vista.
              </p>
            }
          >
            <For each={props.invoices}>
              {(invoice) => (
                <SupplierInvoiceCard
                  invoice={invoice}
                  apiBaseUrl={props.apiBaseUrl}
                  selected={props.selectedInvoiceIds.includes(invoice.id)}
                  busy={props.busy}
                  extractingId={props.extractingId}
                  bbvaById={props.bbvaById}
                  onToggleSelect={() => props.onToggleSelect(invoice.id)}
                  onUnlinkBbva={(bbvaId) => props.onUnlinkPair(bbvaId, invoice.id)}
                  onExtractOcr={() => props.onExtractOcr(invoice.id)}
                />
              )}
            </For>
          </Show>
        </Show>
      </div>
    </section>
  );
}
