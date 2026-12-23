import { assertNever, type WorkerHolidayClosureItem } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import { formatDaysValue, formatSpanishShortDate } from "../../utils/format";

export interface HolidayClosuresListProps {
  year: number;
  closures: WorkerHolidayClosureItem[];
  onRequestCancel: (item: WorkerHolidayClosureItem) => void;
}

function getClosureBadge(item: WorkerHolidayClosureItem): { label: string; classes: string } {
  if (item.type === "exception") {
    return { label: "Baja médica", classes: "bg-sky-50 text-sky-800 border-sky-200" };
  }
  switch (item.status) {
    case "accepted":
      return { label: "Aceptada", classes: "bg-[#f2f9ee] text-[#36671b] border-[#d3edc4]" };
    case "rejected":
      return { label: "Rechazada", classes: "bg-rose-50 text-rose-700 border-rose-200" };
    case "pending":
    case null:
      return { label: "Pendiente", classes: "bg-amber-50 text-amber-800 border-amber-200" };
    default:
      return assertNever(item.status, "getClosureBadge");
  }
}

export function HolidayClosuresList(props: HolidayClosuresListProps) {
  return (
    <div class="rounded-3xl border border-stone-200/80 bg-white p-4 shadow-2xs">
      <div class="flex items-center justify-between gap-2">
        <h2 class="text-xs font-semibold tracking-wider text-stone-500 uppercase">
          Solicitudes y bajas ({props.year})
        </h2>
        <span class="text-xs font-medium text-stone-400">{props.closures.length}</span>
      </div>

      <Show
        when={props.closures.length > 0}
        fallback={
          <div class="mt-3 rounded-2xl bg-stone-50 px-4 py-6 text-center text-xs text-stone-500">
            No tienes solicitudes ni bajas registradas en {props.year}.
          </div>
        }
      >
        <div class="mt-3 space-y-2.5">
          <For each={props.closures}>
            {(item) => {
              const badge = getClosureBadge(item);
              const rangeLabel =
                item.fromDate === item.toDate
                  ? formatSpanishShortDate(item.fromDate)
                  : `${formatSpanishShortDate(item.fromDate)} – ${formatSpanishShortDate(item.toDate)}`;
              return (
                <article class="rounded-2xl border border-stone-200 bg-stone-50/70 p-3.5">
                  <div class="flex items-start justify-between gap-2">
                    <div class="min-w-0">
                      <div class="text-sm font-bold text-stone-900">{rangeLabel}</div>
                      <div class="mt-0.5 text-xs text-stone-600">
                        {formatDaysValue(item.workingDays)}{" "}
                        {item.workingDays === 1 ? "día" : "días"}
                        <Show when={item.type === "exception" && item.description}>
                          <span> · {item.description}</span>
                        </Show>
                      </div>
                    </div>
                    <span
                      class={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badge.classes}`}
                    >
                      {badge.label}
                    </span>
                  </div>

                  <Show when={item.canCancel}>
                    <button
                      type="button"
                      onClick={() => props.onRequestCancel(item)}
                      class="mt-3 min-h-[42px] w-full cursor-pointer rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-50 active:scale-[0.99]"
                    >
                      Cancelar solicitud
                    </button>
                  </Show>
                </article>
              );
            }}
          </For>
        </div>
      </Show>
    </div>
  );
}
