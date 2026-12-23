import type { WorkerHolidaySummary } from "@in-and-out/domain";
import { A } from "@solidjs/router";
import { Show } from "solid-js";
import { formatDaysValue, formatSpanishShortDate } from "../../utils/format";

export interface HolidayBalanceCardProps {
  summary: WorkerHolidaySummary;
}

export function HolidayBalanceCard(props: HolidayBalanceCardProps) {
  const nextExpiryDate = () =>
    props.summary.expiringSoonDays > 0 ? props.summary.nextExpiryDate : null;

  return (
    <div class="rounded-3xl border border-stone-200/80 bg-white p-4 shadow-2xs">
      <div class="flex items-center justify-between gap-2">
        <h2 class="text-xs font-semibold tracking-wider text-stone-500 uppercase">
          Vacaciones {props.summary.year}
        </h2>
        <span class="text-[11px] font-medium text-stone-400">
          Asignados: {formatDaysValue(props.summary.allocatedDays)} d
        </span>
      </div>

      <div class="mt-3 grid grid-cols-3 gap-2">
        <div class="rounded-2xl border border-[#d3edc4] bg-[#f5faf2] px-3 py-2.5 text-center">
          <div class="text-xl leading-tight font-bold text-[#36671b]">
            {formatDaysValue(props.summary.availableDays)}
          </div>
          <div class="mt-0.5 text-[11px] font-medium text-[#36671b]/80">Disponibles</div>
        </div>
        <div class="rounded-2xl border border-stone-200/80 bg-stone-50 px-3 py-2.5 text-center">
          <div
            class={`text-xl leading-tight font-bold ${
              props.summary.pendingDays > 0 ? "text-amber-600" : "text-stone-800"
            }`}
          >
            {formatDaysValue(props.summary.pendingDays)}
          </div>
          <div class="mt-0.5 text-[11px] font-medium text-stone-500">Pendientes</div>
        </div>
        <div class="rounded-2xl border border-stone-200/80 bg-stone-50 px-3 py-2.5 text-center">
          <div class="text-xl leading-tight font-bold text-stone-800">
            {formatDaysValue(props.summary.usedDays)}
          </div>
          <div class="mt-0.5 text-[11px] font-medium text-stone-500">Disfrutados</div>
        </div>
      </div>

      <Show when={nextExpiryDate()}>
        {(expiryDate) => (
          <div class="mt-3 flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
            <span aria-hidden="true">⏳</span>
            <span>
              Tienes <strong>{formatDaysValue(props.summary.expiringSoonDays)} días</strong> que
              caducan el <strong>{formatSpanishShortDate(expiryDate())}</strong>.
            </span>
          </div>
        )}
      </Show>

      <div class="mt-3 grid grid-cols-2 gap-2">
        <A
          href="/vacaciones"
          class="flex min-h-[44px] items-center justify-center rounded-2xl border border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-stone-800 transition hover:bg-stone-50 active:scale-[0.99]"
        >
          Ver vacaciones
        </A>
        <A
          href="/vacaciones?solicitar=1"
          class="flex min-h-[44px] items-center justify-center rounded-2xl bg-[#56ab29] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#499322] active:scale-[0.99]"
        >
          Pedir vacaciones
        </A>
      </div>
    </div>
  );
}
