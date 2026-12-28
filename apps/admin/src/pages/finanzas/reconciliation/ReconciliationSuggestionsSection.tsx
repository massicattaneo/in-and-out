import type { AdminBbvaEntry, ReconciliationSuggestion, SupplierInvoice } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import { formatEuro } from "../../../components/trimestres/quarterUtils";
import { formatShortDate, SUGGESTION_KIND_LABELS } from "./reconciliationPresentation";

export interface ReconciliationSuggestionsSectionProps {
  suggestions: readonly ReconciliationSuggestion[];
  showSuggestions: boolean;
  busy: boolean;
  batchLinkStatus: string | null;
  bbvaById: ReadonlyMap<string, AdminBbvaEntry>;
  invoicesById: ReadonlyMap<string, SupplierInvoice>;
  onToggleVisibility: () => void;
  onLinkSuggestion: (bbvaIds: string[], invoiceIds: string[], acceptDifference?: boolean) => void;
  onLinkAllSuggestions: () => void;
}

function SuggestionRow(props: {
  suggestion: ReconciliationSuggestion;
  busy: boolean;
  bbvaById: ReadonlyMap<string, AdminBbvaEntry>;
  invoicesById: ReadonlyMap<string, SupplierInvoice>;
  onLink: () => void;
}) {
  const bbvaItems = () =>
    props.suggestion.bbvaIds
      .map((id) => props.bbvaById.get(id))
      .filter((entry): entry is AdminBbvaEntry => Boolean(entry));
  const invoiceItems = () =>
    props.suggestion.invoiceIds
      .map((id) => props.invoicesById.get(id))
      .filter((invoice): invoice is SupplierInvoice => Boolean(invoice));

  return (
    <div class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200/80 bg-white px-3 py-2 text-xs">
      <div class="grid min-w-0 flex-1 grid-cols-1 items-center gap-2 sm:grid-cols-[1fr_auto_1fr]">
        <div class="min-w-0">
          <For each={bbvaItems()}>
            {(entry) => (
              <p class="truncate font-medium text-stone-900">
                <span class="font-bold tabular-nums">{formatEuro(Math.abs(entry.amount))}</span> ·{" "}
                {entry.supplierName || entry.description}{" "}
                <span class="text-stone-400">({formatShortDate(entry.date)})</span>
              </p>
            )}
          </For>
        </div>

        <span class="hidden text-center text-[11px] font-bold text-[#3d7c1c] sm:inline">↔</span>

        <div class="min-w-0">
          <For each={invoiceItems()}>
            {(invoice) => (
              <p class="truncate font-medium text-stone-800">
                <span class="font-bold tabular-nums">{formatEuro(invoice.totalEur ?? 0)}</span> ·{" "}
                {invoice.supplierName || invoice.fromName || "Factura"}{" "}
                <span class="text-stone-400">
                  ({formatShortDate(invoice.invoiceDateMs ?? invoice.emailDateMs)})
                </span>
              </p>
            )}
          </For>
        </div>
      </div>

      <div class="flex shrink-0 items-center gap-2">
        <Show when={props.suggestion.acceptDifference}>
          <span class="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
            Patrón aprendido · Dif. aceptada
          </span>
        </Show>
        <Show when={props.suggestion.kind !== "1_to_1"}>
          <span class="rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-semibold text-stone-600">
            {SUGGESTION_KIND_LABELS[props.suggestion.kind]}
          </span>
        </Show>
        <button
          type="button"
          disabled={props.busy}
          onClick={() => props.onLink()}
          class="cursor-pointer rounded-lg bg-[#56ab29] px-3 py-1 text-[11px] font-semibold text-white transition hover:bg-[#499322] disabled:opacity-50"
        >
          Vincular
        </button>
      </div>
    </div>
  );
}

export function ReconciliationSuggestionsSection(props: ReconciliationSuggestionsSectionProps) {
  return (
    <section class="shrink-0 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-3.5 shadow-xs">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 class="text-sm font-bold text-emerald-950">
            {props.suggestions.length}{" "}
            {props.suggestions.length === 1
              ? "coincidencia lista para vincular"
              : "coincidencias listas para vincular"}
          </h2>
          <p class="text-xs text-emerald-800/80">
            Pulsa en vincular o acepta todas de una vez.
          </p>
        </div>
        <div class="flex items-center gap-2">
          <button
            type="button"
            disabled={props.busy}
            onClick={() => props.onLinkAllSuggestions()}
            class="cursor-pointer rounded-xl bg-[#56ab29] px-3.5 py-1.5 text-xs font-bold text-white shadow-2xs transition hover:bg-[#499322] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {props.batchLinkStatus ?? `Vincular todas (${props.suggestions.length})`}
          </button>
          <button
            type="button"
            onClick={() => props.onToggleVisibility()}
            class="cursor-pointer rounded-xl border border-emerald-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-50"
          >
            {props.showSuggestions ? "Ocultar" : "Ver"}
          </button>
        </div>
      </div>

      <Show when={props.showSuggestions}>
        <div class="mt-2.5 max-h-44 space-y-1.5 overflow-y-auto pr-1">
          <For each={props.suggestions.slice(0, 10)}>
            {(suggestion) => (
              <SuggestionRow
                suggestion={suggestion}
                busy={props.busy}
                bbvaById={props.bbvaById}
                invoicesById={props.invoicesById}
                onLink={() =>
                  props.onLinkSuggestion(
                    suggestion.bbvaIds,
                    suggestion.invoiceIds,
                    suggestion.acceptDifference || undefined,
                  )
                }
              />
            )}
          </For>
        </div>
      </Show>
    </section>
  );
}
