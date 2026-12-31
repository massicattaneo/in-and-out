import { BANK_DEPOSIT_DESCRIPTION, type DesktopCashEntry } from "@in-and-out/domain";
import { Show } from "solid-js";
import { formatCurrencyEur } from "../cashDateUtils";

export interface CashMovementRowProps {
  entry: DesktopCashEntry;
  isMultipleCenter: boolean;
  centerColor: string | undefined;
  onOpenClient: (clientId: string) => void;
  onOpenBooking: (workerId: string, bookingId: string) => void;
  onEdit: (entry: DesktopCashEntry) => void;
  onDelete: (entry: DesktopCashEntry) => void;
}

function resolvePaymentBadgeClass(type: DesktopCashEntry["type"]): string {
  if (type === "tarjeta") return "border-sky-200 bg-sky-50 text-sky-700";
  if (type === "sabadell" || type === "stripe") {
    return "border-violet-200 bg-violet-50 text-violet-700";
  }
  return "border-emerald-200 bg-emerald-50 text-emerald-700";
}

function resolveAccentBorderColor(
  entry: DesktopCashEntry,
  isMultipleCenter: boolean,
  centerColor: string | undefined,
): string {
  if (entry.amount < 0) return "#f43f5e";
  if (entry.user === "online") return "#38bdf8";
  if (isMultipleCenter && centerColor) return centerColor;
  return "#56ab29";
}

function resolveRowSurfaceClass(entry: DesktopCashEntry): string {
  if (entry.amount < 0) {
    return "border-rose-200/85 bg-rose-50/55 hover:border-rose-300";
  }
  if (entry.user === "online") {
    return "border-sky-200/75 bg-sky-50/25 hover:border-sky-300 hover:bg-white";
  }
  return "border-stone-200/85 bg-white hover:border-stone-300 hover:shadow-xs";
}

function formatBookingBadgeLabel(entry: DesktopCashEntry): string {
  const parts = [entry.bookingTimeLabel, entry.bookingWorkerLabel].filter(Boolean);
  return parts.length > 0 ? `Cita ${parts.join(" · ")}` : "Ver cita";
}

function MovementMetaRow(props: {
  entry: DesktopCashEntry;
  isMultipleCenter: boolean;
  centerColor: string | undefined;
  onOpenClient: (clientId: string) => void;
  onOpenBooking: (workerId: string, bookingId: string) => void;
}) {
  const isDeposit = () =>
    props.entry.amount < 0 && props.entry.description === BANK_DEPOSIT_DESCRIPTION;
  const hasMeta = () =>
    Boolean(
      props.entry.clientId ||
      props.entry.clientName ||
      props.entry.bookingId ||
      props.entry.billNumber ||
      props.isMultipleCenter ||
      isDeposit(),
    );

  return (
    <Show when={hasMeta()}>
      <div class="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-stone-500">
        <Show when={props.entry.clientId}>
          <button
            type="button"
            aria-label={`Ver ficha de ${props.entry.clientName || "cliente"}`}
            onClick={() => props.onOpenClient(props.entry.clientId)}
            class="inline-flex cursor-pointer items-center gap-1 font-medium text-stone-600 capitalize transition hover:text-[#3d7c1c] hover:underline"
          >
            <svg
              viewBox="0 0 24 24"
              class="h-3.5 w-3.5 shrink-0 text-stone-400"
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 3c1.66 0 3 1.34 3 3s-1.34 3-3 3-3-1.34-3-3 1.34-3 3-3zm0 14.2c-2.5 0-4.71-1.28-6-3.22.03-1.99 4-3.08 6-3.08 1.99 0 5.97 1.09 6 3.08-1.29 1.94-3.5 3.22-6 3.22z" />
            </svg>
            <span>{(props.entry.clientName || "Ver ficha").toLowerCase()}</span>
          </button>
        </Show>

        <Show when={!props.entry.clientId && props.entry.clientName}>
          <span class="capitalize">{props.entry.clientName.toLowerCase()}</span>
        </Show>

        <Show when={props.entry.bookingId && props.entry.bookingWorkerId}>
          <button
            type="button"
            title="Abrir cita vinculada"
            onClick={() =>
              props.onOpenBooking(props.entry.bookingWorkerId!, props.entry.bookingId!)
            }
            class="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[#56ab29]/30 bg-[#f2f9ee] px-1.5 py-0.5 text-[10.5px] font-semibold text-[#36671b] transition hover:border-[#56ab29] hover:bg-[#e5f4dc]"
          >
            <span>{formatBookingBadgeLabel(props.entry)}</span>
            <span aria-hidden="true">↗</span>
          </button>
        </Show>

        <Show when={props.isMultipleCenter}>
          <span class="inline-flex items-center gap-1 rounded-md border border-stone-200 bg-stone-50 px-1.5 py-0.5 text-[10px] font-semibold text-stone-600 capitalize">
            <Show when={props.centerColor}>
              <span
                class="h-1.5 w-1.5 rounded-full border border-black/15"
                style={{ "background-color": props.centerColor }}
              />
            </Show>
            <span>{props.entry.user}</span>
          </span>
        </Show>

        <Show when={props.entry.billNumber}>
          <span class="rounded-md border border-stone-200 bg-stone-100 px-1.5 py-0.5 text-[10px] font-semibold text-stone-700 tabular-nums">
            Factura {props.entry.billNumber}
          </span>
        </Show>

        <Show when={isDeposit()}>
          <span class="rounded-md border border-rose-200 bg-white/80 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700">
            Depósito bancario
          </span>
        </Show>
      </div>
    </Show>
  );
}

export function CashMovementRow(props: CashMovementRowProps) {
  return (
    <div
      style={{
        "border-left-color": resolveAccentBorderColor(
          props.entry,
          props.isMultipleCenter,
          props.centerColor,
        ),
      }}
      class={`group flex items-center gap-3 rounded-xl border border-l-4 px-3 py-2.5 transition ${resolveRowSurfaceClass(props.entry)}`}
    >
      <div class="w-11 shrink-0 text-center">
        <span class="inline-block rounded-md bg-stone-100 px-1.5 py-0.5 text-xs font-bold text-stone-700 tabular-nums">
          {props.entry.timeLabel}
        </span>
      </div>

      <div class="min-w-0 flex-1">
        <div class="truncate text-[13.5px] leading-snug font-semibold text-stone-900">
          {props.entry.description}
        </div>
        <MovementMetaRow
          entry={props.entry}
          isMultipleCenter={props.isMultipleCenter}
          centerColor={props.centerColor}
          onOpenClient={props.onOpenClient}
          onOpenBooking={props.onOpenBooking}
        />
      </div>

      <div class="shrink-0 text-right">
        <div
          class={`text-[14px] leading-tight font-bold tabular-nums ${
            props.entry.amount < 0 ? "text-rose-700" : "text-stone-900"
          }`}
        >
          {formatCurrencyEur(props.entry.amount)}
        </div>
        <span
          class={`mt-1 inline-block rounded-full border px-2 py-0.5 text-[9.5px] leading-none font-bold tracking-wider uppercase ${resolvePaymentBadgeClass(props.entry.type)}`}
        >
          {props.entry.type}
        </span>
      </div>

      <div class="flex shrink-0 items-center gap-1">
        <button
          type="button"
          aria-label={`Editar movimiento ${props.entry.description}`}
          title={props.entry.canModify ? "Editar movimiento" : "No editable (facturado u online)"}
          disabled={!props.entry.canModify}
          onClick={() => props.onEdit(props.entry)}
          class="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-transparent text-stone-500 transition hover:border-stone-200 hover:bg-stone-100 hover:text-stone-900 disabled:cursor-not-allowed disabled:opacity-25"
        >
          <svg viewBox="0 0 24 24" class="h-3.5 w-3.5" fill="currentColor" aria-hidden="true">
            <path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1.003 1.003 0 0 0 0-1.42l-2.34-2.34a1.003 1.003 0 0 0-1.42 0l-1.83 1.83 3.75 3.75 1.84-1.82z" />
          </svg>
        </button>

        <button
          type="button"
          aria-label={`Eliminar movimiento ${props.entry.description}`}
          title={
            props.entry.canModify ? "Eliminar movimiento" : "No eliminable (facturado u online)"
          }
          disabled={!props.entry.canModify}
          onClick={() => props.onDelete(props.entry)}
          class="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-transparent text-stone-500 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 disabled:cursor-not-allowed disabled:opacity-25"
        >
          <svg viewBox="0 0 24 24" class="h-3.5 w-3.5" fill="currentColor" aria-hidden="true">
            <path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z" />
          </svg>
        </button>
      </div>
    </div>
  );
}
