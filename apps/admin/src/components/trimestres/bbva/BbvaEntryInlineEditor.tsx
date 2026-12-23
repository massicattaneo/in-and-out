import {
  BBVA_ENTRY_TYPES,
  BBVA_EXPENSE_CATEGORIES,
  BBVA_VAT_PROFILES,
  type AdminBbvaEntry,
  type BbvaEntryType,
  type BbvaExpenseCategory,
  type BbvaVatProfile,
} from "@in-and-out/domain";
import { For, Show } from "solid-js";
import { BBVA_TYPE_META, EXPENSE_CATEGORY_META, VAT_PROFILE_META } from "../quarterUtils";
import {
  EXEMPT_VAT_ENTRY_TYPES,
  suggestSupplierPattern,
  type BbvaTaxDraft,
} from "./bbvaEntryFilters";

export interface BbvaEntryInlineEditorProps {
  entry: AdminBbvaEntry;
  draft: BbvaTaxDraft;
  isBusy: boolean;
  onUpdateDraft: (patch: Partial<BbvaTaxDraft>) => void;
  onOpenRulesModal: (initialPattern?: string) => void;
  onResetAuto: (entry: AdminBbvaEntry) => void;
  onCancel: () => void;
  onSave: (entry: AdminBbvaEntry) => void;
}

function BbvaClassificationFields(props: {
  entryId: string;
  draft: BbvaTaxDraft;
  onUpdateDraft: (patch: Partial<BbvaTaxDraft>) => void;
}) {
  return (
    <>
      <div class="sm:col-span-1">
        <label
          for={`bbva-type-${props.entryId}`}
          class="block text-[11px] font-medium text-stone-600"
        >
          Tipología BBVA
        </label>
        <select
          id={`bbva-type-${props.entryId}`}
          aria-label="Tipología BBVA"
          value={props.draft.type}
          onChange={(e) => {
            const nextType = e.currentTarget.value as BbvaEntryType;
            props.onUpdateDraft({
              type: nextType,
              ...(EXEMPT_VAT_ENTRY_TYPES.has(nextType) ? { vatProfile: "exempt_0" } : {}),
            });
          }}
          class="mt-1 w-full rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs text-stone-900 focus:border-[#56ab29] focus:outline-none"
        >
          <For each={BBVA_ENTRY_TYPES}>
            {(type) => <option value={type}>{BBVA_TYPE_META[type].label}</option>}
          </For>
        </select>
      </div>

      <div class="sm:col-span-2">
        <label
          for={`bbva-profile-${props.entryId}`}
          class="block text-[11px] font-medium text-stone-600"
        >
          Perfil fiscal IVA
        </label>
        <select
          id={`bbva-profile-${props.entryId}`}
          aria-label="Perfil fiscal IVA"
          value={props.draft.vatProfile}
          onChange={(e) =>
            props.onUpdateDraft({ vatProfile: e.currentTarget.value as BbvaVatProfile })
          }
          class="mt-1 w-full rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs text-stone-900 focus:border-[#56ab29] focus:outline-none"
        >
          <For each={BBVA_VAT_PROFILES}>
            {(profile) => <option value={profile}>{VAT_PROFILE_META[profile].label}</option>}
          </For>
        </select>
      </div>

      <div class="sm:col-span-2">
        <label
          for={`bbva-category-${props.entryId}`}
          class="block text-[11px] font-medium text-stone-600"
        >
          Tipo de gasto (Categoría)
        </label>
        <select
          id={`bbva-category-${props.entryId}`}
          aria-label="Tipo de gasto"
          value={props.draft.expenseCategory}
          onChange={(e) =>
            props.onUpdateDraft({ expenseCategory: e.currentTarget.value as BbvaExpenseCategory })
          }
          class="mt-1 w-full rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs text-stone-900 focus:border-[#56ab29] focus:outline-none"
        >
          <For each={BBVA_EXPENSE_CATEGORIES}>
            {(cat) => <option value={cat}>{EXPENSE_CATEGORY_META[cat].label}</option>}
          </For>
        </select>
      </div>

      <div class="sm:col-span-1">
        <label
          for={`bbva-supplier-${props.entryId}`}
          class="block text-[11px] font-medium text-stone-600"
        >
          Proveedor
        </label>
        <input
          id={`bbva-supplier-${props.entryId}`}
          type="text"
          placeholder="Nombre proveedor"
          value={props.draft.supplierName}
          onInput={(e) => props.onUpdateDraft({ supplierName: e.currentTarget.value })}
          class="mt-1 w-full rounded-lg border border-stone-200 bg-white px-2 py-1.5 text-xs text-stone-900 focus:border-[#56ab29] focus:outline-none"
        />
      </div>
    </>
  );
}

function BbvaAmountAndNoteFields(props: {
  entryId: string;
  draft: BbvaTaxDraft;
  onUpdateDraft: (patch: Partial<BbvaTaxDraft>) => void;
}) {
  return (
    <>
      <div>
        <label
          for={`bbva-base-${props.entryId}`}
          class="block text-[11px] font-medium text-stone-600"
        >
          Base exacta € (opc.)
        </label>
        <input
          id={`bbva-base-${props.entryId}`}
          type="text"
          inputMode="decimal"
          placeholder="Auto"
          value={props.draft.customBase}
          onInput={(e) => props.onUpdateDraft({ customBase: e.currentTarget.value })}
          class="mt-1 w-full rounded-lg border border-stone-200 bg-white px-2 py-1 text-xs text-stone-900 focus:border-[#56ab29] focus:outline-none"
        />
      </div>

      <div>
        <label
          for={`bbva-vat-${props.entryId}`}
          class="block text-[11px] font-medium text-stone-600"
        >
          IVA exacto € (opc.)
        </label>
        <input
          id={`bbva-vat-${props.entryId}`}
          type="text"
          inputMode="decimal"
          placeholder="Auto"
          value={props.draft.customVat}
          onInput={(e) => props.onUpdateDraft({ customVat: e.currentTarget.value })}
          class="mt-1 w-full rounded-lg border border-stone-200 bg-white px-2 py-1 text-xs text-stone-900 focus:border-[#56ab29] focus:outline-none"
        />
      </div>

      <div>
        <label
          for={`bbva-note-${props.entryId}`}
          class="block text-[11px] font-medium text-stone-600"
        >
          Nota
        </label>
        <input
          id={`bbva-note-${props.entryId}`}
          type="text"
          placeholder="Ej: Factura mixta"
          value={props.draft.supplierNote}
          onInput={(e) => props.onUpdateDraft({ supplierNote: e.currentTarget.value })}
          class="mt-1 w-full rounded-lg border border-stone-200 bg-white px-2 py-1 text-xs text-stone-900 focus:border-[#56ab29] focus:outline-none"
        />
      </div>
    </>
  );
}

export function BbvaEntryInlineEditor(props: BbvaEntryInlineEditorProps) {
  return (
    <div class="mt-2.5 ml-7 space-y-2 rounded-xl border border-stone-200 bg-stone-50 p-3 text-xs">
      <div class="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <BbvaClassificationFields
          entryId={props.entry.id}
          draft={props.draft}
          onUpdateDraft={props.onUpdateDraft}
        />
        <BbvaAmountAndNoteFields
          entryId={props.entry.id}
          draft={props.draft}
          onUpdateDraft={props.onUpdateDraft}
        />
      </div>

      <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div class="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => props.onOpenRulesModal(suggestSupplierPattern(props.entry.description))}
            class="cursor-pointer rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-medium text-indigo-800 hover:bg-indigo-100"
          >
            Crear regla proveedor
          </button>
          <Show when={props.entry.vatSource === "manual"}>
            <button
              type="button"
              disabled={props.isBusy}
              onClick={() => props.onResetAuto(props.entry)}
              class="cursor-pointer rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-[11px] font-medium text-stone-600 hover:bg-stone-100"
            >
              Restaurar auto
            </button>
          </Show>
        </div>

        <div class="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => props.onCancel()}
            class="cursor-pointer rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-[11px] font-medium text-stone-600 hover:bg-stone-100"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={props.isBusy}
            onClick={() => props.onSave(props.entry)}
            class="cursor-pointer rounded-lg bg-[#56ab29] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#499322] disabled:opacity-50"
          >
            {props.isBusy ? "Guardando..." : "Guardar IVA"}
          </button>
        </div>
      </div>
    </div>
  );
}
