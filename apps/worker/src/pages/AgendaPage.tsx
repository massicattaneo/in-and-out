import type { WorkerApiClient } from "@in-and-out/api-client";
import type { WorkerAgendaOutput, WorkerDayStatus } from "@in-and-out/domain";
import { createEffect, createMemo, createSignal, For, Show } from "solid-js";
import {
  formatSpanishLongDate,
  getMondayWeekStrip,
  getTodayMadridDateStr,
  shiftDateStr,
} from "../utils/format";

export interface AgendaPageProps {
  workerClient: WorkerApiClient;
  initialDate?: string;
}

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
  const statusBanner = createMemo(() => getDayStatusBanner(agenda()?.dayStatus ?? "day_off"));

  return (
    <section aria-label="Agenda" class="space-y-4 overflow-x-clip">
      {/* Date Header + 7-Day Mobile Strip */}
      <div class="rounded-3xl border border-stone-200/80 bg-white p-4 shadow-2xs">
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0">
            <h1 class="text-lg font-bold tracking-tight text-stone-900">Agenda</h1>
            <p class="truncate text-xs font-medium text-stone-500">
              {formatSpanishLongDate(selectedDate())}
            </p>
          </div>

          <div class="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedDate(todayStr)}
              disabled={isToday()}
              class={`min-h-[38px] cursor-pointer rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                isToday()
                  ? "border border-[#d3edc4] bg-[#f5faf2] text-[#36671b]"
                  : "bg-[#111111] text-white hover:bg-stone-800 active:scale-[0.98]"
              }`}
            >
              Hoy
            </button>
            <label class="relative flex min-h-[38px] cursor-pointer items-center justify-center overflow-hidden rounded-xl border border-stone-200 bg-stone-50 px-2.5 text-stone-700 hover:bg-stone-100">
              <span class="sr-only">Elegir fecha</span>
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                aria-hidden="true"
                class="h-4 w-4"
              >
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  d="M8 2v3m8-3v3M3.5 9.5h17M5 5h14a1.5 1.5 0 0 1 1.5 1.5v13A1.5 1.5 0 0 1 19 21H5a1.5 1.5 0 0 1-1.5-1.5v-13A1.5 1.5 0 0 1 5 5Z"
                />
              </svg>
              <input
                type="date"
                aria-label="Seleccionar fecha"
                value={selectedDate()}
                onInput={(e) => {
                  const val = e.currentTarget.value;
                  if (/^\d{4}-\d{2}-\d{2}$/.test(val)) {
                    setSelectedDate(val);
                  }
                }}
                class="absolute inset-0 h-full w-full min-w-0 cursor-pointer opacity-0"
              />
            </label>
          </div>
        </div>

        {/* 7-day strip with prev/next day arrows */}
        <div class="mt-3 flex items-center gap-1">
          <button
            type="button"
            aria-label="Día anterior"
            onClick={() => setSelectedDate(shiftDateStr(selectedDate(), -1))}
            class="flex h-12 w-8 shrink-0 cursor-pointer items-center justify-center rounded-xl text-stone-500 transition hover:bg-stone-100 hover:text-stone-900 active:scale-95"
          >
            ‹
          </button>

          <div class="grid flex-1 grid-cols-7 gap-1">
            <For each={weekDays()}>
              {(day) => {
                const selected = () => day.dateStr === selectedDate();
                const isDayToday = () => day.dateStr === todayStr;
                return (
                  <button
                    type="button"
                    aria-pressed={selected()}
                    aria-label={formatSpanishLongDate(day.dateStr)}
                    onClick={() => setSelectedDate(day.dateStr)}
                    class={`flex min-h-[52px] cursor-pointer flex-col items-center justify-center rounded-2xl transition active:scale-95 ${
                      selected()
                        ? "bg-[#111111] text-white shadow-xs"
                        : "bg-stone-50/70 text-stone-700 hover:bg-stone-100"
                    }`}
                  >
                    <span
                      class={`text-[10px] font-semibold ${
                        selected() ? "text-stone-300" : "text-stone-400"
                      }`}
                    >
                      {day.shortWeekday}
                    </span>
                    <span class="mt-0.5 text-sm leading-none font-bold">{day.dayNumber}</span>
                    <span
                      class={`mt-1 h-1 w-1 rounded-full ${
                        isDayToday()
                          ? selected()
                            ? "bg-[#9fe07b]"
                            : "bg-[#56ab29]"
                          : "bg-transparent"
                      }`}
                    />
                  </button>
                );
              }}
            </For>
          </div>

          <button
            type="button"
            aria-label="Día siguiente"
            onClick={() => setSelectedDate(shiftDateStr(selectedDate(), 1))}
            class="flex h-12 w-8 shrink-0 cursor-pointer items-center justify-center rounded-xl text-stone-500 transition hover:bg-stone-100 hover:text-stone-900 active:scale-95"
          >
            ›
          </button>
        </div>
      </div>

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
              {/* Day Status / Shift Banner */}
              <div class={`rounded-3xl border p-4 shadow-2xs ${statusBanner().bannerClasses}`}>
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <Show
                    when={day().dayStatus === "working" && day().center}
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

                  <Show when={day().dayStatus === "working"}>
                    <span class="rounded-full bg-[#f2f9ee] px-2.5 py-0.5 text-xs font-bold text-[#36671b]">
                      {clientAppointmentsCount()}{" "}
                      {clientAppointmentsCount() === 1 ? "cita" : "citas"}
                    </span>
                  </Show>
                </div>

                <Show
                  when={day().dayStatus === "working"}
                  fallback={
                    <p class="mt-2 text-xs text-stone-600">
                      {day().closureDescription || statusBanner().subtitle}
                    </p>
                  }
                >
                  <div class="mt-2.5 flex flex-wrap items-center gap-1.5">
                    <For each={day().slots}>
                      {(slot) => (
                        <span class="rounded-xl bg-stone-100 px-2.5 py-1 text-xs font-semibold text-stone-700">
                          Turno {slot.fromLabel} – {slot.toLabel}
                        </span>
                      )}
                    </For>
                  </div>
                </Show>
              </div>

              {/* Chronological Read-Only Appointments List */}
              <Show
                when={day().appointments.length > 0}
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
                  <For each={day().appointments}>
                    {(appt) => (
                      <article
                        class={`flex gap-3 rounded-3xl border p-3.5 shadow-2xs ${
                          appt.isBlock
                            ? "border-dashed border-stone-300 bg-stone-50/80"
                            : "border-stone-200/80 bg-white"
                        }`}
                      >
                        {/* Time Column */}
                        <div class="flex w-14 shrink-0 flex-col items-center justify-start pt-0.5 text-center">
                          <span class="text-sm leading-tight font-bold text-stone-900">
                            {appt.startLabel}
                          </span>
                          <span class="mt-0.5 text-[11px] font-medium text-stone-400">
                            {appt.endLabel}
                          </span>
                          <span class="mt-1.5 rounded-md bg-stone-100 px-1.5 py-0.5 text-[10px] font-semibold text-stone-500">
                            {appt.durationMinutes}&apos;
                          </span>
                        </div>

                        {/* Vertical Accent Bar */}
                        <div
                          class={`w-1 shrink-0 rounded-full ${
                            appt.isBlock ? "bg-stone-300" : "bg-[#56ab29]"
                          }`}
                        />

                        {/* Details */}
                        <div class="min-w-0 flex-1">
                          <div class="flex items-start justify-between gap-2">
                            <h3 class="truncate text-sm font-bold text-stone-900">
                              {appt.clientDisplayName}
                            </h3>
                            <span
                              class={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                appt.isBlock
                                  ? "bg-stone-200/80 text-stone-600"
                                  : appt.source === "client"
                                    ? "bg-[#f2f9ee] text-[#36671b]"
                                    : "bg-stone-100 text-stone-600"
                              }`}
                            >
                              {appt.isBlock
                                ? "Bloqueo"
                                : appt.source === "client"
                                  ? "Online"
                                  : "Centro"}
                            </span>
                          </div>

                          <Show when={appt.treatments.length > 0}>
                            <div class="mt-2 flex flex-wrap gap-1.5">
                              <For each={appt.treatments}>
                                {(treatment) => (
                                  <span class="rounded-lg bg-[#f5faf2] px-2 py-0.5 text-[11px] font-medium text-[#36671b] ring-1 ring-[#d3edc4]">
                                    {treatment}
                                  </span>
                                )}
                              </For>
                            </div>
                          </Show>

                          <Show when={appt.label.trim().length > 0}>
                            <p class="mt-2 rounded-xl bg-amber-50/80 px-2.5 py-1.5 text-xs break-words text-amber-900 ring-1 ring-amber-200/70">
                              {appt.label}
                            </p>
                          </Show>
                        </div>
                      </article>
                    )}
                  </For>
                </div>
              </Show>
            </>
          )}
        </Show>
      </Show>
    </section>
  );
}
