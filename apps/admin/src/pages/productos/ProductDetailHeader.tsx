import type { AdminProductDetail } from "@in-and-out/domain";
import { Show } from "solid-js";
import { LocaleTabs, type AdminEditorLocale } from "../../components/shared/LocaleTabs";

export interface ProductDetailHeaderProps {
  isCreating: boolean;
  selectedProduct: AdminProductDetail | null;
  locale: AdminEditorLocale;
  onLocaleChange: (locale: AdminEditorLocale) => void;
  hasEnglishContent: boolean;
  confirmDelete: boolean;
  deleting: boolean;
  onRequestDelete: () => void;
  onCancelDelete: () => void;
  onConfirmDelete: () => void;
}

export function ProductDetailHeader(props: ProductDetailHeaderProps) {
  return (
    <div class="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-4">
      <div>
        <h2 class="text-lg font-bold text-stone-900">
          {props.isCreating ? "Nuevo producto" : props.selectedProduct?.title}
        </h2>
        <Show when={!props.isCreating && props.selectedProduct}>
          {(prd) => (
            <p class="text-xs text-stone-500">
              Identificador: <span class="font-mono">{prd().id}</span> · {prd().brand}
            </p>
          )}
        </Show>
      </div>

      <div class="flex items-center gap-2">
        <LocaleTabs
          value={props.locale}
          onChange={props.onLocaleChange}
          hasEnglishContent={props.hasEnglishContent}
        />

        <Show when={!props.isCreating && props.selectedProduct}>
          <Show
            when={props.confirmDelete}
            fallback={
              <button
                type="button"
                onClick={() => props.onRequestDelete()}
                class="cursor-pointer rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
              >
                Eliminar
              </button>
            }
          >
            <button
              type="button"
              disabled={props.deleting}
              onClick={() => props.onConfirmDelete()}
              class="cursor-pointer rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
            >
              {props.deleting ? "Eliminando..." : "Confirmar"}
            </button>
            <button
              type="button"
              onClick={() => props.onCancelDelete()}
              class="cursor-pointer rounded-xl border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-700"
            >
              Cancelar
            </button>
          </Show>
        </Show>
      </div>
    </div>
  );
}
