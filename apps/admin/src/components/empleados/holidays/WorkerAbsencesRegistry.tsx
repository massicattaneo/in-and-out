import type { AdminClosureItem, AdminWorkerHolidaySummaryItem } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import {
  formatIsoToEs,
  getClosureStatusBadge,
  type AbsenceFilterStatus,
  type AbsenceFilterType,
} from "./holidayBalanceFormat";

export interface WorkerAbsencesRegistryProps {
  closures: AdminClosureItem[];
  workers: AdminWorkerHolidaySummaryItem[];
  filterWorkerIndex: string;
  filterType: AbsenceFilterType;
  filterStatus: AbsenceFilterStatus;
  searchQuery: string;
  onFilterWorkerChange: (value: string) => void;
  onFilterTypeChange: (value: AbsenceFilterType) => void;
  onFilterStatusChange: (value: AbsenceFilterStatus) => void;
  onSearchQueryChange: (value: string) => void;
  onApprove: (closure: AdminClosureItem) => void;
  onReject: (closure: AdminClosureItem) => void;
  onDelete: (closure: AdminClosureItem) => void;
}

interface AbsencesFilterControlsProps {
  workers: AdminWorkerHolidaySummaryItem[];
  filterWorkerIndex: string;
  filterType: AbsenceFilterType;
  filterStatus: AbsenceFilterStatus;
  searchQuery: string;
  onFilterWorkerChange: (value: string) => void;
  onFilterTypeChange: (value: AbsenceFilterType) => void;
  onFilterStatusChange: (value: AbsenceFilterStatus) => void;
  onSearchQueryChange: (value: string) => void;
}

function AbsencesFilterControls(props: AbsencesFilterControlsProps) {
  return (
    <div class="flex flex-wrap items-center gap-2">
      <select
        aria-label="Filtrar por empleado"
        value={props.filterWorkerIndex}
        onChange={(e) => props.onFilterWorkerChange(e.currentTarget.value)}
        class="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs text-stone-700"
      >
        <option value="all">Todos los empleados</option>
        <For each={props.workers}>
          {(w) => <option value={String(w.workerIndex)}>{w.workerLabel}</option>}
        </For>
      </select>

      <select
        aria-label="Filtrar por tipo"
        value={props.filterType}
        onChange={(e) => props.onFilterTypeChange(e.currentTarget.value as AbsenceFilterType)}
        class="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs text-stone-700"
      >
        <option value="all">Todos los tipos</option>
        <option value="holiday">Vacaciones</option>
        <option value="exception">Bajas</option>
      </select>

      <select
        aria-label="Filtrar por estado"
        value={props.filterStatus}
        onChange={(e) => props.onFilterStatusChange(e.currentTarget.value as AbsenceFilterStatus)}
        class="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs text-stone-700"
      >
        <option value="all">Todos los estados</option>
        <option value="accepted">Aprobada</option>
        <option value="pending">Pendiente</option>
        <option value="rejected">Rechazada</option>
      </select>

      <input
        type="search"
        placeholder="Buscar…"
        value={props.searchQuery}
        onInput={(e) => props.onSearchQueryChange(e.currentTarget.value)}
        class="w-40 rounded-lg border border-stone-200 px-2.5 py-1.5 text-xs text-stone-800 placeholder:text-stone-400"
      />
    </div>
  );
}

interface AbsenceRegistryRowProps {
  item: AdminClosureItem;
  onApprove: () => void;
  onReject: () => void;
  onDelete: () => void;
}

function AbsenceRegistryRow(props: AbsenceRegistryRowProps) {
  const statusBadge = () => getClosureStatusBadge(props.item.status);
  const isHoliday = () => props.item.type === "holiday";

  return (
    <tr class="hover:bg-stone-50/70">
      <td class="px-4 py-2.5 font-semibold text-stone-900">
        {props.item.workerLabel ?? `Empleado #${props.item.workerIndex}`}
      </td>
      <td class="px-3 py-2.5">
        <span
          class={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${
            isHoliday() ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-700"
          }`}
        >
          {isHoliday() ? "Vacaciones" : "Baja"}
        </span>
      </td>
      <td class="px-3 py-2.5 text-stone-700">{props.item.description}</td>
      <td class="px-3 py-2.5 text-stone-700">
        {formatIsoToEs(props.item.fromDate)}
        <Show when={props.item.toDate !== props.item.fromDate}>
          {" "}
          – {formatIsoToEs(props.item.toDate)}
        </Show>
      </td>
      <td class="px-3 py-2.5 text-right font-medium text-stone-700">{props.item.daysCount}</td>
      <td class="px-3 py-2.5">
        <span
          class={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${statusBadge().className}`}
        >
          {statusBadge().label}
        </span>
      </td>
      <td class="px-4 py-2.5 text-right">
        <div class="inline-flex items-center gap-1.5">
          <Show when={isHoliday() && props.item.status === "pending"}>
            <button
              type="button"
              onClick={() => props.onApprove()}
              class="cursor-pointer rounded-lg bg-[#56ab29] px-2 py-1 text-[11px] font-semibold text-white hover:bg-[#499522]"
            >
              Aprobar
            </button>
            <button
              type="button"
              onClick={() => props.onReject()}
              class="cursor-pointer rounded-lg border border-rose-200 bg-white px-2 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-50"
            >
              Rechazar
            </button>
          </Show>
          <button
            type="button"
            onClick={() => props.onDelete()}
            class="cursor-pointer rounded-lg border border-stone-200 px-2 py-1 text-[11px] font-medium text-stone-600 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
          >
            Eliminar
          </button>
        </div>
      </td>
    </tr>
  );
}

export function WorkerAbsencesRegistry(props: WorkerAbsencesRegistryProps) {
  return (
    <div class="rounded-2xl border border-stone-200/90 bg-white shadow-xs">
      <div class="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 px-5 py-3.5">
        <div>
          <h2 class="text-sm font-semibold text-stone-900">
            Registro de Vacaciones y Bajas ({props.closures.length})
          </h2>
        </div>

        <AbsencesFilterControls
          workers={props.workers}
          filterWorkerIndex={props.filterWorkerIndex}
          filterType={props.filterType}
          filterStatus={props.filterStatus}
          searchQuery={props.searchQuery}
          onFilterWorkerChange={(v) => props.onFilterWorkerChange(v)}
          onFilterTypeChange={(v) => props.onFilterTypeChange(v)}
          onFilterStatusChange={(v) => props.onFilterStatusChange(v)}
          onSearchQueryChange={(v) => props.onSearchQueryChange(v)}
        />
      </div>

      <div class="overflow-x-auto">
        <Show
          when={props.closures.length > 0}
          fallback={
            <p class="p-6 text-center text-xs text-stone-500">
              No hay vacaciones ni bajas registradas con los filtros seleccionados.
            </p>
          }
        >
          <table class="w-full text-left text-xs">
            <thead>
              <tr class="border-b border-stone-100 bg-stone-50/70 text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
                <th class="px-4 py-2.5">Empleado</th>
                <th class="px-3 py-2.5">Tipo</th>
                <th class="px-3 py-2.5">Descripción</th>
                <th class="px-3 py-2.5">Periodo</th>
                <th class="px-3 py-2.5 text-right">Días nat.</th>
                <th class="px-3 py-2.5">Estado</th>
                <th class="px-4 py-2.5 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-stone-100">
              <For each={props.closures}>
                {(item) => (
                  <AbsenceRegistryRow
                    item={item}
                    onApprove={() => props.onApprove(item)}
                    onReject={() => props.onReject(item)}
                    onDelete={() => props.onDelete(item)}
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
