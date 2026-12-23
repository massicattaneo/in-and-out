import type { AdminDashboardAbsenceItem, AdminDashboardToday } from "@in-and-out/domain";
import { A } from "@solidjs/router";
import { For, Show } from "solid-js";
import { DeltaPill } from "./DeltaPill";
import {
  formatAbsenceTypeLabel,
  formatDayMonth,
  formatExactEur,
  formatWholeEur,
} from "./homeFormatting";

export interface TodayPulseSectionProps {
  today: AdminDashboardToday;
  upcomingAbsences: AdminDashboardAbsenceItem[];
}

function TodayRevenueCard(props: { today: AdminDashboardToday }) {
  return (
    <div class="flex flex-col justify-between rounded-2xl border border-stone-200/90 bg-white p-5 shadow-xs">
      <div>
        <div class="flex items-start justify-between gap-2">
          <p class="text-xs font-medium tracking-wide text-stone-500 uppercase">Caja de Hoy</p>
          <DeltaPill delta={props.today.revenueDeltaPct} suffix="vs sem. ant." />
        </div>
        <p class="mt-2.5 text-3xl font-semibold tracking-tight text-stone-900">
          {formatExactEur(props.today.revenueTotalEur)}
        </p>

        <div class="mt-3 flex flex-wrap gap-1.5 text-[11px]">
          <span class="rounded-lg bg-stone-100 px-2 py-1 text-stone-700">
            Tarjeta:{" "}
            <strong class="font-semibold">{formatWholeEur(props.today.revenueCardEur)}</strong>
          </span>
          <span class="rounded-lg bg-stone-100 px-2 py-1 text-stone-700">
            Efectivo:{" "}
            <strong class="font-semibold">{formatWholeEur(props.today.revenueCashEur)}</strong>
          </span>
          <span class="rounded-lg bg-stone-100 px-2 py-1 text-stone-700">
            Online:{" "}
            <strong class="font-semibold">{formatWholeEur(props.today.revenueOnlineEur)}</strong>
          </span>
        </div>
      </div>

      <div class="mt-4 space-y-1.5 border-t border-stone-100 pt-3">
        <For each={props.today.centers}>
          {(center) => (
            <div class="flex items-center justify-between text-xs">
              <span class="flex items-center gap-2 text-stone-600">
                <span
                  class="h-2.5 w-2.5 rounded-full"
                  style={{ "background-color": center.color || "#a8a29e" }}
                />
                {center.label}
              </span>
              <span class="font-semibold text-stone-900">{formatExactEur(center.revenueEur)}</span>
            </div>
          )}
        </For>
      </div>
    </div>
  );
}

function TodayScheduleCard(props: { today: AdminDashboardToday }) {
  return (
    <div class="flex flex-col justify-between rounded-2xl border border-stone-200/90 bg-white p-5 shadow-xs">
      <div>
        <div class="flex items-start justify-between gap-2">
          <p class="text-xs font-medium tracking-wide text-stone-500 uppercase">
            Agenda y Ocupación
          </p>
          <Show when={props.today.occupancyPct !== null}>
            <span class="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200/80">
              {props.today.occupancyPct}% ocupado
            </span>
          </Show>
        </div>

        <div class="mt-2.5 flex items-baseline gap-2">
          <p class="text-3xl font-semibold tracking-tight text-stone-900">
            {props.today.appointmentsCount}
          </p>
          <span class="text-sm text-stone-500">
            {props.today.appointmentsCount === 1 ? "cita hoy" : "citas hoy"}
          </span>
        </div>
        <p class="mt-1 text-xs text-stone-500">
          {props.today.bookedHours} h reservadas de {props.today.scheduledHours} h de turno
        </p>
      </div>

      <div class="mt-4 space-y-2.5 border-t border-stone-100 pt-3">
        <For each={props.today.centers}>
          {(center) => (
            <div class="space-y-1">
              <div class="flex items-center justify-between text-xs">
                <span class="flex items-center gap-2 text-stone-600">
                  <span
                    class="h-2.5 w-2.5 rounded-full"
                    style={{ "background-color": center.color || "#a8a29e" }}
                  />
                  {center.label}
                </span>
                <span class="text-stone-700">
                  <strong class="font-semibold text-stone-900">{center.appointmentsCount}</strong>{" "}
                  citas
                  <Show when={center.occupancyPct !== null}>
                    <span class="text-stone-400"> · {center.occupancyPct}%</span>
                  </Show>
                </span>
              </div>
              <div class="h-1.5 w-full overflow-hidden rounded-full bg-stone-100">
                <div
                  class="h-full rounded-full bg-emerald-600 transition-all"
                  style={{ width: `${center.occupancyPct ?? 0}%` }}
                />
              </div>
            </div>
          )}
        </For>
      </div>
    </div>
  );
}

function UpcomingAbsencesCard(props: { upcomingAbsences: AdminDashboardAbsenceItem[] }) {
  return (
    <div class="flex flex-col justify-between rounded-2xl border border-stone-200/90 bg-white p-5 shadow-xs">
      <div>
        <div class="flex items-center justify-between">
          <p class="text-xs font-medium tracking-wide text-stone-500 uppercase">
            Ausencias y Cierres (7 días)
          </p>
          <A href="/cierres" class="text-xs font-medium text-stone-500 hover:text-stone-900">
            Ver cierres →
          </A>
        </div>

        <Show
          when={props.upcomingAbsences.length > 0}
          fallback={
            <div class="mt-6 flex flex-col items-center justify-center rounded-xl bg-emerald-50/70 px-4 py-6 text-center">
              <span class="text-xs font-semibold text-emerald-800">
                Equipo completo esta semana
              </span>
              <span class="mt-1 text-[11px] text-emerald-700/80">
                Sin ausencias ni cierres programados en los próximos 7 días.
              </span>
            </div>
          }
        >
          <div class="mt-3 space-y-2">
            <For each={props.upcomingAbsences.slice(0, 5)}>
              {(absence) => {
                const range =
                  absence.fromDate === absence.toDate
                    ? formatDayMonth(absence.fromDate)
                    : `${formatDayMonth(absence.fromDate)}–${formatDayMonth(absence.toDate)}`;
                return (
                  <div class="flex items-center justify-between gap-2 rounded-xl border border-stone-100 bg-stone-50/80 px-3 py-2 text-xs">
                    <div class="min-w-0">
                      <div class="flex items-center gap-1.5">
                        <span class="truncate font-semibold text-stone-900">{absence.label}</span>
                        <Show when={absence.isToday}>
                          <span class="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                            Hoy
                          </span>
                        </Show>
                      </div>
                      <p class="truncate text-[11px] text-stone-500">
                        {formatAbsenceTypeLabel(absence.type)}
                        <Show when={absence.description}> · {absence.description}</Show>
                      </p>
                    </div>
                    <span class="shrink-0 font-medium text-stone-700">{range}</span>
                  </div>
                );
              }}
            </For>
          </div>
        </Show>
      </div>
    </div>
  );
}

export function TodayPulseSection(props: TodayPulseSectionProps) {
  return (
    <div class="space-y-2.5">
      <h2 class="text-xs font-semibold tracking-wider text-stone-500 uppercase">Pulso de Hoy</h2>
      <div class="grid gap-4 lg:grid-cols-3">
        <TodayRevenueCard today={props.today} />
        <TodayScheduleCard today={props.today} />
        <UpcomingAbsencesCard upcomingAbsences={props.upcomingAbsences} />
      </div>
    </div>
  );
}
