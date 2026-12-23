import type { AdminCalendarDetail } from "@in-and-out/domain";
import { Show } from "solid-js";
import { formatIsoDateEs } from "../../components/calendario/calendarUtils";
import type { DateModalMode } from "./calendarWeekMutations";

export interface CalendarDateRangeModalProps {
  mode: DateModalMode;
  selectedCalendar: AdminCalendarDetail | null;
  fromDate: string;
  toDate: string;
  copyFromCurrent: boolean;
  saving: boolean;
  onFromDateChange: (value: string) => void;
  onToDateChange: (value: string) => void;
  onCopyFromCurrentChange: (value: boolean) => void;
  onSubmit: (event: SubmitEvent) => void;
  onClose: () => void;
}

export function CalendarDateRangeModal(props: CalendarDateRangeModalProps) {
  const cloningCalendar = () =>
    props.mode === "create" && props.copyFromCurrent ? props.selectedCalendar : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={props.mode === "create" ? "Nuevo horario" : "Modificar fechas"}
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) props.onClose();
      }}
    >
      <form
        onSubmit={(e) => props.onSubmit(e)}
        class="w-full max-w-md space-y-4 rounded-2xl bg-white p-5 shadow-xl"
      >
        <div>
          <h3 class="text-base font-bold text-stone-900">
            {props.mode === "create" ? "Nuevo horario" : "Modificar fechas del horario"}
          </h3>
          <Show when={props.mode === "create"}>
            <p class="mt-1 text-xs leading-relaxed text-stone-600">
              <Show
                when={cloningCalendar()}
                fallback="Se creará un horario vacío sin turnos asignados entre las fechas seleccionadas."
              >
                {(cal) => (
                  <>
                    El horario actual (
                    <strong>
                      {formatIsoDateEs(cal().fromDate)} – {formatIsoDateEs(cal().toDate)}
                    </strong>
                    ) se cerrará automáticamente el día anterior a la fecha de inicio. El nuevo
                    horario copiará todos los turnos con las semanas rotadas automáticamente y
                    heredará las excepciones futuras a partir de esa fecha.
                  </>
                )}
              </Show>
            </p>
          </Show>
        </div>

        <Show when={props.mode === "create" && props.selectedCalendar}>
          <label class="flex cursor-pointer items-start gap-2.5 rounded-xl border border-stone-200 bg-stone-50/70 p-3 text-xs text-stone-800">
            <input
              type="checkbox"
              checked={props.copyFromCurrent}
              onChange={(e) => props.onCopyFromCurrentChange(e.currentTarget.checked)}
              class="mt-0.5 h-4 w-4 accent-[#56ab29]"
            />
            <span>
              <strong class="block font-semibold text-stone-900">
                Copiar turnos del horario actual (recomendado)
              </strong>
              <span class="text-stone-500">
                Desmárcalo solo si quieres crear un horario completamente vacío desde cero.
              </span>
            </span>
          </label>
        </Show>

        <Show
          when={Boolean(cloningCalendar())}
          fallback={
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label
                  for="cal-modal-from"
                  class="block text-xs font-semibold text-stone-600 uppercase"
                >
                  Desde
                </label>
                <input
                  id="cal-modal-from"
                  type="date"
                  required
                  value={props.fromDate}
                  onInput={(e) => props.onFromDateChange(e.currentTarget.value)}
                  class="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label
                  for="cal-modal-to"
                  class="block text-xs font-semibold text-stone-600 uppercase"
                >
                  Hasta
                </label>
                <input
                  id="cal-modal-to"
                  type="date"
                  required
                  value={props.toDate}
                  onInput={(e) => props.onToDateChange(e.currentTarget.value)}
                  class="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
          }
        >
          <div>
            <label
              for="cal-modal-from"
              class="block text-xs font-semibold text-stone-600 uppercase"
            >
              Fecha de inicio del nuevo horario
            </label>
            <input
              id="cal-modal-from"
              type="date"
              required
              value={props.fromDate}
              onInput={(e) => props.onFromDateChange(e.currentTarget.value)}
              class="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
          </div>
        </Show>

        <div class="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={() => props.onClose()}
            class="cursor-pointer rounded-xl border border-stone-300 px-4 py-2 text-xs font-medium text-stone-700"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={props.saving}
            class="cursor-pointer rounded-xl bg-[#56ab29] px-4 py-2 text-xs font-semibold text-white hover:bg-[#499322] disabled:opacity-50"
          >
            {props.saving
              ? "Guardando..."
              : props.mode === "create"
                ? "Crear horario"
                : "Guardar fechas"}
          </button>
        </div>
      </form>
    </div>
  );
}
