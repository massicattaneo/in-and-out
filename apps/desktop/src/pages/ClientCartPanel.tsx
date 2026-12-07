import type { DesktopCatalogFinderItem } from "@in-and-out/domain";
import { createMemo, For, Show } from "solid-js";
import { formatCurrencyEur } from "./cashDateUtils";

export interface ClientCartPanelProps {
  items: readonly DesktopCatalogFinderItem[];
  onRemoveAt: (index: number) => void;
  onClear: () => void;
  onCreateCustomBonus: () => void;
  onConfirmPurchase: () => void;
}

/** Pending purchase cart panel (`COMPRAS PENDIENTE:`) shown when treatments/products are queued from Finder. */
export function ClientCartPanel(props: ClientCartPanelProps) {
  const totalEur = createMemo(
    () => Math.round(props.items.reduce((sum, item) => sum + item.price, 0) * 100) / 100,
  );
  const areOnlyTreatments = createMemo(
    () => props.items.length > 0 && props.items.every((item) => item.type === "treatments"),
  );

  return (
    <Show when={props.items.length > 0}>
      <section
        aria-label="Compras pendientes"
        class="rounded-xl border border-[#56ab29]/35 bg-white px-3.5 py-2.5 shadow-xs"
      >
        <div class="flex items-center justify-between gap-2 border-b border-stone-200 pb-1.5">
          <h3 class="text-xs font-semibold tracking-wide text-stone-800 uppercase">
            COMPRAS PENDIENTE:
          </h3>
          <button
            type="button"
            aria-label="Vaciar compras pendientes"
            onClick={() => props.onClear()}
            class="flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-stone-400 transition hover:bg-stone-100 hover:text-stone-700"
          >
            ✕
          </button>
        </div>

        <div class="mt-2 space-y-1">
          <For each={props.items}>
            {(item, index) => (
              <div class="flex items-center gap-2 text-xs text-stone-800">
                <button
                  type="button"
                  aria-label={`Quitar ${item.label}`}
                  onClick={() => props.onRemoveAt(index())}
                  class="flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded text-stone-400 hover:bg-rose-50 hover:text-rose-600"
                >
                  ✕
                </button>
                <span class="min-w-0 flex-1 truncate">
                  <strong class="font-semibold">
                    {item.id.startsWith("TRT-") ? "TRATAMIENTO" : "PRODUCTO"}:
                  </strong>{" "}
                  {item.label}
                </span>
                <span class="shrink-0 font-medium tabular-nums">
                  {formatCurrencyEur(item.price)}
                </span>
              </div>
            )}
          </For>
        </div>

        <div class="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-stone-200 pt-2">
          <div class="flex flex-wrap items-center gap-2">
            <Show when={areOnlyTreatments()}>
              <button
                type="button"
                onClick={() => props.onCreateCustomBonus()}
                class="cursor-pointer rounded-lg bg-[#56ab29] px-3 py-1.5 text-xs font-semibold text-white uppercase transition hover:bg-[#499322]"
              >
                CREA BONO
              </button>
            </Show>
            <button
              type="button"
              onClick={() => props.onConfirmPurchase()}
              class="cursor-pointer rounded-lg bg-[#56ab29] px-3 py-1.5 text-xs font-semibold text-white uppercase transition hover:bg-[#499322]"
            >
              CONFIRMA COMPRA
            </button>
          </div>

          <div class="flex items-baseline gap-2">
            <span class="text-xs font-medium text-stone-600 uppercase">TOTAL:</span>
            <span class="text-lg font-semibold text-[#56ab29] tabular-nums">
              {formatCurrencyEur(totalEur())}
            </span>
          </div>
        </div>
      </section>
    </Show>
  );
}
