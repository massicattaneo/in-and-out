import type { WorkerApiClient } from "@in-and-out/api-client";
import type { WorkerAgendaOutput } from "@in-and-out/domain";
import { createEffect, createMemo, createSignal, Show } from "solid-js";
import { getMondayWeekStrip, getTodayMadridDateStr } from "../utils/format";
import { AgendaAppointmentsList } from "./agenda/AgendaAppointmentsList";
import { AgendaDateStrip } from "./agenda/AgendaDateStrip";
import { AgendaDayStatusBanner } from "./agenda/AgendaDayStatusBanner";

export interface AgendaPageProps {
  workerClient: WorkerApiClient;
  initialDate?: string;
}

export function AgendaPage(props: AgendaPageProps) {
  const todayStr = getTodayMadridDateStr();
  const [selectedDate, setSelectedDate] = createSignal(props.initialDate ?? todayStr);
  const [agenda, setAgenda] = createSignal<WorkerAgendaOutput | null>(null);
  const [loading, setLoading] = createSignal(true);
  const [error, setError] = createSignal<string | null>(null);

  let loadSeq = 0;

  const loadDay = async (date: string) => {
    const seq = ++loadSeq;
    setLoading(true);
    setError(null);
    try {
      const res = await props.workerClient.agenda.getDay.query({ date });
      if (seq !== loadSeq) return;
      setAgenda(res);
    } catch (err) {
      if (seq !== loadSeq) return;
      setError(err instanceof Error ? err.message : "No se pudo cargar tu agenda.");
    } finally {
      if (seq === loadSeq) {
        setLoading(false);
      }
    }
  };

  createEffect(() => {
    void loadDay(selectedDate());
  });

  const weekDays = createMemo(() => getMondayWeekStrip(selectedDate()));
  const isToday = createMemo(() => selectedDate() === todayStr);
  const clientAppointmentsCount = createMemo(
    () => (agenda()?.appointments ?? []).filter((a) => !a.isBlock).length,
  );

  return (
    <section aria-label="Agenda" class="space-y-4 overflow-x-clip">
      <AgendaDateStrip
        selectedDate={selectedDate()}
        todayStr={todayStr}
        isToday={isToday()}
        weekDays={weekDays()}
        onSelectDate={setSelectedDate}
      />

      <Show when={error()}>
        {(msg) => (
          <div
            role="alert"
            class="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
          >
            <div class="font-semibold">Error al cargar la agenda</div>
            <p class="mt-0.5 text-xs">{msg()}</p>
            <button
              type="button"
              onClick={() => void loadDay(selectedDate())}
              class="mt-2.5 min-h-[40px] cursor-pointer rounded-xl bg-rose-900 px-3.5 py-1.5 text-xs font-semibold text-white"
            >
              Reintentar
            </button>
          </div>
        )}
      </Show>

      <Show
        when={!loading()}
        fallback={
          <div class="space-y-3">
            <div class="h-24 animate-pulse rounded-3xl bg-white/80" />
            <div class="h-28 animate-pulse rounded-3xl bg-white/80" />
            <div class="h-28 animate-pulse rounded-3xl bg-white/80" />
          </div>
        }
      >
        <Show when={agenda()}>
          {(day) => (
            <>
              <AgendaDayStatusBanner
                day={day()}
                clientAppointmentsCount={clientAppointmentsCount()}
              />
              <AgendaAppointmentsList appointments={day().appointments} />
            </>
          )}
        </Show>
      </Show>
    </section>
  );
}
