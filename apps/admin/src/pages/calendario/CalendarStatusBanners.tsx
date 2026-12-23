import type { AdminCalendarDetail } from "@in-and-out/domain";
import { Show } from "solid-js";
import type { CalendarPeriodStatus } from "./calendarWeekMutations";

export interface CalendarStatusBannersProps {
  selectedStatus: CalendarPeriodStatus | null;
  activeCalendar: AdminCalendarDetail | null;
  loadError: string | null;
  saveError: string | null;
  saveSuccess: string | null;
  onSelectActiveCalendar: (cal: AdminCalendarDetail) => void;
  onRetryLoad: () => void;
}

export function CalendarStatusBanners(props: CalendarStatusBannersProps) {
  return (
    <>
      <Show when={props.selectedStatus === "historical" && props.activeCalendar}>
        {(active) => (
          <div class="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
            <span>
              Estás consultando un <strong>horario histórico</strong>.
            </span>
            <button
              type="button"
              onClick={() => props.onSelectActiveCalendar(active())}
              class="cursor-pointer rounded-lg bg-amber-900 px-3 py-1 text-xs font-semibold text-white hover:bg-amber-800"
            >
              Volver al activo
            </button>
          </div>
        )}
      </Show>

      <Show when={props.loadError}>
        {(err) => (
          <div
            role="alert"
            class="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800"
          >
            <div class="font-semibold">{err()}</div>
            <button
              type="button"
              onClick={() => props.onRetryLoad()}
              class="mt-2 cursor-pointer rounded-lg bg-rose-900 px-3 py-1.5 font-medium text-white"
            >
              Reintentar
            </button>
          </div>
        )}
      </Show>

      <Show when={props.saveError}>
        {(err) => (
          <div
            role="alert"
            class="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700"
          >
            {err()}
          </div>
        )}
      </Show>

      <Show when={props.saveSuccess}>
        {(msg) => (
          <div
            role="status"
            class="rounded-xl border border-[#56ab29]/30 bg-[#f2f9ee] px-4 py-2.5 text-xs font-medium text-[#36671b]"
          >
            {msg()}
          </div>
        )}
      </Show>
    </>
  );
}
