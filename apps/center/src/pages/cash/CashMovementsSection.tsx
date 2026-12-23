import type { DesktopCashEntry } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import { formatCurrencyEur, formatShortSpanishDate, getTodayMadridDateStr } from "../cashDateUtils";

export interface CashMovementsSectionProps {
  selectedDate: string;
  isSelectedToday: boolean;
  loading: boolean;
  error: string | null;
  entries: readonly DesktopCashEntry[];
  canCreateEntry: boolean;
  isMultipleCenter: boolean;
  centerColorMap: ReadonlyMap<string, string>;
  onRetry: () => void;
  onCreateEntry: () => void;
  onCreateDeposit: () => void;
  onSelectDate: (nextDate: string) => void;
  onOpenClient: (clientId: string) => void;
  onEditEntry: (entry: DesktopCashEntry) => void;
  onRequestDeleteEntry: (entry: DesktopCashEntry) => void;
}

interface CashMovementRowProps {
  entry: DesktopCashEntry;
  isMultipleCenter: boolean;
  centerColor: string | undefined;
  onOpenClient: (clientId: string) => void;
  onEdit: (entry: DesktopCashEntry) => void;
  onDelete: (entry: DesktopCashEntry) => void;
}

function getMovementRowClass(isMultipleCenter: boolean, amount: number): string {
  if (isMultipleCenter) return "border-stone-200/70";
  return amount >= 0 ? "border-stone-200/70 bg-stone-100" : "border-rose-200 bg-rose-50";
}

function getMovementRowStyle(
  isMultipleCenter: boolean,
  centerColor: string | undefined,
  user: string,
): Record<string, string> | undefined {
  if (!isMultipleCenter || !centerColor) return undefined;
  return {
    "background-color": user === "online" ? "#f5f5f4" : `${centerColor}48`,
  };
}

function CashMovementRow(props: CashMovementRowProps) {
  return (
    <div
      class={`flex items-center gap-2.5 rounded-lg border px-3 py-2 transition ${getMovementRowClass(props.isMultipleCenter, props.entry.amount)}`}
      style={getMovementRowStyle(props.isMultipleCenter, props.centerColor, props.entry.user)}
    >
      <div class="flex w-12 shrink-0 flex-col items-center justify-center gap-0.5">
        <Show when={props.entry.clientId}>
          <button
            type="button"
            aria-label={`Ver ficha de ${props.entry.clientName || "cliente"}`}
            onClick={() => props.onOpenClient(props.entry.clientId)}
            class="flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-stone-600 transition hover:bg-black/10 hover:text-stone-900"
          >
            <svg viewBox="0 0 24 24" class="h-4 w-4" fill="currentColor" aria-hidden="true">
              <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 3c1.66 0 3 1.34 3 3s-1.34 3-3 3-3-1.34-3-3 1.34-3 3-3zm0 14.2c-2.5 0-4.71-1.28-6-3.22.03-1.99 4-3.08 6-3.08 1.99 0 5.97 1.09 6 3.08-1.29 1.94-3.5 3.22-6 3.22z" />
            </svg>
          </button>
        </Show>
        <span class="text-xs font-medium text-stone-700 tabular-nums">{props.entry.timeLabel}</span>
      </div>

      <div class="min-w-0 flex-1">
        <div class="text-sm font-medium text-stone-900">{props.entry.description}</div>
        <Show when={props.entry.clientName || props.entry.billNumber}>
          <div class="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-stone-600">
            <Show when={props.entry.clientName}>
              <span class="capitalize">{props.entry.clientName.toLowerCase()}</span>
            </Show>
            <Show when={props.entry.billNumber}>
              <span class="rounded bg-stone-200/80 px-1.5 py-0.5 text-[10px] font-medium text-stone-700">
                Factura {props.entry.billNumber}
              </span>
            </Show>
          </div>
        </Show>
      </div>

      <div class="shrink-0 text-right">
        <div
          class={`text-sm font-semibold tabular-nums ${
            props.entry.amount < 0 ? "text-rose-700" : "text-stone-900"
          }`}
        >
          {formatCurrencyEur(props.entry.amount)}
        </div>
        <div class="text-[11px] font-medium tracking-wide text-stone-500 uppercase">
          {props.entry.type}
          <Show when={props.isMultipleCenter}> [{props.entry.user}]</Show>
        </div>
      </div>

      <div class="flex shrink-0 items-center gap-1">
        <button
          type="button"
          aria-label={`Editar movimiento ${props.entry.description}`}
          disabled={!props.entry.canModify}
          onClick={() => props.onEdit(props.entry)}
          class="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-stone-600 transition hover:bg-black/10 hover:text-stone-900 disabled:cursor-not-allowed disabled:opacity-30"
        >
          <svg viewBox="0 0 24 24" class="h-4 w-4" fill="currentColor" aria-hidden="true">
            <path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1.003 1.003 0 0 0 0-1.42l-2.34-2.34a1.003 1.003 0 0 0-1.42 0l-1.83 1.83 3.75 3.75 1.84-1.82z" />
          </svg>
        </button>

        <button
          type="button"
          aria-label={`Eliminar movimiento ${props.entry.description}`}
          disabled={!props.entry.canModify}
          onClick={() => props.onDelete(props.entry)}
          class="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-stone-600 transition hover:bg-rose-100 hover:text-rose-700 disabled:cursor-not-allowed disabled:opacity-30"
        >
          <svg viewBox="0 0 24 24" class="h-4 w-4" fill="currentColor" aria-hidden="true">
            <path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z" />
          </svg>
        </button>
      </div>
    </div>
  );
}

export function CashMovementsSection(props: CashMovementsSectionProps) {
  return (
    <section
      aria-label="Movimientos de caja"
      class="flex min-h-64 min-w-0 flex-1 flex-col gap-2.5 lg:min-h-0"
    >
      <Show when={props.error}>
        {(err) => (
          <div class="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
            <span>{err()}</span>
            <button
              type="button"
              onClick={() => props.onRetry()}
              class="shrink-0 cursor-pointer rounded bg-rose-900 px-2.5 py-1 font-medium text-white hover:bg-rose-800"
            >
              Reintentar
            </button>
          </div>
        )}
      </Show>

      <div class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200/80 bg-white px-3 py-2 shadow-xs">
        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!props.canCreateEntry}
            onClick={() => props.onCreateEntry()}
            class="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#56ab29] px-3 py-1.5 text-xs font-semibold tracking-wide text-white uppercase transition hover:bg-[#499322] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <span aria-hidden="true">+</span>
            <span>CAJA</span>
          </button>

          <button
            type="button"
            disabled={!props.canCreateEntry}
            onClick={() => props.onCreateDeposit()}
            class="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#56ab29] px-3 py-1.5 text-xs font-semibold tracking-wide text-white uppercase transition hover:bg-[#499322] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <span aria-hidden="true">+</span>
            <span>DEPOSITO</span>
          </button>
        </div>

        <div class="flex items-center gap-2">
          <Show when={!props.isSelectedToday}>
            <button
              type="button"
              onClick={() => props.onSelectDate(getTodayMadridDateStr())}
              class="cursor-pointer rounded-md border border-stone-200 bg-stone-50 px-2 py-0.5 text-[11px] font-medium text-stone-700 transition hover:bg-stone-100"
            >
              Ir a hoy
            </button>
          </Show>
          <span class="text-sm font-semibold text-stone-900">
            {props.isSelectedToday ? "Hoy" : formatShortSpanishDate(props.selectedDate)}
          </span>
        </div>
      </div>

      <div class="min-h-0 flex-1 overflow-y-auto rounded-xl border border-stone-200/80 bg-white p-2 shadow-xs">
        <Show
          when={!props.loading}
          fallback={
            <div class="flex h-full items-center justify-center text-sm text-stone-500">
              Cargando caja...
            </div>
          }
        >
          <Show
            when={props.entries.length > 0}
            fallback={
              <div class="flex h-full flex-col items-center justify-center gap-1 text-center text-stone-500">
                <p class="text-sm font-medium text-stone-600">
                  No hay movimientos de caja para {formatShortSpanishDate(props.selectedDate)}.
                </p>
              </div>
            }
          >
            <div class="space-y-1.5">
              <For each={props.entries}>
                {(entry) => (
                  <CashMovementRow
                    entry={entry}
                    isMultipleCenter={props.isMultipleCenter}
                    centerColor={props.centerColorMap.get(entry.user)}
                    onOpenClient={props.onOpenClient}
                    onEdit={props.onEditEntry}
                    onDelete={props.onRequestDeleteEntry}
                  />
                )}
              </For>
            </div>
          </Show>
        </Show>
      </div>
    </section>
  );
}
