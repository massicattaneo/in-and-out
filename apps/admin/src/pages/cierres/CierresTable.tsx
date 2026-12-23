import type { AdminClosureItem } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import { formatDateSpan } from "./closureFormatting";

export interface CierresTableProps {
  loading: boolean;
  selectedYear: number;
  items: readonly AdminClosureItem[];
  centerColorMap: ReadonlyMap<number, string>;
  onRequestDelete: (item: AdminClosureItem) => void;
}

function getCenterDotColor(
  colorMap: ReadonlyMap<number, string>,
  centerIndex: number | null,
): string {
  if (centerIndex === null) return "#a8a29e";
  return colorMap.get(centerIndex) ?? "#a8a29e";
}

export function CierresTable(props: CierresTableProps) {
  return (
    <div class="overflow-hidden rounded-2xl border border-stone-200/90 bg-white shadow-xs">
      <Show
        when={!props.loading}
        fallback={<p class="p-6 text-center text-xs text-stone-500">Cargando cierres...</p>}
      >
        <Show
          when={props.items.length > 0}
          fallback={
            <div class="p-8 text-center">
              <p class="text-sm font-medium text-stone-700">
                No hay festividades ni cierres para {props.selectedYear}
              </p>
              <p class="mt-1 text-xs text-stone-500">
                Añade una festividad o cierre de centro con los botones superiores.
              </p>
            </div>
          }
        >
          <div class="overflow-x-auto">
            <table class="w-full border-collapse text-left text-xs">
              <thead>
                <tr class="border-b border-stone-200 bg-stone-50/80 text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
                  <th class="px-4 py-3">Tipo</th>
                  <th class="px-4 py-3">Descripción</th>
                  <th class="px-4 py-3">Fechas</th>
                  <th class="px-4 py-3">Centro</th>
                  <th class="px-4 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-stone-100">
                <For each={props.items}>
                  {(item) => {
                    const isHoliday = item.type === "bankHoliday";
                    return (
                      <tr class="transition hover:bg-stone-50/70">
                        <td class="px-4 py-3 whitespace-nowrap">
                          <span
                            class={
                              isHoliday
                                ? "inline-flex items-center rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800"
                                : "inline-flex items-center rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-semibold text-rose-800"
                            }
                          >
                            {isHoliday ? "Festividad" : "Cierre"}
                          </span>
                        </td>
                        <td class="px-4 py-3 font-medium text-stone-900">{item.description}</td>
                        <td class="px-4 py-3 whitespace-nowrap text-stone-700">
                          <span>{formatDateSpan(item.fromDate, item.toDate)}</span>
                          <span class="ml-2 text-[11px] text-stone-400">
                            ({item.daysCount} {item.daysCount === 1 ? "día" : "días"})
                          </span>
                        </td>
                        <td class="px-4 py-3 whitespace-nowrap">
                          <span class="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-stone-50 px-2 py-0.5 text-[11px] font-medium text-stone-700">
                            <span
                              class="h-2 w-2 rounded-full"
                              style={{
                                "background-color": getCenterDotColor(
                                  props.centerColorMap,
                                  item.centerIndex,
                                ),
                              }}
                            />
                            {item.centerLabel ?? "Sin centro"}
                          </span>
                        </td>
                        <td class="px-4 py-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => props.onRequestDelete(item)}
                            class="cursor-pointer rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-medium text-rose-700 transition hover:bg-rose-50"
                          >
                            Eliminar
                          </button>
                        </td>
                      </tr>
                    );
                  }}
                </For>
              </tbody>
            </table>
          </div>
        </Show>
      </Show>
    </div>
  );
}
