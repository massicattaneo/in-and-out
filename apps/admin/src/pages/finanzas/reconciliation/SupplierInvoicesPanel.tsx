import type { AdminBbvaEntry, SupplierInvoice } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import { formatEuro } from "../../../components/trimestres/quarterUtils";
import {
  formatShortDate,
  isInvoicePendingAi,
  type InvoiceCandidateMatch,
  type InvoiceLinkFilter,
} from "./reconciliationPresentation";

export interface SupplierInvoicesPanelProps {
  rankedInvoices: readonly InvoiceCandidateMatch[];
  allInvoices: readonly SupplierInvoice[];
  focusedBbva: AdminBbvaEntry | null;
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
  onQuickLink: (bbvaId: string, invoiceId: string) => void;
  onUnlinkPair: (bbvaId: string, invoiceId: string) => void;
  onExtractWithAi: (invoiceId: string) => void;
  onInspectInvoice: (invoiceId: string) => void;
}

interface SupplierInvoiceCardProps {
  candidate: InvoiceCandidateMatch;
  focusedBbva: AdminBbvaEntry | null;
  selected: boolean;
  busy: boolean;
  extractingId: string | null;
  bbvaById: ReadonlyMap<string, AdminBbvaEntry>;
  onToggleSelect: () => void;
  onQuickLink: () => void;
  onUnlinkBbva: (bbvaId: string) => void;
  onExtractWithAi: () => void;
  onInspect: () => void;
}

function SupplierInvoiceCard(props: SupplierInvoiceCardProps) {
  const invoice = () => props.candidate.invoice;
  const isStrongMatch = () => props.candidate.score >= 30;
  const canQuickLink = () => Boolean(props.focusedBbva && invoice().linkedBbvaIds.length === 0);
  const needsAi = () => isInvoicePendingAi(invoice());
  const linkedPayments = () =>
    invoice().linkedBbvaIds.map((id) => ({ id, bbva: props.bbvaById.get(id) }));

  return (
    <div
      class={`rounded-xl border p-3 transition ${
        props.selected
          ? "border-[#56ab29] bg-[#56ab29]/8 ring-1 ring-[#56ab29]"
          : isStrongMatch()
            ? "border-emerald-300 bg-emerald-50/40 hover:border-emerald-400"
            : "border-stone-200 bg-white hover:border-stone-300"
      }`}
    >
      <div class="flex items-start gap-2.5">
        <input
          type="checkbox"
          aria-label={`Seleccionar factura ${invoice().supplierName ?? invoice().fileName ?? invoice().id}`}
          checked={props.selected}
          onChange={() => props.onToggleSelect()}
          class="mt-0.5 h-4 w-4 cursor-pointer rounded border-stone-300 text-[#56ab29] focus:ring-[#56ab29]"
        />
        <div class="min-w-0 flex-1">
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => props.onInspect()}
                  class="cursor-pointer truncate text-left text-xs font-bold text-stone-900 hover:text-[#3d7c1c] hover:underline"
                >
                  {invoice().supplierName ||
                    invoice().fromName ||
                    invoice().fileName ||
                    "Sin emisor"}
                </button>
                <Show when={props.candidate.matchHint}>
                  {(hint) => (
                    <span class="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                      {hint()}
                    </span>
                  )}
                </Show>
              </div>
              <p class="mt-0.5 truncate text-[11px] text-stone-500">
                {formatShortDate(invoice().invoiceDateMs ?? invoice().emailDateMs)}
                {invoice().invoiceNumber ? ` · Nº ${invoice().invoiceNumber}` : ""}
                {invoice().supplierNif ? ` · ${invoice().supplierNif}` : ""}
              </p>
            </div>

            <div class="shrink-0 text-right">
              <p class="text-xs font-bold text-stone-950 tabular-nums">
                {invoice().totalEur !== null ? formatEuro(invoice().totalEur!) : "Sin importe"}
              </p>
              <Show when={invoice().vatEur !== null}>
                <p class="text-[10px] text-stone-500 tabular-nums">
                  IVA {formatEuro(invoice().vatEur!)}
                </p>
              </Show>
            </div>
          </div>

          <Show when={linkedPayments().length > 0}>
            <div class="mt-2 flex flex-wrap gap-1">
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

          <div class="mt-2 flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => props.onInspect()}
                class="cursor-pointer text-[11px] font-semibold text-stone-600 hover:text-stone-950 hover:underline"
              >
                {invoice().fileId ? "Ver PDF / Editar" : "Editar / Adjuntar PDF"}
              </button>
              <Show when={needsAi()}>
                <button
                  type="button"
                  disabled={Boolean(props.extractingId)}
                  onClick={() => props.onExtractWithAi()}
                  class="cursor-pointer text-[11px] font-semibold text-indigo-600 hover:underline disabled:opacity-50"
                >
                  {props.extractingId === invoice().id ? "Leyendo con IA..." : "Leer con IA"}
                </button>
              </Show>
            </div>

            <Show when={canQuickLink()}>
              <button
                type="button"
                disabled={props.busy}
                onClick={() => props.onQuickLink()}
                class={`cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-semibold transition disabled:opacity-50 ${
                  isStrongMatch()
                    ? "bg-[#56ab29] text-white hover:bg-[#499322]"
                    : "border border-[#56ab29]/40 bg-[#56ab29]/10 text-[#3d7c1c] hover:bg-[#56ab29] hover:text-white"
                }`}
              >
                Vincular
              </button>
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
        id: "pending_ai",
        label: "Leer con IA",
        count: props.allInvoices.filter(isInvoicePendingAi).length,
      },
      {
        id: "linked",
        label: "Vinculadas",
        count: props.allInvoices.filter((invoice) => invoice.linkedBbvaIds.length > 0).length,
      },
      { id: "all", label: "Todas", count: props.allInvoices.length },
    ] as const;

  const pillClass = (pillId: InvoiceLinkFilter, count: number) => {
    if (props.filter === pillId) {
      return pillId === "pending_ai"
        ? "bg-indigo-600 text-white"
        : "bg-stone-900 text-white";
    }
    if (pillId === "pending_ai" && count > 0) {
      return "bg-indigo-50 text-indigo-700 hover:bg-indigo-100";
    }
    return "bg-stone-100 text-stone-600 hover:bg-stone-200";
  };

  return (
    <section class="flex min-h-0 flex-col rounded-2xl border border-stone-200 bg-white p-4 shadow-xs lg:col-span-6">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 class="text-sm font-bold text-stone-900">2. Facturas</h2>
        <div class="flex flex-wrap gap-1">
          <For each={filterPills()}>
            {(pill) => (
              <button
                type="button"
                onClick={() => props.onFilterChange(pill.id)}
                class={`cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${pillClass(pill.id, pill.count)}`}
              >
                {pill.label} ({pill.count})
              </button>
            )}
          </For>
        </div>
      </div>

      <Show when={props.focusedBbva}>
        {(bbva) => (
          <div class="mt-2 flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-1.5 text-[11px] text-emerald-900">
            <span class="truncate">
              Mostrando primero las compatibles con{" "}
              <strong>{bbva().supplierName || bbva().description}</strong> (
              {formatEuro(Math.abs(bbva().amount))})
            </span>
          </div>
        )}
      </Show>

      <input
        type="search"
        aria-label="Buscar facturas"
        placeholder="Buscar proveedor, NIF, nº factura o importe..."
        value={props.search}
        onInput={(e) => props.onSearchChange(e.currentTarget.value)}
        class="mt-2.5 w-full rounded-xl border border-stone-200 bg-stone-50/70 px-3 py-1.5 text-xs text-stone-900 placeholder:text-stone-400 focus:border-[#56ab29] focus:bg-white focus:outline-none"
      />

      <div class="mt-3 max-h-[520px] min-h-0 flex-1 space-y-2 overflow-y-auto pr-1 lg:max-h-none">
        <Show
          when={!props.loading}
          fallback={<p class="py-10 text-center text-xs text-stone-400">Cargando facturas...</p>}
        >
          <Show
            when={props.rankedInvoices.length > 0}
            fallback={
              <p class="rounded-xl border border-dashed border-stone-200 py-10 text-center text-xs text-stone-400">
                No hay facturas en esta vista. Sube un PDF o sincroniza correos arriba.
              </p>
            }
          >
            <For each={props.rankedInvoices}>
              {(candidate) => (
                <SupplierInvoiceCard
                  candidate={candidate}
                  focusedBbva={props.focusedBbva}
                  selected={props.selectedInvoiceIds.includes(candidate.invoice.id)}
                  busy={props.busy}
                  extractingId={props.extractingId}
                  bbvaById={props.bbvaById}
                  onToggleSelect={() => props.onToggleSelect(candidate.invoice.id)}
                  onQuickLink={() => {
                    const bbva = props.focusedBbva;
                    if (bbva) props.onQuickLink(bbva.id, candidate.invoice.id);
                  }}
                  onUnlinkBbva={(bbvaId) => props.onUnlinkPair(bbvaId, candidate.invoice.id)}
                  onExtractWithAi={() => props.onExtractWithAi(candidate.invoice.id)}
                  onInspect={() => props.onInspectInvoice(candidate.invoice.id)}
                />
              )}
            </For>
          </Show>
        </Show>
      </div>
    </section>
  );
}
