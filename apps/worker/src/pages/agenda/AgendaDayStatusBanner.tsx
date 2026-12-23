import type { WorkerAgendaOutput, WorkerDayStatus } from "@in-and-out/domain";
import { createMemo, For, Show } from "solid-js";

function getDayStatusBanner(status: WorkerDayStatus): {
  title: string;
  subtitle: string;
  badgeClasses: string;
  bannerClasses: string;
} {
  switch (status) {
    case "working":
      return {
        title: "Turno activo",
        subtitle: "",
        badgeClasses: "bg-[#f2f9ee] text-[#36671b] border-[#d3edc4]",
        bannerClasses: "border-stone-200/80 bg-white",
      };
    case "day_off":
      return {
        title: "Día libre",
        subtitle: "No tienes turno asignado para este día.",
        badgeClasses: "bg-stone-100 text-stone-700 border-stone-200",
        bannerClasses: "border-stone-200/80 bg-stone-50",
      };
    case "holiday":
      return {
        title: "Vacaciones",
        subtitle: "Día registrado como vacaciones aprobadas.",
        badgeClasses: "bg-sky-50 text-sky-800 border-sky-200",
        bannerClasses: "border-sky-200 bg-sky-50/70",
      };
    case "exception":
      return {
        title: "Baja médica",
        subtitle: "Día registrado como baja médica.",
        badgeClasses: "bg-amber-50 text-amber-800 border-amber-200",
        bannerClasses: "border-amber-200 bg-amber-50/70",
      };
    case "center_closure":
      return {
        title: "Centro cerrado",
        subtitle: "El centro asignado permanece cerrado este día.",
        badgeClasses: "bg-rose-50 text-rose-800 border-rose-200",
        bannerClasses: "border-rose-200 bg-rose-50/70",
      };
  }
}

export interface AgendaDayStatusBannerProps {
  day: WorkerAgendaOutput;
  clientAppointmentsCount: number;
}

export function AgendaDayStatusBanner(props: AgendaDayStatusBannerProps) {
  const statusBanner = createMemo(() => getDayStatusBanner(props.day.dayStatus));

  return (
    <div class={`rounded-3xl border p-4 shadow-2xs ${statusBanner().bannerClasses}`}>
      <div class="flex flex-wrap items-center justify-between gap-2">
        <Show
          when={props.day.dayStatus === "working" && props.day.center}
          fallback={
            <span
              class={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusBanner().badgeClasses}`}
            >
              {statusBanner().title}
            </span>
          }
        >
          {(center) => (
            <div class="flex items-center gap-2">
              <span
                class="h-3 w-3 shrink-0 rounded-full border border-black/10"
                style={{ "background-color": center().color || "#56ab29" }}
              />
              <span class="text-sm font-bold text-stone-900">{center().label}</span>
            </div>
          )}
        </Show>

        <Show when={props.day.dayStatus === "working"}>
          <span class="rounded-full bg-[#f2f9ee] px-2.5 py-0.5 text-xs font-bold text-[#36671b]">
            {props.clientAppointmentsCount} {props.clientAppointmentsCount === 1 ? "cita" : "citas"}
          </span>
        </Show>
      </div>

      <Show
        when={props.day.dayStatus === "working"}
        fallback={
          <p class="mt-2 text-xs text-stone-600">
            {props.day.closureDescription || statusBanner().subtitle}
          </p>
        }
      >
        <div class="mt-2.5 flex flex-wrap items-center gap-1.5">
          <For each={props.day.slots}>
            {(slot) => (
              <span class="rounded-xl bg-stone-100 px-2.5 py-1 text-xs font-semibold text-stone-700">
                Turno {slot.fromLabel} – {slot.toLabel}
              </span>
            )}
          </For>
        </div>
      </Show>
    </div>
  );
}
