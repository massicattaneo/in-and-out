import type { DesktopClientBillDay, DesktopClientDetail } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import { formatCurrencyEur, formatLongSpanishDate } from "../cashDateUtils";

export interface ClientBillableDaysSidebarProps {
  client: DesktopClientDetail;
  days: DesktopClientBillDay[];
  selectedDateStr: string | null;
  onEditClient: () => void;
  onSelectDay: (day: DesktopClientBillDay) => void;
}

export function ClientBillableDaysSidebar(props: ClientBillableDaysSidebarProps) {
  return (
    <div class="flex min-h-0 flex-col gap-2.5 lg:col-span-4 xl:col-span-3">
      <div class="shrink-0 rounded-xl border border-stone-200/80 bg-white p-3 shadow-xs">
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0">
            <div class="truncate text-sm font-semibold text-stone-900 capitalize">
              {props.client.name.toLowerCase()} {props.client.surname.toLowerCase()}
            </div>
            <div class="mt-0.5 text-xs text-stone-600">{props.client.tel || "Sin teléfono"}</div>
            <div class="mt-0.5 truncate text-xs">
              <Show
                when={props.client.email}
                fallback={<span class="font-medium text-amber-700">Sin email registrado</span>}
              >
                <span class="text-[#36671b]">{props.client.email}</span>
              </Show>
            </div>
          </div>
          <button
            type="button"
            onClick={() => props.onEditClient()}
            class="shrink-0 cursor-pointer rounded-md border border-stone-200 bg-white px-2 py-1 text-[11px] font-medium text-stone-700 transition hover:bg-stone-50"
          >
            Editar
          </button>
        </div>
      </div>

      <div class="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-stone-200/80 bg-white shadow-xs">
        <div class="flex shrink-0 items-center justify-between border-b border-stone-200 px-3 py-2">
          <span class="text-xs font-semibold tracking-wide text-stone-700 uppercase">
            Días facturables
          </span>
          <span class="rounded-full bg-[#f2f9ee] px-2 py-0.5 text-[11px] font-semibold text-[#36671b]">
            {props.days.length}
          </span>
        </div>

        <div class="min-h-0 flex-1 divide-y divide-stone-100 overflow-y-auto">
          <Show
            when={props.days.length > 0}
            fallback={
              <div class="p-4 text-center text-xs text-stone-500">
                Este cliente no tiene movimientos de caja facturables.
              </div>
            }
          >
            <For each={props.days}>
              {(day) => {
                const isSelected = () => props.selectedDateStr === day.dateStr;
                return (
                  <button
                    type="button"
                    onClick={() => props.onSelectDay(day)}
                    class={`flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2.5 text-left transition ${
                      isSelected()
                        ? "bg-[#f2f9ee] ring-1 ring-[#56ab29]/30 ring-inset"
                        : "hover:bg-stone-50"
                    }`}
                  >
                    <div class="min-w-0">
                      <div class="text-xs font-semibold text-stone-900">
                        {formatLongSpanishDate(day.dateStr)}
                      </div>
                      <div class="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-stone-500">
                        <span>
                          {day.entriesCount} {day.entriesCount === 1 ? "movimiento" : "movimientos"}
                        </span>
                        <Show when={day.billNumber}>
                          <span class="rounded-full bg-[#d3edc4] px-2 py-0.5 text-[10px] font-semibold text-[#36671b]">
                            Nº {day.billNumber}
                          </span>
                        </Show>
                      </div>
                    </div>
                    <div class="shrink-0 text-right text-xs font-semibold text-stone-900 tabular-nums">
                      {formatCurrencyEur(day.totalAmountEur)}
                    </div>
                  </button>
                );
              }}
            </For>
          </Show>
        </div>
      </div>
    </div>
  );
}
