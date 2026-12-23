import type { AdminHolidayEntryBalance, AdminWorkerHolidaySummaryItem } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import {
  formatHolidayDays,
  formatIsoToEs,
  HOLIDAY_CATEGORY_LABELS,
  HOLIDAY_ENTRY_STATUS_META,
} from "./holidayBalanceFormat";

export interface WorkerHolidayLedgerModalProps {
  worker: AdminWorkerHolidaySummaryItem;
  year: number;
  onAddEntry: (workerIndex: number) => void;
  onEditEntry: (workerIndex: number, entry: AdminHolidayEntryBalance) => void;
  onDeleteEntry: (entry: AdminHolidayEntryBalance, workerLabel: string) => void;
  onClose: () => void;
}

interface LedgerEntryCardProps {
  entry: AdminHolidayEntryBalance;
  onEdit: () => void;
  onDelete: () => void;
}

function LedgerEntryCard(props: LedgerEntryCardProps) {
  const statusMeta = () => HOLIDAY_ENTRY_STATUS_META[props.entry.status];

  return (
    <div class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-200 bg-stone-50/40 p-3.5">
      <div class="space-y-1">
        <div class="flex flex-wrap items-center gap-2">
          <span
            class={`text-sm font-bold ${
              props.entry.days >= 0 ? "text-emerald-700" : "text-rose-700"
            }`}
          >
            {props.entry.days > 0
              ? `+${formatHolidayDays(props.entry.days)}`
              : formatHolidayDays(props.entry.days)}{" "}
            días
          </span>
          <span class="rounded-full bg-stone-200/70 px-2 py-0.5 text-[11px] font-medium text-stone-700">
            {HOLIDAY_CATEGORY_LABELS[props.entry.category]}
          </span>
          <span
            class={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${statusMeta().className}`}
          >
            {statusMeta().label}
          </span>
        </div>
        <div class="text-xs font-medium text-stone-800">{props.entry.description}</div>
        <div class="flex flex-wrap gap-3 text-[11px] text-stone-500">
          <span>
            Caducidad:{" "}
            {props.entry.expiresAt ? formatIsoToEs(props.entry.expiresAt) : "Sin caducidad"}
          </span>
          <Show when={props.entry.days > 0}>
            <span>Consumidos: {formatHolidayDays(props.entry.consumedDays)}</span>
            <span>Restantes: {formatHolidayDays(props.entry.remainingDays)}</span>
            <Show when={props.entry.expiredDays > 0}>
              <span class="text-rose-600">
                Caducados: {formatHolidayDays(props.entry.expiredDays)}
              </span>
            </Show>
          </Show>
        </div>
      </div>

      <div class="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => props.onEdit()}
          class="cursor-pointer rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-50"
        >
          Editar
        </button>
        <button
          type="button"
          onClick={() => props.onDelete()}
          class="cursor-pointer rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
        >
          Eliminar
        </button>
      </div>
    </div>
  );
}

export function WorkerHolidayLedgerModal(props: WorkerHolidayLedgerModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Movimientos de ${props.worker.workerLabel}`}
      class="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/40 p-4 backdrop-blur-[1px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) props.onClose();
      }}
    >
      <div class="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xl">
        <div class="flex items-center justify-between border-b border-stone-100 px-5 py-4">
          <div>
            <h3 class="text-base font-semibold text-stone-900">
              Movimientos de {props.worker.workerLabel} · {props.year}
            </h3>
            <p class="mt-0.5 text-xs text-stone-500">
              Asignados: {formatHolidayDays(props.worker.allocatedDays)} · Usados:{" "}
              {formatHolidayDays(props.worker.usedDays)} · Caducados:{" "}
              {formatHolidayDays(props.worker.expiredDays)} · Disponibles:{" "}
              <strong>{formatHolidayDays(props.worker.availableDays)}</strong>
            </p>
          </div>
          <div class="flex items-center gap-2">
            <button
              type="button"
              onClick={() => props.onAddEntry(props.worker.workerIndex)}
              class="cursor-pointer rounded-xl bg-[#56ab29] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#499522]"
            >
              + Añadir movimiento
            </button>
            <button
              type="button"
              onClick={() => props.onClose()}
              class="cursor-pointer rounded-xl border border-stone-200 px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
            >
              Cerrar
            </button>
          </div>
        </div>

        <div class="flex-1 overflow-y-auto p-5">
          <Show
            when={props.worker.entries.length > 0}
            fallback={
              <p class="py-8 text-center text-xs text-stone-500">
                Sin movimientos registrados en {props.year}.
              </p>
            }
          >
            <div class="space-y-2.5">
              <For each={props.worker.entries}>
                {(entry) => (
                  <LedgerEntryCard
                    entry={entry}
                    onEdit={() => props.onEditEntry(props.worker.workerIndex, entry)}
                    onDelete={() => props.onDeleteEntry(entry, props.worker.workerLabel)}
                  />
                )}
              </For>
            </div>
          </Show>
        </div>
      </div>
    </div>
  );
}
