import {
  formatEur,
  type DesktopCatalogFinderItem,
  type DesktopCatalogFinderItemType,
} from "@in-and-out/domain";
import { createMemo, createSignal, For, Show } from "solid-js";
import { formatShortSpanishDate, getMadridDateTimeParts } from "./cashDateUtils";

function foldAccents(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function formatEndsIn(toMs: number, nowMs: number): string {
  const diffDays = Math.max(0, Math.ceil((toMs - nowMs) / 86_400_000));
  if (diffDays === 0) return "hoy";
  if (diffDays === 1) return "en 1 día";
  return `en ${diffDays} días`;
}

const ITEM_BUTTON_CLASSES: Record<DesktopCatalogFinderItemType, string> = {
  promotions: "bg-purple-600 text-white hover:bg-purple-700",
  bonusCards: "bg-amber-500 text-white hover:bg-amber-600",
  treatments: "bg-[#56ab29] text-white hover:bg-[#499322]",
  products: "border border-stone-300 bg-white text-stone-800 hover:bg-stone-50",
};

function renderItemIcon(type: DesktopCatalogFinderItemType) {
  if (type === "promotions" || type === "bonusCards") {
    return (
      <svg viewBox="0 0 24 24" class="h-5 w-5" fill="currentColor" aria-hidden="true">
        <path d="M21.41 11.58l-9-9C12.05 2.22 11.55 2 11 2H4c-1.1 0-2 .9-2 2v7c0 .55.22 1.05.59 1.42l9 9c.36.36.86.58 1.41.58s1.05-.22 1.41-.59l7-7c.37-.36.59-.86.59-1.41s-.23-1.06-.59-1.42zM5.5 7C4.67 7 4 6.33 4 5.5S4.67 4 5.5 4 7 4.67 7 5.5 6.33 7 5.5 7z" />
      </svg>
    );
  }
  if (type === "products") {
    return (
      <svg viewBox="0 0 24 24" class="h-5 w-5" fill="currentColor" aria-hidden="true">
        <path d="M18 6h-2c0-2.21-1.79-4-4-4S8 3.79 8 6H6c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2zm-6-2c1.1 0 2 .9 2 2h-4c0-1.1.9-2 2-2zm6 16H6V8h2v2c0 .55.45 1 1 1s1-.45 1-1V8h4v2c0 .55.45 1 1 1s1-.45 1-1V8h2v12z" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" class="h-5 w-5" fill="currentColor" aria-hidden="true">
      <path d="M12 2l2.4 7.4h7.6l-6.15 4.47 2.35 7.43L12 16.84 5.8 21.3l2.35-7.43L2 9.4h7.6L12 2z" />
    </svg>
  );
}

export interface ClientFinderSidebarProps {
  items: readonly DesktopCatalogFinderItem[];
  loading?: boolean;
  onItemAction: (item: DesktopCatalogFinderItem) => void;
}

/** Right sidebar catalog finder in `/clientes/:id` for adding treatments/products or selling bonuses/promos. */
export function ClientFinderSidebar(props: ClientFinderSidebarProps) {
  const [query, setQuery] = createSignal("");

  const filteredItems = createMemo(() => {
    const words = foldAccents(query()).trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) return props.items;
    return props.items.filter((item) => {
      const target = foldAccents(item.label);
      return words.every((word) => target.includes(word));
    });
  });

  const promoLabel = (item: DesktopCatalogFinderItem) => {
    if (item.type !== "promotions" || !item.promoFrom || !item.promoTo) return "";
    const nowMs = Date.now();
    if (item.promoFrom <= nowMs && item.promoTo >= nowMs) {
      return ` [termina ${formatEndsIn(item.promoTo, nowMs)}]`;
    }
    if (item.promoTo < nowMs) {
      return " [terminada]";
    }
    return ` Empieza ${formatShortSpanishDate(getMadridDateTimeParts(item.promoFrom).dateStr)}`;
  };

  return (
    <aside
      aria-label="Catálogo de tratamientos, bonos y productos"
      class="flex h-96 min-h-0 w-full shrink-0 flex-col rounded-xl border border-stone-200/80 bg-white p-2.5 shadow-xs lg:h-full lg:w-[320px] xl:w-[360px]"
    >
      <div class="mb-2 shrink-0">
        <input
          type="text"
          aria-label="Tratamientos, bonos, productos"
          placeholder="Tratamientos, bonos, productos ..."
          value={query()}
          onFocus={(e) => e.currentTarget.select()}
          onInput={(e) => setQuery(e.currentTarget.value)}
          class="w-full rounded-lg border-2 border-[#56ab29]/80 bg-white px-3 py-1.5 text-sm text-stone-900 transition placeholder:text-stone-400 focus:border-[#56ab29] focus:outline-none"
        />
      </div>

      <div class="min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-0.5">
        <Show
          when={!props.loading}
          fallback={<p class="p-3 text-xs text-stone-500">Cargando catálogo...</p>}
        >
          <Show
            when={filteredItems().length > 0}
            fallback={<p class="p-3 text-xs text-stone-500">No se encontraron artículos.</p>}
          >
            <For each={filteredItems()}>
              {(item) => (
                <div class="flex items-center gap-2.5 rounded-xl bg-stone-100 px-2.5 py-2 transition hover:bg-stone-200/70">
                  <button
                    type="button"
                    aria-label={`Añadir ${item.label}`}
                    disabled={item.disabled}
                    onClick={() => props.onItemAction(item)}
                    class={`flex h-9 w-12 shrink-0 cursor-pointer items-center justify-center rounded-lg shadow-xs transition disabled:cursor-not-allowed disabled:opacity-40 ${ITEM_BUTTON_CLASSES[item.type]}`}
                  >
                    {renderItemIcon(item.type)}
                  </button>

                  <div class="min-w-0 flex-1 leading-tight">
                    <div class="truncate text-[13px] font-medium text-stone-900">
                      <Show when={item.type === "promotions"}>PROMO: </Show>
                      {item.label}
                    </div>
                    <div class="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-stone-500">
                      <Show when={item.cart.length > 0 && item.price > 0}>
                        <span class="tabular-nums">{formatEur(item.price)}</span>
                      </Show>
                      <Show when={item.type === "promotions"}>
                        <span class="text-purple-600">{promoLabel(item)}</span>
                      </Show>
                      <Show when={item.type === "treatments"}>
                        <span class="text-sky-700">
                          {item.active ? "[visible online]" : ""}{" "}
                          {item.canBookOnline ? "[reserva online]" : ""}
                        </span>
                      </Show>
                      <Show when={item.type === "products"}>
                        <span class={item.available ? "text-purple-600" : "text-rose-600"}>
                          {item.available ? item.quantity || "Disponible" : "No disponible"}
                        </span>
                      </Show>
                    </div>
                  </div>
                </div>
              )}
            </For>
          </Show>
        </Show>
      </div>
    </aside>
  );
}
