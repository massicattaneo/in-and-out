import type { AdminBbvaEntry, ReconciliationSuggestion, SupplierInvoice } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import { formatEuro } from "../../../components/trimestres/quarterUtils";
import { formatShortDate, SUGGESTION_KIND_LABELS } from "./reconciliationPresentation";

export interface ReconciliationSuggestionsSectionProps {
  suggestions: readonly ReconciliationSuggestion[];
  showSuggestions: boolean;
  busy: boolean;
  bbvaById: ReadonlyMap<string, AdminBbvaEntry>;
  invoicesById: ReadonlyMap<string, SupplierInvoice>;
  onToggleVisibility: () => void;
  onReviewSuggestion: (bbvaIds: string[], invoiceIds: string[]) => void;
  onLinkSuggestion: (bbvaIds: string[], invoiceIds: string[]) => void;
}

interface SuggestionCardProps {
  suggestion: ReconciliationSuggestion;
  busy: boolean;
  bbvaById: ReadonlyMap<string, AdminBbvaEntry>;
  invoicesById: ReadonlyMap<string, SupplierInvoice>;
  onReview: () => void;
  onLink: () => void;
}

function SuggestionCard(props: SuggestionCardProps) {
  const bbvaItems = () =>
    props.suggestion.bbvaIds
      .map((id) => props.bbvaById.get(id))
      .filter((entry): entry is AdminBbvaEntry => Boolean(entry));
  const invoiceItems = () =>
    props.suggestion.invoiceIds
      .map((id) => props.invoicesById.get(id))
      .filter((invoice): invoice is SupplierInvoice => Boolean(invoice));

  return (
    <div class="flex flex-col justify-between gap-2 rounded-xl border border-indigo-200/80 bg-white p-3 text-xs">
      <div class="space-y-1.5">
        <div class="flex flex-wrap items-center justify-between gap-1.5">
          <span class="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-800">
            {SUGGESTION_KIND_LABELS[props.suggestion.kind]}
          </span>
          <span class="text-[11px] font-medium text-stone-500">{props.suggestion.reason}</span>
        </div>

        <div class="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          <div class="rounded-lg bg-stone-50 p-2">
            <p class="text-[10px] font-semibold text-stone-500 uppercase">
              BBVA ({formatEuro(props.suggestion.bbvaTotalEur)})
            </p>
            <For each={bbvaItems()}>
              {(entry) => (
                <p class="mt-0.5 truncate text-[11px] text-stone-800">
                  {formatShortDate(entry.date)} · {formatEuro(Math.abs(entry.amount))} ·{" "}
                  {entry.supplierName || entry.description}
                </p>
              )}
            </For>
          </div>
          <div class="rounded-lg bg-emerald-50/50 p-2">
            <p class="text-[10px] font-semibold text-emerald-700 uppercase">
              Facturas ({formatEuro(props.suggestion.invoicesTotalEur)})
            </p>
            <For each={invoiceItems()}>
              {(invoice) => (
                <p class="mt-0.5 truncate text-[11px] text-stone-800">
                  {formatShortDate(invoice.invoiceDateMs ?? invoice.emailDateMs)} ·{" "}
                  {formatEuro(invoice.totalEur ?? 0)} ·{" "}
                  {invoice.supplierName || invoice.fromName || "Sin proveedor"}
                </p>
              )}
            </For>
          </div>
        </div>
      </div>

      <div class="flex items-center justify-end gap-2 pt-1">
        <button
          type="button"
          onClick={() => props.onReview()}
          class="cursor-pointer rounded-lg border border-stone-200 px-2.5 py-1 text-[11px] font-semibold text-stone-700 hover:bg-stone-50"
        >
          Revisar en tabla
        </button>
        <button
          type="button"
          disabled={props.busy}
          onClick={() => props.onLink()}
          class="cursor-pointer rounded-lg bg-[#56ab29] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#499322] disabled:opacity-50"
        >
          Vincular
        </button>
      </div>
    </div>
  );
}

export function ReconciliationSuggestionsSection(props: ReconciliationSuggestionsSectionProps) {
  return (
    <section class="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4 shadow-xs">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 class="text-sm font-bold text-indigo-950">
            Coincidencias automáticas detectadas ({props.suggestions.length})
          </h2>
          <p class="text-[11px] text-indigo-700">
            Incluye cruces 1:1, varios pagos para 1 factura (N:1) y 1 pago que cubre varias facturas
            (1:N).
          </p>
        </div>
        <button
          type="button"
          onClick={() => props.onToggleVisibility()}
          class="cursor-pointer rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-50"
        >
          {props.showSuggestions ? "Ocultar sugerencias" : "Ver sugerencias"}
        </button>
      </div>

      <Show when={props.showSuggestions}>
        <div class="mt-3 grid grid-cols-1 gap-2 lg:grid-cols-2">
          <For each={props.suggestions.slice(0, 8)}>
            {(suggestion) => (
              <SuggestionCard
                suggestion={suggestion}
                busy={props.busy}
                bbvaById={props.bbvaById}
                invoicesById={props.invoicesById}
                onReview={() => props.onReviewSuggestion(suggestion.bbvaIds, suggestion.invoiceIds)}
                onLink={() => props.onLinkSuggestion(suggestion.bbvaIds, suggestion.invoiceIds)}
              />
            )}
          </For>
        </div>
      </Show>
    </section>
  );
}
