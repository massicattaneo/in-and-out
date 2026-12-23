import { formatEur, type AdminBonusDetail } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import { getBonusStatusBadge } from "./bonusFormDraft";

export interface BonosSidebarProps {
  bonuses: AdminBonusDetail[];
  selectedId: string | null;
  search: string;
  loading: boolean;
  loadError: string | null;
  nowMs: number;
  onStartNew: () => void;
  onSearchChange: (value: string) => void;
  onRetryLoad: () => void;
  onSelectBonus: (bonus: AdminBonusDetail) => void;
}

export function BonosSidebar(props: BonosSidebarProps) {
  return (
    <div class="flex h-full min-h-0 flex-col">
      <div class="space-y-2.5 border-b border-stone-200 p-4">
        <div class="flex items-center justify-between gap-2">
          <h1 class="text-base font-bold text-stone-900">Bonos</h1>
          <button
            type="button"
            onClick={() => props.onStartNew()}
            class="cursor-pointer rounded-xl bg-[#56ab29] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#499322]"
          >
            + Nuevo
          </button>
        </div>
        <input
          type="text"
          value={props.search}
          onInput={(e) => props.onSearchChange(e.currentTarget.value)}
          placeholder="Buscar bono..."
          class="w-full rounded-xl border border-stone-300 bg-stone-50/60 px-3 py-2 text-xs text-stone-900 placeholder:text-stone-400 focus:border-[#56ab29] focus:bg-white focus:outline-none"
        />
      </div>

      <div class="min-h-0 flex-1 overflow-y-auto p-2">
        <Show when={props.loadError}>
          {(err) => (
            <div class="m-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
              <div>{err()}</div>
              <button
                type="button"
                onClick={() => props.onRetryLoad()}
                class="mt-2 cursor-pointer rounded-lg bg-rose-900 px-2.5 py-1 text-[11px] font-medium text-white"
              >
                Reintentar
              </button>
            </div>
          )}
        </Show>

        <Show
          when={!props.loading}
          fallback={<p class="p-4 text-xs text-stone-500">Cargando bonos...</p>}
        >
          <div class="space-y-1">
            <For each={props.bonuses}>
              {(bonus) => {
                const isSelected = () => props.selectedId === bonus.id;
                const statusLabel = () => getBonusStatusBadge(bonus, props.nowMs);
                return (
                  <button
                    type="button"
                    onClick={() => props.onSelectBonus(bonus)}
                    class={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition ${
                      isSelected()
                        ? "border-[#56ab29] bg-[#f2f9ee] text-stone-950 shadow-2xs"
                        : "border-transparent bg-white text-stone-800 hover:bg-stone-50"
                    }`}
                  >
                    <div class="min-w-0">
                      <div class="truncate text-xs font-semibold text-stone-900">{bonus.title}</div>
                      <div class="truncate text-[11px] text-stone-500">
                        {formatEur(bonus.price)} · {bonus.fromDate} → {bonus.toDate}
                      </div>
                    </div>
                    <span
                      class={`shrink-0 rounded-full px-2 py-0.5 text-[9px] font-semibold ${statusLabel().cls}`}
                    >
                      {statusLabel().text}
                    </span>
                  </button>
                );
              }}
            </For>
          </div>
        </Show>
      </div>
    </div>
  );
}
