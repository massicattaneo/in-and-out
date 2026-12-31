import { roundCurrency, type DesktopCashEntry } from "@in-and-out/domain";
import { createMemo, For, Show } from "solid-js";
import { formatCurrencyEur, formatShortSpanishDate, getTodayMadridDateStr } from "../cashDateUtils";
import { CashMovementRow } from "./CashMovementRow";

export type CashFilterTab = "all" | "efectivo" | "tarjeta" | "outflows" | "online";

export interface CashMovementsSectionProps {
  selectedDate: string;
  isSelectedToday: boolean;
  loading: boolean;
  error: string | null;
  entries: readonly DesktopCashEntry[];
  canCreateEntry: boolean;
  isMultipleCenter: boolean;
  centerColorMap: ReadonlyMap<string, string>;
  activeTab: CashFilterTab;
  filterQuery: string;
  onTabChange: (tab: CashFilterTab) => void;
  onFilterQueryChange: (q: string) => void;
  onRetry: () => void;
  onCreateEntry: () => void;
  onCreateDeposit: () => void;
  onSelectDate: (nextDate: string) => void;
  onOpenClient: (clientId: string) => void;
  onOpenBooking: (workerId: string, bookingId: string) => void;
  onEditEntry: (entry: DesktopCashEntry) => void;
  onRequestDeleteEntry: (entry: DesktopCashEntry) => void;
}

function matchesCashFilter(entry: DesktopCashEntry, tab: CashFilterTab): boolean {
  if (tab === "all") return true;
  if (tab === "efectivo") return entry.amount >= 0 && entry.type === "efectivo";
  if (tab === "tarjeta") return entry.amount >= 0 && entry.type === "tarjeta";
  if (tab === "outflows") return entry.amount < 0;
  return entry.user === "online" || entry.type === "sabadell" || entry.type === "stripe";
}

function matchesCashQuery(entry: DesktopCashEntry, query: string): boolean {
  if (!query) return true;
  const q = query.toLowerCase();
  const haystack = [
    entry.description,
    entry.clientName,
    entry.billNumber ?? "",
    entry.bookingWorkerLabel ?? "",
    entry.timeLabel,
    entry.user,
  ]
    .join(" ")
    .toLowerCase();
  return haystack.includes(q);
}

function CashFilterToolbar(props: {
  entries: readonly DesktopCashEntry[];
  filteredCount: number;
  filteredSubtotal: number;
  activeTab: CashFilterTab;
  query: string;
  onTabChange: (tab: CashFilterTab) => void;
  onQueryChange: (q: string) => void;
}) {
  const counts = createMemo(() => {
    let efectivo = 0;
    let tarjeta = 0;
    let outflows = 0;
    let online = 0;
    for (const e of props.entries) {
      if (e.amount < 0) outflows += 1;
      else if (e.type === "efectivo") efectivo += 1;
      else if (e.type === "tarjeta") tarjeta += 1;
      if (e.user === "online" || e.type === "sabadell" || e.type === "stripe") online += 1;
    }
    return { total: props.entries.length, efectivo, tarjeta, outflows, online };
  });

  const pillClass = (active: boolean) =>
    active
      ? "cursor-pointer rounded-full bg-stone-900 px-2.5 py-1 text-[11px] font-semibold text-white transition"
      : "cursor-pointer rounded-full border border-stone-200 bg-white px-2.5 py-1 text-[11px] font-medium text-stone-600 transition hover:border-stone-300 hover:text-stone-900";

  return (
    <div class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200/80 bg-white px-3 py-2 shadow-xs">
      <div class="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          aria-pressed={props.activeTab === "all"}
          onClick={() => props.onTabChange("all")}
          class={pillClass(props.activeTab === "all")}
        >
          Todos ({counts().total})
        </button>
        <Show when={counts().efectivo > 0 || props.activeTab === "efectivo"}>
          <button
            type="button"
            aria-pressed={props.activeTab === "efectivo"}
            onClick={() => props.onTabChange("efectivo")}
            class={pillClass(props.activeTab === "efectivo")}
          >
            Efectivo ({counts().efectivo})
          </button>
        </Show>
        <Show when={counts().tarjeta > 0 || props.activeTab === "tarjeta"}>
          <button
            type="button"
            aria-pressed={props.activeTab === "tarjeta"}
            onClick={() => props.onTabChange("tarjeta")}
            class={pillClass(props.activeTab === "tarjeta")}
          >
            Tarjeta ({counts().tarjeta})
          </button>
        </Show>
        <Show when={counts().outflows > 0 || props.activeTab === "outflows"}>
          <button
            type="button"
            aria-pressed={props.activeTab === "outflows"}
            onClick={() => props.onTabChange("outflows")}
            class={pillClass(props.activeTab === "outflows")}
          >
            Salidas ({counts().outflows})
          </button>
        </Show>
        <Show when={counts().online > 0 || props.activeTab === "online"}>
          <button
            type="button"
            aria-pressed={props.activeTab === "online"}
            onClick={() => props.onTabChange("online")}
            class={pillClass(props.activeTab === "online")}
          >
            Online ({counts().online})
          </button>
        </Show>
      </div>

      <div class="flex w-full flex-wrap items-center justify-end gap-2 sm:w-auto">
        <span
          aria-label="Subtotal filtrado"
          class={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold tabular-nums ${
            props.filteredSubtotal < 0
              ? "border-rose-200 bg-rose-50 text-rose-700"
              : props.filteredSubtotal > 0
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-stone-200 bg-stone-50 text-stone-600"
          }`}
        >
          <span class="font-medium opacity-75">Subtotal ({props.filteredCount}):</span>
          <span>{formatCurrencyEur(props.filteredSubtotal)}</span>
        </span>

        <div class="relative w-full sm:w-52">
          <input
            type="search"
            aria-label="Filtrar movimientos de caja"
            value={props.query}
            onInput={(e) => props.onQueryChange(e.currentTarget.value)}
            placeholder="Filtrar descripción, clienta..."
            class="w-full rounded-lg border border-stone-200 bg-stone-50/70 py-1 pr-7 pl-2.5 text-xs text-stone-900 placeholder:text-stone-400 focus:border-[#56ab29] focus:bg-white focus:outline-none"
          />
          <Show when={props.query}>
            <button
              type="button"
              aria-label="Limpiar filtro de caja"
              onClick={() => props.onQueryChange("")}
              class="absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer text-xs text-stone-400 hover:text-stone-700"
            >
              ×
            </button>
          </Show>
        </div>
      </div>
    </div>
  );
}

export function CashMovementsSection(props: CashMovementsSectionProps) {
  const filteredEntries = createMemo(() => {
    const tab = props.activeTab;
    const q = props.filterQuery.trim();
    return props.entries.filter(
      (entry) => matchesCashFilter(entry, tab) && matchesCashQuery(entry, q),
    );
  });

  const filteredSubtotal = createMemo(() =>
    roundCurrency(filteredEntries().reduce((sum, entry) => sum + entry.amount, 0)),
  );

  return (
    <section
      aria-label="Movimientos de caja"
      class="flex min-h-64 min-w-0 flex-1 flex-col gap-2.5 lg:min-h-0"
    >
      <Show when={props.error}>
        {(err) => (
          <div class="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
            <span>{err()}</span>
            <button
              type="button"
              onClick={() => props.onRetry()}
              class="shrink-0 cursor-pointer rounded bg-rose-900 px-2.5 py-1 font-medium text-white hover:bg-rose-800"
            >
              Reintentar
            </button>
          </div>
        )}
      </Show>

      <div class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200/80 bg-white px-3 py-2 shadow-xs">
        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!props.canCreateEntry}
            onClick={() => props.onCreateEntry()}
            class="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#56ab29] px-3 py-1.5 text-xs font-semibold tracking-wide text-white uppercase shadow-xs transition hover:bg-[#499322] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <span aria-hidden="true">+</span>
            <span>CAJA</span>
          </button>

          <button
            type="button"
            disabled={!props.canCreateEntry}
            onClick={() => props.onCreateDeposit()}
            class="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-stone-300 bg-stone-50 px-3 py-1.5 text-xs font-semibold tracking-wide text-stone-800 uppercase transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <span aria-hidden="true">+</span>
            <span>DEPOSITO</span>
          </button>
        </div>

        <div class="flex items-center gap-2">
          <Show when={!props.loading}>
            <span class="rounded-full border border-stone-200 bg-stone-50 px-2 py-0.5 text-[11px] font-semibold text-stone-600 tabular-nums">
              {props.entries.length} {props.entries.length === 1 ? "mov." : "movs."}
            </span>
          </Show>
          <Show when={!props.isSelectedToday}>
            <button
              type="button"
              onClick={() => props.onSelectDate(getTodayMadridDateStr())}
              class="cursor-pointer rounded-md border border-stone-200 bg-stone-50 px-2 py-0.5 text-[11px] font-medium text-stone-700 transition hover:bg-stone-100"
            >
              Ir a hoy
            </button>
          </Show>
          <span class="text-sm font-semibold text-stone-900">
            {props.isSelectedToday ? "Hoy" : formatShortSpanishDate(props.selectedDate)}
          </span>
        </div>
      </div>

      <Show when={!props.loading && props.entries.length > 0}>
        <CashFilterToolbar
          entries={props.entries}
          filteredCount={filteredEntries().length}
          filteredSubtotal={filteredSubtotal()}
          activeTab={props.activeTab}
          query={props.filterQuery}
          onTabChange={props.onTabChange}
          onQueryChange={props.onFilterQueryChange}
        />
      </Show>

      <div class="min-h-0 flex-1 overflow-y-auto pr-0.5">
        <Show
          when={!props.loading}
          fallback={
            <div class="flex h-full items-center justify-center rounded-xl border border-stone-200/80 bg-white text-sm text-stone-500">
              Cargando caja...
            </div>
          }
        >
          <Show
            when={filteredEntries().length > 0}
            fallback={
              <div class="flex h-full flex-col items-center justify-center gap-1 rounded-xl border border-stone-200/80 bg-white p-6 text-center text-stone-500">
                <p class="text-sm font-medium text-stone-600">
                  {props.entries.length > 0
                    ? "Ningún movimiento coincide con el filtro actual."
                    : `No hay movimientos de caja para ${formatShortSpanishDate(props.selectedDate)}.`}
                </p>
              </div>
            }
          >
            <div class="space-y-1.5">
              <For each={filteredEntries()}>
                {(entry) => (
                  <CashMovementRow
                    entry={entry}
                    isMultipleCenter={props.isMultipleCenter}
                    centerColor={props.centerColorMap.get(entry.user)}
                    onOpenClient={props.onOpenClient}
                    onOpenBooking={props.onOpenBooking}
                    onEdit={props.onEditEntry}
                    onDelete={props.onRequestDeleteEntry}
                  />
                )}
              </For>
            </div>
          </Show>
        </Show>
      </div>
    </section>
  );
}
