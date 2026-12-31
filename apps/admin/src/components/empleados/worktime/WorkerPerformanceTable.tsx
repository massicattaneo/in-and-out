import {
  formatSpanishNumber,
  formatSpanishPercent,
  type AdminWorktimeWorkerContribution,
} from "@in-and-out/domain";
import { For, Show } from "solid-js";
import { MetricTooltip } from "./MetricTooltip";
import {
  formatHours,
  formatIsoToEs,
  formatSignedHoursDelta,
  hoursDeltaColorClass,
  occupancyBadgeColor,
  occupancyBarColor,
  type WorkerSortKey,
} from "./worktimeReport";

export interface WorkerPerformanceTableProps {
  workers: ReadonlyArray<AdminWorktimeWorkerContribution>;
  previousFromDate: string;
  previousToDate: string;
  downloadingPdf: boolean;
  isValidRange: boolean;
  onToggleSort: (key: WorkerSortKey) => void;
  onDownloadWorkerPdf: (workerIndex: number) => void;
  onOpenReminderModal: (worker: AdminWorktimeWorkerContribution) => void;
}

function WorkerPerformanceRow(props: {
  worker: AdminWorktimeWorkerContribution;
  downloadDisabled: boolean;
  onDownloadPdf: (workerIndex: number) => void;
  onOpenReminderModal: (worker: AdminWorktimeWorkerContribution) => void;
}) {
  return (
    <tr class="hover:bg-stone-50/70">
      <td class="px-4 py-3">
        <div class="flex items-center gap-1.5">
          <span class="font-semibold text-stone-900">{props.worker.workerLabel}</span>
          <Show when={props.worker.deleted}>
            <span class="rounded-full bg-stone-200 px-1.5 py-0.5 text-[10px] font-medium text-stone-600">
              Inactiva
            </span>
          </Show>
        </div>
        <div class="text-[11px] text-stone-500">
          {formatSpanishPercent(props.worker.percentage, 1)} del equipo
        </div>
      </td>
      <td class="px-3 py-3 text-right">
        <div class="font-semibold text-stone-900">{formatHours(props.worker.hours)}</div>
        <div class="text-[11px] text-stone-400">Plan: {formatHours(props.worker.plannedHours)}</div>
      </td>
      <td class="px-3 py-3 text-right">
        <span class={`font-medium ${hoursDeltaColorClass(props.worker.hoursDelta)}`}>
          {formatSignedHoursDelta(props.worker.hoursDelta)} h
        </span>
      </td>
      <td class="px-3 py-3">
        <div class="flex items-center gap-2">
          <div class="h-2 flex-1 overflow-hidden rounded-full bg-stone-100">
            <div
              class={`h-full rounded-full ${occupancyBarColor(props.worker.occupancyRate)}`}
              style={{
                width: `${Math.min(100, Math.max(0, props.worker.occupancyRate))}%`,
              }}
            />
          </div>
          <span
            class={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${occupancyBadgeColor(props.worker.occupancyRate)}`}
          >
            {formatSpanishPercent(props.worker.occupancyRate, 0)}
          </span>
        </div>
      </td>
      <td class="px-3 py-3 text-right">
        <div class="font-medium text-stone-900">{props.worker.appointmentsCount}</div>
        <div class="text-[11px] text-stone-400">
          {props.worker.avgAppointmentMinutes > 0
            ? `${props.worker.avgAppointmentMinutes}′ media`
            : "—"}
        </div>
      </td>
      <td class="px-3 py-3 text-right">
        <Show when={props.worker.overtimeDays > 0} fallback={<span class="text-stone-400">—</span>}>
          <span class="rounded-full bg-orange-50 px-2 py-0.5 font-medium text-orange-800">
            {props.worker.overtimeDays}d (+
            {formatSpanishNumber(props.worker.overtimeHours, {
              minimumFractionDigits: 1,
              maximumFractionDigits: 1,
            })}
            h)
          </span>
        </Show>
      </td>
      <td class="px-3 py-3 text-right">
        <Show when={props.worker.pendingDays > 0} fallback={<span class="text-stone-400">0</span>}>
          <button
            type="button"
            onClick={() => props.onOpenReminderModal(props.worker)}
            title={`Enviar recordatorio a ${props.worker.workerLabel} para marcar horas pendientes`}
            class="inline-flex cursor-pointer items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 font-semibold text-amber-900 transition hover:bg-amber-200 hover:underline"
          >
            <span>{props.worker.pendingDays}</span>
            <span aria-hidden="true">↗</span>
          </button>
        </Show>
      </td>
      <td class="px-3 py-3 text-right">
        <Show
          when={props.worker.sickLeaveDays > 0}
          fallback={<span class="text-stone-400">0</span>}
        >
          <span class="rounded-full bg-rose-50 px-2 py-0.5 font-medium text-rose-700">
            {props.worker.sickLeaveDays} d.
          </span>
        </Show>
      </td>
      <td class="px-4 py-3 text-right">
        <button
          type="button"
          disabled={props.downloadDisabled}
          onClick={() => props.onDownloadPdf(props.worker.workerIndex)}
          class="cursor-pointer rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-[11px] font-medium text-stone-700 hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          PDF
        </button>
      </td>
    </tr>
  );
}

export function WorkerPerformanceTable(props: WorkerPerformanceTableProps) {
  return (
    <div class="rounded-2xl border border-stone-200/90 bg-white shadow-xs">
      <div class="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 px-5 py-3.5">
        <div>
          <h2 class="text-sm font-semibold text-stone-900">Rendimiento por empleada</h2>
          <p class="mt-0.5 text-xs text-stone-500">
            Haz clic en las columnas para ordenar. Comparativa frente al periodo{" "}
            {formatIsoToEs(props.previousFromDate)} – {formatIsoToEs(props.previousToDate)}.
          </p>
        </div>
      </div>

      <div class="overflow-x-auto">
        <Show
          when={props.workers.length > 0}
          fallback={
            <p class="p-6 text-center text-xs text-stone-500">
              Sin datos de empleadas en el periodo seleccionado.
            </p>
          }
        >
          <table class="w-full text-left text-xs">
            <thead>
              <tr class="border-b border-stone-100 bg-stone-50/70 text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
                <th class="px-4 py-2.5">
                  Empleada
                  <MetricTooltip text="Nombre de la empleada y porcentaje que representan sus horas sobre el total del equipo." />
                </th>
                <th class="px-3 py-2.5 text-right">
                  <button
                    type="button"
                    onClick={() => props.onToggleSort("hours")}
                    class="cursor-pointer hover:text-stone-900"
                  >
                    Trabajadas / Plan.
                  </button>
                  <MetricTooltip
                    align="right"
                    text="Horas fichadas como trabajadas frente a las horas previstas según los turnos del calendario (descontando pausas, vacaciones, bajas y festivos)."
                  />
                </th>
                <th class="px-3 py-2.5 text-right">
                  <button
                    type="button"
                    onClick={() => props.onToggleSort("hoursDelta")}
                    class="cursor-pointer hover:text-stone-900"
                  >
                    Desv.
                  </button>
                  <MetricTooltip
                    align="right"
                    text="Desviación de horas (Trabajadas − Planificadas). Positivo (+) indica horas de más; negativo (−) indica horas de menos."
                  />
                </th>
                <th class="min-w-[160px] px-3 py-2.5">
                  <button
                    type="button"
                    onClick={() => props.onToggleSort("occupancyRate")}
                    class="cursor-pointer hover:text-stone-900"
                  >
                    Ocupación cabina
                  </button>
                  <MetricTooltip
                    align="center"
                    text="Porcentaje del turno ocupado con citas reales (horas en citas ÷ horas trabajadas). Verde ≥75%, ámbar 50–74%, rojo <50%."
                  />
                </th>
                <th class="px-3 py-2.5 text-right">
                  <button
                    type="button"
                    onClick={() => props.onToggleSort("appointmentsCount")}
                    class="cursor-pointer hover:text-stone-900"
                  >
                    Citas
                  </button>
                  <MetricTooltip
                    align="right"
                    text="Total de citas realizadas en el periodo y duración media en minutos por cada cita."
                  />
                </th>
                <th class="px-3 py-2.5 text-right">
                  <button
                    type="button"
                    onClick={() => props.onToggleSort("overtimeDays")}
                    class="cursor-pointer hover:text-stone-900"
                  >
                    Extras (&gt;8h)
                  </button>
                  <MetricTooltip
                    align="right"
                    text="Días en los que la jornada superó las 8 horas y suma total de horas extra acumuladas por encima de 8h/día."
                  />
                </th>
                <th class="px-3 py-2.5 text-right">
                  Pend.
                  <MetricTooltip
                    align="right"
                    text="Días con registro horario todavía en estado «pendiente» de confirmar o firmar."
                  />
                </th>
                <th class="px-3 py-2.5 text-right">
                  Bajas
                  <MetricTooltip
                    align="right"
                    text="Días de baja médica o ausencia registrada (tipo baja) dentro del periodo seleccionado."
                  />
                </th>
                <th class="px-4 py-2.5 text-right">
                  Libro PDF
                  <MetricTooltip
                    align="right"
                    text="Descarga el PDF del Libro de Firmas (registro de jornada) individual de esta empleada para el periodo seleccionado."
                  />
                </th>
              </tr>
            </thead>
            <tbody class="divide-y divide-stone-100">
              <For each={props.workers}>
                {(worker) => (
                  <WorkerPerformanceRow
                    worker={worker}
                    downloadDisabled={props.downloadingPdf || !props.isValidRange}
                    onDownloadPdf={props.onDownloadWorkerPdf}
                    onOpenReminderModal={props.onOpenReminderModal}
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
