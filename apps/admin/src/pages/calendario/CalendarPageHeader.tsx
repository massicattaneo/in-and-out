import type { AdminCalendarDetail } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import { formatIsoDateEs } from "../../components/calendario/calendarUtils";
import type { CalendarPeriodStatus } from "./calendarWeekMutations";

export interface CalendarPageHeaderProps {
  loading: boolean;
  nowMs: number;
  calendars: AdminCalendarDetail[];
  currentAndUpcomingCalendars: AdminCalendarDetail[];
  historicalCalendars: AdminCalendarDetail[];
  selectedId: string | null;
  selectedCalendar: AdminCalendarDetail | null;
  selectedStatus: CalendarPeriodStatus | null;
  isDirty: boolean;
  canUndo: boolean;
  saving: boolean;
  confirmDelete: boolean;
  onSelectCalendar: (cal: AdminCalendarDetail) => void;
  onOpenCreateModal: () => void;
  onUndo: () => void;
  onSaveWeeks: () => void;
  onOpenEditDates: (cal: AdminCalendarDetail) => void;
  onConfirmDeleteChange: (value: boolean) => void;
  onDeleteCalendar: () => void;
}

function CalendarStatusPill(props: { status: CalendarPeriodStatus | null }) {
  return (
    <>
      <Show when={props.status === "active"}>
        <span class="rounded-full bg-[#56ab29]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#36671b]">
          Activo
        </span>
      </Show>
      <Show when={props.status === "upcoming"}>
        <span class="rounded-full bg-sky-100 px-2.5 py-0.5 text-[11px] font-semibold text-sky-700">
          Próximo
        </span>
      </Show>
      <Show when={props.status === "historical"}>
        <span class="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
          Histórico
        </span>
      </Show>
    </>
  );
}

function CalendarHeaderActions(props: {
  calendar: AdminCalendarDetail;
  isDirty: boolean;
  canUndo: boolean;
  saving: boolean;
  confirmDelete: boolean;
  onUndo: () => void;
  onSaveWeeks: () => void;
  onOpenEditDates: (cal: AdminCalendarDetail) => void;
  onConfirmDeleteChange: (value: boolean) => void;
  onDeleteCalendar: () => void;
}) {
  return (
    <div class="flex flex-wrap items-center gap-2">
      <Show when={props.isDirty}>
        <span class="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-semibold text-amber-800">
          Cambios sin guardar
        </span>
      </Show>

      <button
        type="button"
        disabled={!props.canUndo}
        onClick={() => props.onUndo()}
        class="cursor-pointer rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 transition hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-40"
      >
        Deshacer
      </button>

      <button
        type="button"
        disabled={props.saving || !props.isDirty}
        onClick={() => props.onSaveWeeks()}
        class={`cursor-pointer rounded-xl px-4 py-1.5 text-xs font-semibold text-white shadow-xs transition disabled:cursor-not-allowed disabled:opacity-40 ${
          props.isDirty
            ? "bg-[#56ab29] ring-2 ring-[#56ab29]/30 hover:bg-[#499322]"
            : "bg-[#56ab29]"
        }`}
      >
        {props.saving ? "Guardando..." : "Guardar cambios"}
      </button>

      <button
        type="button"
        onClick={() => props.onOpenEditDates(props.calendar)}
        class="cursor-pointer rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
      >
        Fechas
      </button>

      <Show
        when={props.confirmDelete}
        fallback={
          <button
            type="button"
            onClick={() => props.onConfirmDeleteChange(true)}
            class="cursor-pointer rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
          >
            Eliminar
          </button>
        }
      >
        <button
          type="button"
          disabled={props.saving}
          onClick={() => props.onDeleteCalendar()}
          class="cursor-pointer rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
        >
          Confirmar
        </button>
        <button
          type="button"
          onClick={() => props.onConfirmDeleteChange(false)}
          class="cursor-pointer rounded-xl border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-700"
        >
          Cancelar
        </button>
      </Show>
    </div>
  );
}

export function CalendarPageHeader(props: CalendarPageHeaderProps) {
  return (
    <header class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white p-4 shadow-2xs">
      <div class="flex flex-wrap items-center gap-2.5">
        <h1 class="text-base font-bold text-stone-900">Calendario</h1>

        <Show when={!props.loading && props.calendars.length > 0}>
          <select
            aria-label="Seleccionar horario"
            value={props.selectedId ?? ""}
            onChange={(e) => {
              const found = props.calendars.find((c) => c.id === e.currentTarget.value);
              if (found) props.onSelectCalendar(found);
            }}
            class="rounded-xl border border-stone-300 bg-stone-50 px-3 py-1.5 text-xs font-semibold text-stone-900 focus:border-[#56ab29] focus:bg-white focus:outline-none"
          >
            <Show when={props.currentAndUpcomingCalendars.length > 0}>
              <optgroup label="Activos y próximos">
                <For each={props.currentAndUpcomingCalendars}>
                  {(cal) => (
                    <option value={cal.id}>
                      {cal.from <= props.nowMs ? "● Activo · " : "Próximo · "}
                      {formatIsoDateEs(cal.fromDate)} – {formatIsoDateEs(cal.toDate)} (
                      {cal.weeks.length} sem.)
                    </option>
                  )}
                </For>
              </optgroup>
            </Show>
            <Show when={props.historicalCalendars.length > 0}>
              <optgroup label={`Histórico (${props.historicalCalendars.length})`}>
                <For each={props.historicalCalendars}>
                  {(cal) => (
                    <option value={cal.id}>
                      {formatIsoDateEs(cal.fromDate)} – {formatIsoDateEs(cal.toDate)} (
                      {cal.weeks.length} sem.)
                    </option>
                  )}
                </For>
              </optgroup>
            </Show>
          </select>
        </Show>

        <CalendarStatusPill status={props.selectedStatus} />

        <button
          type="button"
          onClick={() => props.onOpenCreateModal()}
          class="cursor-pointer rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-800 transition hover:bg-stone-50"
        >
          + Nuevo horario
        </button>
      </div>

      <Show when={props.selectedCalendar}>
        {(cal) => (
          <CalendarHeaderActions
            calendar={cal()}
            isDirty={props.isDirty}
            canUndo={props.canUndo}
            saving={props.saving}
            confirmDelete={props.confirmDelete}
            onUndo={props.onUndo}
            onSaveWeeks={props.onSaveWeeks}
            onOpenEditDates={props.onOpenEditDates}
            onConfirmDeleteChange={props.onConfirmDeleteChange}
            onDeleteCalendar={props.onDeleteCalendar}
          />
        )}
      </Show>
    </header>
  );
}
