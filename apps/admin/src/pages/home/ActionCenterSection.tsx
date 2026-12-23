import type { AdminClosureItem, AdminDashboardAlerts } from "@in-and-out/domain";
import { A } from "@solidjs/router";
import { For, Show } from "solid-js";
import { formatShortDate, formatWholeEur, hasOperationalAlerts } from "./homeFormatting";

export interface HolidayDecisionRequest {
  id: string;
  workerName: string;
  status: "accepted" | "rejected";
}

export interface ActionCenterSectionProps {
  alerts: AdminDashboardAlerts;
  pendingHolidays: AdminClosureItem[];
  busyHolidayId: string | null;
  onHolidayDecision: (request: HolidayDecisionRequest) => void;
}

function OperationalAlertBadges(props: { alerts: AdminDashboardAlerts }) {
  return (
    <Show when={hasOperationalAlerts(props.alerts)}>
      <div class="flex flex-wrap items-center gap-2">
        <Show when={!props.alerts.bookingOnlineEnabled}>
          <A
            href="/ajustes"
            class="inline-flex items-center gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-900 transition hover:bg-rose-100"
          >
            <span class="h-2 w-2 rounded-full bg-rose-500" />
            Reservas online desactivadas
            <span class="text-rose-600">→ Ajustes</span>
          </A>
        </Show>

        <Show when={props.alerts.pendingProductOrdersCount > 0}>
          <a
            href="/center/online"
            class="inline-flex items-center gap-2 rounded-xl border border-sky-300 bg-sky-50 px-3.5 py-2 text-xs font-semibold text-sky-900 transition hover:bg-sky-100"
          >
            <span class="h-2 w-2 rounded-full bg-sky-500" />
            {props.alerts.pendingProductOrdersCount === 1
              ? "1 pedido online pendiente de envío"
              : `${props.alerts.pendingProductOrdersCount} pedidos online pendientes de envío`}
            <span class="text-sky-600">↗</span>
          </a>
        </Show>

        <Show when={props.alerts.highCashCentersCount > 0}>
          <span class="inline-flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900">
            <span class="h-2 w-2 rounded-full bg-amber-500" />
            {props.alerts.highCashCentersCount === 1
              ? `1 centro supera ${formatWholeEur(props.alerts.highCashThresholdEur)} en efectivo`
              : `${props.alerts.highCashCentersCount} centros superan ${formatWholeEur(props.alerts.highCashThresholdEur)} en efectivo`}
          </span>
        </Show>
      </div>
    </Show>
  );
}

function PendingHolidayRow(props: {
  holiday: AdminClosureItem;
  busyHolidayId: string | null;
  onDecision: (request: HolidayDecisionRequest) => void;
}) {
  const workerName = () => props.holiday.workerLabel || props.holiday.description;
  const rangeLabel = () =>
    props.holiday.fromDate === props.holiday.toDate
      ? formatShortDate(props.holiday.fromDate)
      : `${formatShortDate(props.holiday.fromDate)} – ${formatShortDate(props.holiday.toDate)}`;
  const isBusy = () => props.busyHolidayId === props.holiday.id;

  return (
    <div class="flex flex-col justify-between gap-2 rounded-xl border border-amber-200/90 bg-white/95 px-3.5 py-2.5 sm:flex-row sm:items-center">
      <div class="flex flex-wrap items-center gap-2 text-xs text-stone-800">
        <strong class="font-semibold text-stone-950">{workerName()}</strong>
        <span class="text-stone-400">·</span>
        <span>{rangeLabel()}</span>
        <span class="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-900">
          {props.holiday.daysCount} {props.holiday.daysCount === 1 ? "día" : "días"}
        </span>
        <Show when={props.holiday.description && props.holiday.description !== workerName()}>
          <span class="text-stone-500">({props.holiday.description})</span>
        </Show>
      </div>

      <div class="flex items-center gap-1.5">
        <button
          type="button"
          disabled={isBusy()}
          onClick={() =>
            props.onDecision({
              id: props.holiday.id,
              workerName: workerName(),
              status: "accepted",
            })
          }
          class="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
        >
          Aprobar
        </button>
        <button
          type="button"
          disabled={isBusy()}
          onClick={() =>
            props.onDecision({
              id: props.holiday.id,
              workerName: workerName(),
              status: "rejected",
            })
          }
          class="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50"
        >
          Rechazar
        </button>
      </div>
    </div>
  );
}

function PendingHolidaysPanel(props: {
  pendingHolidays: AdminClosureItem[];
  busyHolidayId: string | null;
  onHolidayDecision: (request: HolidayDecisionRequest) => void;
}) {
  return (
    <Show when={props.pendingHolidays.length > 0}>
      <div
        role="status"
        aria-label="Solicitudes de vacaciones pendientes"
        class="rounded-2xl border border-amber-300 bg-amber-50/90 p-5 shadow-xs"
      >
        <div class="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div class="flex items-center gap-2.5">
            <span class="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-amber-500 px-2 text-xs font-bold text-white">
              {props.pendingHolidays.length}
            </span>
            <div>
              <h2 class="text-sm font-semibold text-amber-950">
                {props.pendingHolidays.length === 1
                  ? "1 solicitud de vacaciones pendiente de revisar"
                  : `${props.pendingHolidays.length} solicitudes de vacaciones pendientes de revisar`}
              </h2>
              <p class="text-xs text-amber-900/80">
                Puedes aprobar o rechazar directamente desde aquí.
              </p>
            </div>
          </div>

          <A
            href="/empleados?tab=vacaciones"
            class="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-amber-900 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-amber-950"
          >
            Gestionar en Empleados
            <span aria-hidden="true">→</span>
          </A>
        </div>

        <div class="mt-3.5 space-y-2">
          <For each={props.pendingHolidays.slice(0, 5)}>
            {(holiday) => (
              <PendingHolidayRow
                holiday={holiday}
                busyHolidayId={props.busyHolidayId}
                onDecision={props.onHolidayDecision}
              />
            )}
          </For>
          <Show when={props.pendingHolidays.length > 5}>
            <p class="text-xs font-medium text-amber-900">
              +{props.pendingHolidays.length - 5} solicitudes adicionales en Empleados.
            </p>
          </Show>
        </div>
      </div>
    </Show>
  );
}

export function ActionCenterSection(props: ActionCenterSectionProps) {
  return (
    <Show when={hasOperationalAlerts(props.alerts) || props.pendingHolidays.length > 0}>
      <div class="space-y-3" aria-label="Atención inmediata">
        <OperationalAlertBadges alerts={props.alerts} />
        <PendingHolidaysPanel
          pendingHolidays={props.pendingHolidays}
          busyHolidayId={props.busyHolidayId}
          onHolidayDecision={props.onHolidayDecision}
        />
      </div>
    </Show>
  );
}
