import type { AdminWorkerHolidaySummaryItem } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import {
  formatHolidayDays,
  formatIsoToEs,
  getAvailableDaysBadgeClass,
} from "./holidayBalanceFormat";

export interface HolidayBalanceTableProps {
  year: number;
  loading: boolean;
  workers: AdminWorkerHolidaySummaryItem[];
  focusedWorkerIndex: number | null;
  onAddDaysForWorker: (workerIndex: number) => void;
  onOpenLedgerForWorker: (workerIndex: number) => void;
}

interface HolidayBalanceRowProps {
  worker: AdminWorkerHolidaySummaryItem;
  isFocused: boolean;
  onAddDays: () => void;
  onOpenLedger: () => void;
}

function HolidayBalanceRow(props: HolidayBalanceRowProps) {
  return (
    <tr class={props.isFocused ? "bg-emerald-50/50" : "hover:bg-stone-50/70"}>
      <td class="px-4 py-3">
        <div class="font-semibold text-stone-900">{props.worker.workerLabel}</div>
        <div class="text-[11px] text-stone-500">{props.worker.workerFullName}</div>
      </td>
      <td class="px-3 py-3 text-right font-medium text-stone-800">
        {formatHolidayDays(props.worker.allocatedDays)}
      </td>
      <td class="px-3 py-3 text-right text-stone-700">
        {formatHolidayDays(props.worker.usedDays)}
      </td>
      <td class="px-3 py-3 text-right text-amber-700">
        {formatHolidayDays(props.worker.pendingDays)}
      </td>
      <td class="px-3 py-3 text-right text-rose-600">
        {formatHolidayDays(props.worker.expiredDays)}
      </td>
      <td class="px-3 py-3 text-right">
        <span
          class={`inline-flex rounded-full px-2 py-0.5 font-semibold ${getAvailableDaysBadgeClass(props.worker.availableDays)}`}
        >
          {formatHolidayDays(props.worker.availableDays)}
        </span>
      </td>
      <td class="px-3 py-3">
        <Show
          when={props.worker.expiringSoonDays > 0}
          fallback={<span class="text-stone-400">—</span>}
        >
          <span class="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">
            {formatHolidayDays(props.worker.expiringSoonDays)} d. caducan{" "}
            {props.worker.nextExpiryDate ? formatIsoToEs(props.worker.nextExpiryDate) : ""}
          </span>
        </Show>
      </td>
      <td class="px-4 py-3 text-right">
        <div class="inline-flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => props.onAddDays()}
            class="cursor-pointer rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-[11px] font-medium text-stone-700 hover:bg-stone-50"
          >
            + Días
          </button>
          <button
            type="button"
            onClick={() => props.onOpenLedger()}
            class="cursor-pointer rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1 text-[11px] font-semibold text-stone-800 hover:bg-stone-100"
          >
            Movimientos ({props.worker.entries.length})
          </button>
        </div>
      </td>
    </tr>
  );
}

export function HolidayBalanceTable(props: HolidayBalanceTableProps) {
  return (
    <div class="rounded-2xl border border-stone-200/90 bg-white shadow-xs">
      <div class="border-b border-stone-100 px-5 py-3.5">
        <h2 class="text-sm font-semibold text-stone-900">Resumen de vacaciones · {props.year}</h2>
        <p class="mt-0.5 text-xs text-stone-500">
          Saldo calculado desde el libro de movimientos (FEFO por caducidad).
        </p>
      </div>

      <div class="overflow-x-auto">
        <Show
          when={!props.loading}
          fallback={
            <p class="p-6 text-center text-xs text-stone-500">Cargando resumen de vacaciones…</p>
          }
        >
          <table class="w-full text-left text-xs">
            <thead>
              <tr class="border-b border-stone-100 bg-stone-50/70 text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
                <th class="px-4 py-2.5">Empleado</th>
                <th class="px-3 py-2.5 text-right">Asignados</th>
                <th class="px-3 py-2.5 text-right">Usados</th>
                <th class="px-3 py-2.5 text-right">Pendientes</th>
                <th class="px-3 py-2.5 text-right">Caducados</th>
                <th class="px-3 py-2.5 text-right">Disponibles</th>
                <th class="px-3 py-2.5">Alertas</th>
                <th class="px-4 py-2.5 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-stone-100">
              <For each={props.workers}>
                {(worker) => (
                  <HolidayBalanceRow
                    worker={worker}
                    isFocused={props.focusedWorkerIndex === worker.workerIndex}
                    onAddDays={() => props.onAddDaysForWorker(worker.workerIndex)}
                    onOpenLedger={() => props.onOpenLedgerForWorker(worker.workerIndex)}
                  />
                )}
              </For>
            </tbody>
          </table>
        </Show>
      </div>
    </div>
  );
}
