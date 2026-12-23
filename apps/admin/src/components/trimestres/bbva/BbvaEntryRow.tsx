import type { AdminBbvaEntry } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import {
  BBVA_TYPE_META,
  EXPENSE_CATEGORY_META,
  formatEuro,
  formatLongDateEs,
  VAT_PROFILE_META,
  VAT_SOURCE_META,
} from "../quarterUtils";
import { BbvaEntryInlineEditor } from "./BbvaEntryInlineEditor";
import type { BbvaPanelViewMode, BbvaTaxDraft } from "./bbvaEntryFilters";

function BbvaInvoiceMatchBadge(props: { entry: AdminBbvaEntry }) {
  return (
    <>
      <Show when={props.entry.invoiceMatchStatus === "unmatched"}>
        <span class="rounded border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700">
          Sin factura
        </span>
      </Show>
      <Show when={props.entry.invoiceMatchStatus === "partial"}>
        <span class="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
          Factura parcial ({props.entry.linkedInvoiceIds.length})
        </span>
      </Show>
      <Show when={props.entry.invoiceMatchStatus === "matched"}>
        <span class="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
          {props.entry.linkedInvoiceIds.length > 1
            ? `${props.entry.linkedInvoiceIds.length} facturas ✓`
            : "Factura ✓"}
        </span>
      </Show>
    </>
  );
}

export interface BbvaEntryRowProps {
  entry: AdminBbvaEntry;
  viewMode: BbvaPanelViewMode;
  isEditing: boolean;
  isBusy: boolean;
  draft: BbvaTaxDraft;
  onToggleReconciled: (entry: AdminBbvaEntry) => void;
  onOpenEditor: (entry: AdminBbvaEntry) => void;
  onUpdateDraft: (patch: Partial<BbvaTaxDraft>) => void;
  onOpenRulesModal: (initialPattern?: string) => void;
  onResetAuto: (entry: AdminBbvaEntry) => void;
  onCancelEdit: () => void;
  onSaveTax: (entry: AdminBbvaEntry) => void;
}

export function BbvaEntryRow(props: BbvaEntryRowProps) {
  const meta = () => BBVA_TYPE_META[props.entry.type];
  const vatMeta = () => VAT_PROFILE_META[props.entry.vatProfile];
  const sourceMeta = () => VAT_SOURCE_META[props.entry.vatSource];
  const catMeta = () => EXPENSE_CATEGORY_META[props.entry.expenseCategory];

  return (
    <div
      class={`rounded-lg px-2 py-2.5 transition hover:bg-stone-50 ${
        props.entry.reconciled ? "bg-[#56ab29]/5" : ""
      }`}
    >
      <div class="flex items-start gap-3">
        <input
          type="checkbox"
          aria-label={`Marcar gasto ${props.entry.description}`}
          checked={props.entry.reconciled}
          disabled={props.isBusy}
          onChange={() => props.onToggleReconciled(props.entry)}
          class="mt-0.5 h-4 w-4 cursor-pointer rounded border-stone-300 text-[#56ab29] focus:ring-[#56ab29]"
        />
        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="text-xs font-medium text-stone-700">
                {formatLongDateEs(props.entry.date)}
              </span>
              <span
                class={`rounded-md border px-1.5 py-0.5 text-[10px] font-medium ${meta().badgeClass}`}
              >
                {meta().label}
              </span>
              <Show
                when={props.viewMode === "iva"}
                fallback={
                  <button
                    type="button"
                    onClick={() => props.onOpenEditor(props.entry)}
                    title="Cambiar tipo de gasto y proveedor"
                    class={`cursor-pointer rounded-md border px-1.5 py-0.5 text-[10px] font-semibold transition hover:opacity-80 ${catMeta().badgeClass}`}
                  >
                    {catMeta().shortLabel}
                  </button>
                }
              >
                <button
                  type="button"
                  onClick={() => props.onOpenEditor(props.entry)}
                  title="Cambiar perfil IVA de este gasto"
                  class={`cursor-pointer rounded-md border px-1.5 py-0.5 text-[10px] font-semibold transition hover:opacity-80 ${vatMeta().badgeClass}`}
                >
                  {vatMeta().shortLabel}
                </button>
                <span
                  class={`rounded px-1.5 py-0.5 text-[10px] font-medium ${sourceMeta().badgeClass}`}
                >
                  {sourceMeta().label}
                </span>
                <BbvaInvoiceMatchBadge entry={props.entry} />
              </Show>
            </div>
            <div class="text-right">
              <span class="text-xs font-semibold text-stone-900 tabular-nums">
                {formatEuro(props.entry.amount)}
              </span>
              <Show when={props.viewMode === "iva"}>
                <span class="ml-2 text-[11px] font-medium text-[#3d7c1c] tabular-nums">
                  IVA {formatEuro(props.entry.vatAmountEur)}
                </span>
                <Show when={props.entry.irpfAmountEur > 0}>
                  <span class="ml-1.5 text-[10px] font-medium text-violet-700 tabular-nums">
                    IRPF {formatEuro(props.entry.irpfAmountEur)}
                  </span>
                </Show>
              </Show>
            </div>
          </div>

          <Show
            when={props.viewMode === "gastos" && props.entry.supplierName}
            fallback={
              <p class="mt-1 truncate text-xs text-stone-500" title={props.entry.description}>
                {props.entry.description}
              </p>
            }
          >
            <p class="mt-1 truncate text-xs font-medium text-stone-800">
              {props.entry.supplierName}
              <span class="ml-2 font-normal text-stone-400">{props.entry.description}</span>
            </p>
          </Show>

          <Show when={props.entry.supplierNote}>
            {(note) => <p class="mt-0.5 text-[11px] text-stone-500 italic">Nota: {note()}</p>}
          </Show>
        </div>
      </div>

      <Show when={props.isEditing}>
        <BbvaEntryInlineEditor
          entry={props.entry}
          draft={props.draft}
          isBusy={props.isBusy}
          onUpdateDraft={props.onUpdateDraft}
          onOpenRulesModal={props.onOpenRulesModal}
          onResetAuto={props.onResetAuto}
          onCancel={props.onCancelEdit}
          onSave={props.onSaveTax}
        />
      </Show>
    </div>
  );
}

export interface BbvaEntriesListProps {
  entries: readonly AdminBbvaEntry[];
  loading: boolean;
  viewMode: BbvaPanelViewMode;
  editingId: string | null;
  savingId: string | null;
  draft: BbvaTaxDraft;
  onToggleReconciled: (entry: AdminBbvaEntry) => void;
  onOpenEditor: (entry: AdminBbvaEntry) => void;
  onUpdateDraft: (patch: Partial<BbvaTaxDraft>) => void;
  onOpenRulesModal: (initialPattern?: string) => void;
  onResetAuto: (entry: AdminBbvaEntry) => void;
  onCancelEdit: () => void;
  onSaveTax: (entry: AdminBbvaEntry) => void;
}

export function BbvaEntriesList(props: BbvaEntriesListProps) {
  return (
    <div class="mt-2 max-h-[540px] divide-y divide-stone-100 overflow-y-auto pr-1">
      <Show
        when={!props.loading}
        fallback={
          <div class="py-10 text-center text-xs text-stone-400">Cargando movimientos BBVA...</div>
        }
      >
        <Show
          when={props.entries.length > 0}
          fallback={
            <div class="py-10 text-center text-xs text-stone-400">
              No hay gastos BBVA que coincidan con los filtros en este periodo.
            </div>
          }
        >
          <For each={props.entries}>
            {(entry) => (
              <BbvaEntryRow
                entry={entry}
                viewMode={props.viewMode}
                isEditing={props.editingId === entry.id}
                isBusy={props.savingId === entry.id}
                draft={props.draft}
                onToggleReconciled={props.onToggleReconciled}
                onOpenEditor={props.onOpenEditor}
                onUpdateDraft={props.onUpdateDraft}
                onOpenRulesModal={props.onOpenRulesModal}
                onResetAuto={props.onResetAuto}
                onCancelEdit={props.onCancelEdit}
                onSaveTax={props.onSaveTax}
              />
            )}
          </For>
        </Show>
      </Show>
    </div>
  );
}
