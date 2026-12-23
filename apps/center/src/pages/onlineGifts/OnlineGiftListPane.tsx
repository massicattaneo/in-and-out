import type { DesktopPendingOnlineGift } from "@in-and-out/domain";
import { A } from "@solidjs/router";
import { For, onMount, Show } from "solid-js";
import { formatCurrencyEur } from "../cashDateUtils";
import { formatGiftBuyerName, formatGiftPurchaseDate } from "./onlineGiftFormatters";

interface OnlineGiftListCardProps {
  gift: DesktopPendingOnlineGift;
  selected: boolean;
  onSelect: (giftId: string) => void;
}

function OnlineGiftListCard(props: OnlineGiftListCardProps) {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => props.onSelect(props.gift.giftId)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          props.onSelect(props.gift.giftId);
        }
      }}
      class={`cursor-pointer rounded-xl border px-3 py-2.5 text-left transition ${
        props.selected
          ? "border-[#56ab29] bg-[#111111] text-white shadow-xs"
          : "border-stone-200/70 bg-stone-50/50 text-stone-900 hover:border-stone-300 hover:bg-stone-100/70"
      }`}
    >
      <div class="flex items-start justify-between gap-2">
        <div class="min-w-0 text-xs">
          <p class={props.selected ? "text-stone-300" : "text-stone-500"}>
            <span class="font-semibold uppercase">Comprado:</span>{" "}
            {formatGiftPurchaseDate(props.gift.timestamp)}
          </p>
          <p class="mt-0.5 truncate">
            <span
              class={`font-semibold uppercase ${
                props.selected ? "text-stone-300" : "text-stone-500"
              }`}
            >
              Por:
            </span>{" "}
            <Show when={props.gift.buyer} fallback={<span>Cliente desconocido</span>}>
              {(buyer) => (
                <A
                  href={`/clientes/${buyer().id}`}
                  onClick={(e) => e.stopPropagation()}
                  class={`font-medium underline-offset-2 hover:underline ${
                    props.selected ? "text-[#b6e49b]" : "text-[#36671b]"
                  }`}
                >
                  {formatGiftBuyerName(props.gift)}
                </A>
              )}
            </Show>
          </p>
          <p class="mt-0.5 truncate text-sm font-semibold">
            <span
              class={`text-xs font-semibold uppercase ${
                props.selected ? "text-stone-300" : "text-stone-500"
              }`}
            >
              Para:
            </span>{" "}
            {props.gift.recipientName || "Sin nombre"}
          </p>
        </div>

        <div class="flex shrink-0 flex-col items-end gap-1">
          <Show when={props.gift.amountEur > 0}>
            <span
              class={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                props.selected ? "bg-white/15 text-white" : "bg-white text-stone-700"
              }`}
            >
              {formatCurrencyEur(props.gift.amountEur)}
            </span>
          </Show>
          <Show when={props.gift.expired}>
            <span class="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 uppercase">
              Caducado
            </span>
          </Show>
        </div>
      </div>
    </div>
  );
}

export interface OnlineGiftListPaneProps {
  totalCount: number;
  filteredGifts: DesktopPendingOnlineGift[];
  selectedGiftId: string | undefined;
  loading: boolean;
  error: string | null;
  searchQuery: string;
  onSearchQueryChange: (query: string) => void;
  onRefresh: () => void;
  onSelectGift: (giftId: string) => void;
}

export function OnlineGiftListPane(props: OnlineGiftListPaneProps) {
  let searchInputRef: HTMLInputElement | undefined;

  onMount(() => {
    queueMicrotask(() => searchInputRef?.focus());
  });

  return (
    <div class="flex min-h-0 flex-col gap-2.5 lg:w-[400px] lg:shrink-0">
      <div class="flex flex-col gap-2 rounded-xl border border-stone-200/80 bg-white p-3 shadow-xs">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <h1 class="text-sm font-semibold tracking-tight text-stone-900">Regalos online</h1>
            <span class="rounded-full bg-[#f2f9ee] px-2 py-0.5 text-xs font-semibold text-[#36671b]">
              {props.totalCount}
            </span>
          </div>
          <button
            type="button"
            disabled={props.loading}
            onClick={() => props.onRefresh()}
            class="cursor-pointer rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 transition hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {props.loading ? "Cargando..." : "Actualizar"}
          </button>
        </div>

        <div class="relative">
          <svg
            viewBox="0 0 20 20"
            fill="currentColor"
            aria-hidden="true"
            class="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-stone-400"
          >
            <path
              fill-rule="evenodd"
              d="M9 3.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11ZM2 9a7 7 0 1 1 12.452 4.391l3.328 3.329a.75.75 0 1 1-1.06 1.06l-3.329-3.328A7 7 0 0 1 2 9Z"
              clip-rule="evenodd"
            />
          </svg>
          <input
            ref={searchInputRef}
            type="search"
            aria-label="Buscar entre los regalos"
            value={props.searchQuery}
            onInput={(e) => props.onSearchQueryChange(e.currentTarget.value)}
            placeholder="Buscar entre los regalos..."
            class="w-full rounded-lg border border-stone-300 bg-stone-50/70 py-1.5 pr-3 pl-8 text-xs text-stone-900 transition placeholder:text-stone-400 focus:border-[#56ab29] focus:bg-white focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none"
          />
        </div>
      </div>

      <Show when={props.error}>
        {(err) => (
          <div
            role="alert"
            class="flex items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
          >
            <span>{err()}</span>
            <button
              type="button"
              onClick={() => props.onRefresh()}
              class="shrink-0 cursor-pointer rounded bg-rose-900 px-2.5 py-1 font-medium text-white hover:bg-rose-800"
            >
              Reintentar
            </button>
          </div>
        )}
      </Show>

      <div class="min-h-0 flex-1 overflow-y-auto rounded-xl border border-stone-200/80 bg-white p-2 shadow-xs">
        <Show
          when={!props.loading}
          fallback={<p class="p-4 text-center text-xs text-stone-500">Cargando regalos...</p>}
        >
          <Show
            when={props.filteredGifts.length > 0}
            fallback={
              <p class="p-6 text-center text-xs text-stone-500">
                {props.totalCount === 0
                  ? "Ningún regalo online pendiente."
                  : "No hay regalos que coincidan con la búsqueda."}
              </p>
            }
          >
            <div class="space-y-1.5">
              <For each={props.filteredGifts}>
                {(gift) => (
                  <OnlineGiftListCard
                    gift={gift}
                    selected={props.selectedGiftId === gift.giftId}
                    onSelect={(giftId) => props.onSelectGift(giftId)}
                  />
                )}
              </For>
            </div>
          </Show>
        </Show>
      </div>
    </div>
  );
}
