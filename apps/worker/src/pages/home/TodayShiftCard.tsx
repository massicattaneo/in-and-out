import type { WorkerDayStatus, WorkerHomeTodayShift } from "@in-and-out/domain";
import { A } from "@solidjs/router";
import { createMemo, For, Show } from "solid-js";

export interface TodayShiftCardProps {
  todayShift: WorkerHomeTodayShift;
}

function getDayStatusBadge(status: WorkerDayStatus): { label: string; classes: string } {
  switch (status) {
    case "working":
      return { label: "Turno activo", classes: "bg-[#f2f9ee] text-[#36671b] border-[#d3edc4]" };
    case "day_off":
      return { label: "Día libre", classes: "bg-stone-100 text-stone-700 border-stone-200" };
    case "holiday":
      return { label: "Vacaciones", classes: "bg-sky-50 text-sky-800 border-sky-200" };
    case "exception":
      return { label: "Baja médica", classes: "bg-amber-50 text-amber-800 border-amber-200" };
    case "center_closure":
      return { label: "Centro cerrado", classes: "bg-rose-50 text-rose-800 border-rose-200" };
  }
}

function getDayStatusFallbackMessage(status: WorkerDayStatus): string {
  switch (status) {
    case "day_off":
      return "Hoy no tienes turno asignado.";
    case "holiday":
      return "Disfruta de tus vacaciones.";
    case "exception":
      return "Día registrado como baja médica.";
    case "center_closure":
    case "working":
      return "El centro permanece cerrado hoy.";
  }
}

export function TodayShiftCard(props: TodayShiftCardProps) {
  const todayBadge = createMemo(() => getDayStatusBadge(props.todayShift.dayStatus));

  return (
    <div class="rounded-3xl border border-stone-200/80 bg-white p-4 shadow-2xs">
      <div class="flex items-center justify-between gap-2">
        <h2 class="text-xs font-semibold tracking-wider text-stone-500 uppercase">Tu turno hoy</h2>
        <span
          class={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${todayBadge().classes}`}
        >
          {todayBadge().label}
        </span>
      </div>

      <Show
        when={props.todayShift.dayStatus === "working"}
        fallback={
          <div class="mt-3 rounded-2xl bg-stone-50 px-3.5 py-3 text-sm text-stone-600">
            <Show
              when={props.todayShift.closureDescription}
              fallback={<span>{getDayStatusFallbackMessage(props.todayShift.dayStatus)}</span>}
            >
              {(desc) => <span>{desc()}</span>}
            </Show>
          </div>
        }
      >
        <div class="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-stone-50/90 px-3.5 py-3">
          <div class="space-y-1">
            <Show when={props.todayShift.center}>
              {(center) => (
                <div class="flex items-center gap-2">
                  <span
                    class="h-2.5 w-2.5 shrink-0 rounded-full border border-black/10"
                    style={{ "background-color": center().color || "#56ab29" }}
                  />
                  <span class="text-sm font-bold text-stone-900">{center().label}</span>
                </div>
              )}
            </Show>
            <div class="flex flex-wrap gap-1.5 text-xs font-medium text-stone-600">
              <For each={props.todayShift.slots}>
                {(slot) => (
                  <span class="rounded-lg bg-white px-2 py-0.5 shadow-2xs ring-1 ring-stone-200/80">
                    {slot.fromLabel} – {slot.toLabel}
                  </span>
                )}
              </For>
            </div>
          </div>

          <div class="rounded-2xl bg-white px-3 py-2 text-center shadow-2xs ring-1 ring-stone-200/80">
            <div class="text-lg leading-none font-bold text-stone-900">
              {props.todayShift.appointmentsCount}
            </div>
            <div class="mt-0.5 text-[10px] font-medium text-stone-500">
              {props.todayShift.appointmentsCount === 1 ? "cita hoy" : "citas hoy"}
            </div>
          </div>
        </div>
      </Show>

      <A
        href="/citas"
        class="mt-3 flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-2xl bg-[#111111] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-stone-800 active:scale-[0.99]"
      >
        Ver agenda de hoy
        <span aria-hidden="true">→</span>
      </A>
    </div>
  );
}
