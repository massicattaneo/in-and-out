import type { DesktopApiClient } from "@in-and-out/api-client";
import type { DesktopCatalogFinderItem } from "@in-and-out/domain";
import { createEffect, createMemo, createSignal, For, Show } from "solid-js";
import { formatCurrencyEur } from "../cashDateUtils";

export interface CashQuickSaleFinderProps {
  visible: boolean;
  desktopClient: DesktopApiClient;
  onSelectItem: (item: DesktopCatalogFinderItem) => void;
}

function foldAccents(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function getCatalogBadgeClass(type: DesktopCatalogFinderItem["type"]): string {
  if (type === "treatments") return "bg-[#56ab29] text-white";
  if (type === "bonusCards") return "bg-amber-500 text-white";
  return "border border-stone-300 bg-white text-stone-700";
}

function getCatalogBadgeLetter(type: DesktopCatalogFinderItem["type"]): string {
  if (type === "treatments") return "T";
  if (type === "bonusCards") return "B";
  return "P";
}

function isQuickSaleCatalogItem(item: DesktopCatalogFinderItem): boolean {
  return item.type === "treatments" || item.type === "products" || item.type === "bonusCards";
}

export function CashQuickSaleFinder(props: CashQuickSaleFinderProps) {
  const [catalogItems, setCatalogItems] = createSignal<DesktopCatalogFinderItem[]>([]);
  const [catalogLoaded, setCatalogLoaded] = createSignal(false);
  const [loadingCatalog, setLoadingCatalog] = createSignal(false);
  const [quickFinderQuery, setQuickFinderQuery] = createSignal("");

  createEffect(() => {
    if (!props.visible || catalogLoaded() || loadingCatalog()) return;
    setLoadingCatalog(true);
    void props.desktopClient.clients.catalog
      .query()
      .then((res) => {
        setCatalogItems(res.items.filter(isQuickSaleCatalogItem));
        setCatalogLoaded(true);
      })
      .catch(() => {
        // Non-blocking: quick-sale finder remains optional if catalog fails to load
      })
      .finally(() => {
        setLoadingCatalog(false);
      });
  });

  const filteredQuickSaleItems = createMemo(() => {
    const words = foldAccents(quickFinderQuery()).trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) return catalogItems();
    return catalogItems().filter((item) => {
      const target = foldAccents(item.label);
      return words.every((word) => target.includes(word));
    });
  });

  return (
    <Show when={props.visible}>
      <section
        aria-label="Venta rápida"
        class="flex max-h-64 shrink-0 flex-col rounded-xl border border-stone-200/80 bg-white p-2.5 shadow-xs"
      >
        <input
          type="text"
          aria-label="Busca tratamientos, bonos, productos"
          placeholder="Busca tratamientos, bonos, productos"
          value={quickFinderQuery()}
          onFocus={(e) => e.currentTarget.select()}
          onInput={(e) => setQuickFinderQuery(e.currentTarget.value)}
          class="w-full shrink-0 rounded-lg border-2 border-[#56ab29]/80 bg-white px-2.5 py-1.5 text-xs text-stone-900 transition placeholder:text-stone-400 focus:border-[#56ab29] focus:outline-none"
        />

        <div class="mt-2 min-h-0 flex-1 space-y-1 overflow-y-auto pr-0.5">
          <Show
            when={!loadingCatalog()}
            fallback={<p class="px-2 py-2 text-xs text-stone-500">Cargando catálogo...</p>}
          >
            <Show
              when={filteredQuickSaleItems().length > 0}
              fallback={
                <p class="px-2 py-2 text-xs text-stone-500">
                  No se encontraron tratamientos, bonos o productos.
                </p>
              }
            >
              <For each={filteredQuickSaleItems()}>
                {(item) => {
                  const displayPrice = item.price > 0 ? item.price : item.credit;
                  return (
                    <button
                      type="button"
                      disabled={item.disabled}
                      onClick={() => props.onSelectItem(item)}
                      class="flex w-full cursor-pointer items-center gap-2 rounded-lg bg-stone-100 px-2 py-1.5 text-left transition hover:bg-stone-200/75 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <span
                        class={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[10px] font-bold uppercase ${getCatalogBadgeClass(item.type)}`}
                        aria-hidden="true"
                      >
                        {getCatalogBadgeLetter(item.type)}
                      </span>
                      <span class="min-w-0 flex-1 truncate text-xs font-medium text-stone-900">
                        {item.label}
                      </span>
                      <span class="shrink-0 text-xs font-semibold text-stone-700 tabular-nums">
                        {formatCurrencyEur(displayPrice)}
                      </span>
                    </button>
                  );
                }}
              </For>
            </Show>
          </Show>
        </div>
      </section>
    </Show>
  );
}
