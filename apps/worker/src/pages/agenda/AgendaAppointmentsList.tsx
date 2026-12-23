import type { WorkerAgendaOutput } from "@in-and-out/domain";
import { For, Show } from "solid-js";

type WorkerAgendaAppointment = WorkerAgendaOutput["appointments"][number];

function getAppointmentSourceBadge(appointment: WorkerAgendaAppointment): {
  label: string;
  classes: string;
} {
  if (appointment.isBlock) {
    return { label: "Bloqueo", classes: "bg-stone-200/80 text-stone-600" };
  }
  if (appointment.source === "client") {
    return { label: "Online", classes: "bg-[#f2f9ee] text-[#36671b]" };
  }
  return { label: "Centro", classes: "bg-stone-100 text-stone-600" };
}

function AgendaAppointmentCard(props: { appointment: WorkerAgendaAppointment }) {
  const badge = () => getAppointmentSourceBadge(props.appointment);

  return (
    <article
      class={`flex gap-3 rounded-3xl border p-3.5 shadow-2xs ${
        props.appointment.isBlock
          ? "border-dashed border-stone-300 bg-stone-50/80"
          : "border-stone-200/80 bg-white"
      }`}
    >
      {/* Time Column */}
      <div class="flex w-14 shrink-0 flex-col items-center justify-start pt-0.5 text-center">
        <span class="text-sm leading-tight font-bold text-stone-900">
          {props.appointment.startLabel}
        </span>
        <span class="mt-0.5 text-[11px] font-medium text-stone-400">
          {props.appointment.endLabel}
        </span>
        <span class="mt-1.5 rounded-md bg-stone-100 px-1.5 py-0.5 text-[10px] font-semibold text-stone-500">
          {props.appointment.durationMinutes}&apos;
        </span>
      </div>

      {/* Vertical Accent Bar */}
      <div
        class={`w-1 shrink-0 rounded-full ${
          props.appointment.isBlock ? "bg-stone-300" : "bg-[#56ab29]"
        }`}
      />

      {/* Details */}
      <div class="min-w-0 flex-1">
        <div class="flex items-start justify-between gap-2">
          <h3 class="truncate text-sm font-bold text-stone-900">
            {props.appointment.clientDisplayName}
          </h3>
          <span
            class={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${badge().classes}`}
          >
            {badge().label}
          </span>
        </div>

        <Show when={props.appointment.treatments.length > 0}>
          <div class="mt-2 flex flex-wrap gap-1.5">
            <For each={props.appointment.treatments}>
              {(treatment) => (
                <span class="rounded-lg bg-[#f5faf2] px-2 py-0.5 text-[11px] font-medium text-[#36671b] ring-1 ring-[#d3edc4]">
                  {treatment}
                </span>
              )}
            </For>
          </div>
        </Show>

        <Show when={props.appointment.label.trim().length > 0}>
          <p class="mt-2 rounded-xl bg-amber-50/80 px-2.5 py-1.5 text-xs break-words text-amber-900 ring-1 ring-amber-200/70">
            {props.appointment.label}
          </p>
        </Show>
      </div>
    </article>
  );
}

export interface AgendaAppointmentsListProps {
  appointments: WorkerAgendaAppointment[];
}

export function AgendaAppointmentsList(props: AgendaAppointmentsListProps) {
  return (
    <Show
      when={props.appointments.length > 0}
      fallback={
        <div class="rounded-3xl border border-stone-200/80 bg-white px-5 py-8 text-center shadow-2xs">
          <p class="text-sm font-semibold text-stone-700">Sin citas para este día</p>
          <p class="mt-1 text-xs text-stone-500">
            Tus citas asignadas aparecerán aquí en orden cronológico.
          </p>
        </div>
      }
    >
      <div class="space-y-2.5">
        <For each={props.appointments}>
          {(appointment) => <AgendaAppointmentCard appointment={appointment} />}
        </For>
      </div>
    </Show>
  );
}
