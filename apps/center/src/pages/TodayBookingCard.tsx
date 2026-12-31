import { buildWhatsappSendUrl, type DesktopTodayBookingsResponse } from "@in-and-out/domain";
import { Show } from "solid-js";

export type TodayBookingItem = DesktopTodayBookingsResponse["bookings"][number];

function formatDurationLabel(startMs: number, endMs: number): string {
  const mins = Math.max(1, Math.round((endMs - startMs) / 60_000));
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `${h}h ${rem}m` : `${h}h`;
}

function formatRelativeTiming(
  booking: TodayBookingItem,
  nowMs: number,
): {
  kind: "recent" | "now" | "soon" | "later";
  label: string;
} {
  if (booking.end < nowMs) {
    const minsAgo = Math.max(1, Math.floor((nowMs - booking.end) / 60_000));
    return { kind: "recent", label: `Hace ${minsAgo} min` };
  }
  if (nowMs >= booking.start && nowMs <= booking.end) {
    const remainingMin = Math.max(1, Math.ceil((booking.end - nowMs) / 60_000));
    return { kind: "now", label: `Quedan ${remainingMin} min` };
  }
  const minsUntil = Math.ceil((booking.start - nowMs) / 60_000);
  if (minsUntil > 0 && minsUntil <= 60) {
    return { kind: "soon", label: `En ${minsUntil} min` };
  }
  return { kind: "later", label: formatDurationLabel(booking.start, booking.end) };
}

function BookingClientCell(props: {
  booking: TodayBookingItem;
  onOpenClient: (clientId: string) => void;
  onLinkClient?: (booking: TodayBookingItem) => void;
}) {
  const clientFullName = () => `${props.booking.clientName} ${props.booking.clientSurname}`.trim();
  const waHref = () =>
    props.booking.clientTel ? buildWhatsappSendUrl(props.booking.clientTel, "") : null;

  return (
    <div class="w-[152px] shrink-0 leading-tight xl:w-52">
      <Show
        when={props.booking.clientId}
        fallback={
          <button
            type="button"
            onClick={() => props.onLinkClient?.(props.booking)}
            title="Haz clic para vincular un cliente a esta cita"
            class="inline-flex max-w-full cursor-pointer items-center gap-1 rounded-md border border-dashed border-stone-300 bg-stone-50/80 px-1.5 py-0.5 text-left text-[11px] font-medium text-stone-500 transition hover:border-[#56ab29] hover:bg-[#f2f9ee] hover:text-[#36671b] xl:px-2 xl:text-xs"
          >
            <span class="truncate">{clientFullName() || "Sin ficha vinculada"}</span>
            <span aria-hidden="true" class="shrink-0 text-[11px] font-bold">
              +
            </span>
          </button>
        }
      >
        {(clientId) => (
          <a
            href={`/center/clientes/${encodeURIComponent(clientId())}`}
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
              e.preventDefault();
              props.onOpenClient(clientId());
            }}
            class="block max-w-full cursor-pointer truncate text-left text-[12.5px] font-semibold text-stone-900 transition hover:text-[#3d7c1c] hover:underline xl:text-[13px]"
          >
            {clientFullName() || "Ver ficha"}
          </a>
        )}
      </Show>
      <Show when={props.booking.clientTel}>
        <div class="mt-0.5 flex items-center gap-1.5 text-[11px] text-stone-500 tabular-nums">
          <span class="truncate">{props.booking.clientTel}</span>
          <Show when={waHref()}>
            {(href) => (
              <a
                href={href()}
                target="_blank"
                rel="noopener noreferrer"
                title={`Abrir WhatsApp con ${clientFullName() || props.booking.clientTel}`}
                class="shrink-0 rounded bg-emerald-50 px-1 py-0.5 text-[9.5px] font-semibold text-emerald-700 transition hover:bg-emerald-100"
              >
                WA ↗
              </a>
            )}
          </Show>
        </div>
      </Show>
    </div>
  );
}

function BookingPaymentAction(props: {
  booking: TodayBookingItem;
  payingBookingId?: string | null;
  onPayBooking?: (booking: TodayBookingItem) => void;
}) {
  const isClientCash = () => props.booking.isPaid && props.booking.paidVia === "clientCash";
  const isConfirmedPaid = () =>
    Boolean(props.booking.isPaid && props.booking.paidVia !== "clientCash");
  const clientCashTooltip = () =>
    props.booking.paidHint
      ? `Caja hoy: ${props.booking.paidHint} · Haz clic para registrar otro cobro`
      : "Movimiento en caja hoy · Haz clic para registrar otro cobro";

  return (
    <Show
      when={!isConfirmedPaid()}
      fallback={
        <button
          type="button"
          disabled
          title={props.booking.paidVia === "bonus" ? "Pagada con bono" : "Cita pagada"}
          aria-label={`${props.booking.paidVia === "bonus" ? "Pagada con bono" : "Cita pagada"} ${props.booking.clientName}`.trim()}
          class={`inline-flex cursor-default items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold whitespace-nowrap xl:px-2.5 ${
            props.booking.paidVia === "bonus"
              ? "border-amber-200 bg-amber-50 text-amber-800"
              : "border-emerald-200 bg-emerald-50 text-emerald-700"
          }`}
        >
          <span aria-hidden="true">✓</span>
          <span>{props.booking.paidVia === "bonus" ? "Bono" : "Pagada"}</span>
        </button>
      }
    >
      <Show
        when={isClientCash()}
        fallback={
          <button
            type="button"
            disabled={Boolean(props.payingBookingId)}
            aria-label={`Pagar cita ${props.booking.clientName}`.trim()}
            onClick={() => props.onPayBooking?.(props.booking)}
            class="cursor-pointer rounded-lg bg-[#56ab29] px-2 py-1 text-[11px] font-semibold whitespace-nowrap text-white transition hover:bg-[#499322] disabled:cursor-not-allowed disabled:opacity-50 xl:px-2.5"
          >
            {props.payingBookingId === props.booking.id ? "..." : "Pagar"}
          </button>
        }
      >
        <button
          type="button"
          disabled={Boolean(props.payingBookingId)}
          title={clientCashTooltip()}
          aria-label={`Caja hoy ${props.booking.clientName}`.trim()}
          onClick={() => props.onPayBooking?.(props.booking)}
          class="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2 py-1 text-[11px] font-semibold whitespace-nowrap text-sky-700 transition hover:border-sky-300 hover:bg-sky-100 disabled:cursor-not-allowed disabled:opacity-50 xl:px-2.5"
        >
          <span aria-hidden="true">✓</span>
          <span>{props.payingBookingId === props.booking.id ? "..." : "Caja"}</span>
        </button>
      </Show>
    </Show>
  );
}

export interface TodayBookingCardProps {
  booking: TodayBookingItem;
  showCenterTag: boolean;
  nowMs: number;
  isWorker?: boolean;
  payingBookingId?: string | null;
  onEditBooking: (workerId: string, bookingId: string) => void;
  onOpenClient: (clientId: string) => void;
  onLinkClient?: (booking: TodayBookingItem) => void;
  onPayBooking?: (booking: TodayBookingItem) => void;
}

export function TodayBookingCard(props: TodayBookingCardProps) {
  const timing = () => formatRelativeTiming(props.booking, props.nowMs);
  const isNow = () => timing().kind === "now";
  const isRecent = () => timing().kind === "recent";

  return (
    <div
      style={{ "border-left-color": props.booking.centerColor }}
      class={`group flex min-w-0 flex-wrap items-center gap-x-2 gap-y-2 rounded-xl border border-l-4 px-2.5 py-2.5 transition lg:flex-nowrap xl:gap-x-3 xl:px-3 ${
        isNow()
          ? "border-[#56ab29]/40 bg-[#f6fbf2] shadow-xs"
          : isRecent()
            ? "border-stone-200/80 bg-stone-50/90 opacity-90 hover:border-stone-300 hover:bg-white hover:opacity-100"
            : "border-stone-200/85 bg-white hover:border-stone-300 hover:shadow-xs"
      }`}
    >
      {/* Time & live timing */}
      <div class="w-[92px] shrink-0 xl:w-[104px]">
        <div class="text-[12px] leading-tight font-bold text-stone-900 tabular-nums xl:text-[13px]">
          {props.booking.timeLabel} – {props.booking.endTimeLabel}
        </div>
        <div class="mt-0.5 flex items-center gap-1">
          <Show when={isNow()}>
            <span class="relative flex h-1.5 w-1.5 shrink-0">
              <span class="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#56ab29] opacity-75" />
              <span class="relative inline-flex h-1.5 w-1.5 rounded-full bg-[#56ab29]" />
            </span>
          </Show>
          <span
            class={`text-[10.5px] leading-none font-medium tabular-nums ${
              isNow()
                ? "text-[#36671b]"
                : timing().kind === "soon"
                  ? "text-amber-700"
                  : "text-stone-400"
            }`}
          >
            {timing().label}
          </span>
        </div>
      </div>

      {/* Worker & Center */}
      <div class="w-[78px] shrink-0 xl:w-28">
        <div class="flex items-center gap-1.5">
          <span
            class={`h-2.5 w-2.5 shrink-0 rounded-sm ring-1 ring-black/10 process-color-${props.booking.processId}`}
            aria-hidden="true"
          />
          <span class="truncate text-xs font-semibold text-stone-800">
            {props.booking.workerLabel}
          </span>
        </div>
        <Show when={props.showCenterTag}>
          <div class="mt-0.5 flex items-center gap-1 text-[10.5px] text-stone-500">
            <span
              class="inline-block h-2 w-2 shrink-0 rounded-full border border-black/15"
              style={{ "background-color": props.booking.centerColor }}
            />
            <span class="truncate">{props.booking.centerLabel}</span>
          </div>
        </Show>
      </div>

      {/* Client & Phone */}
      <BookingClientCell
        booking={props.booking}
        onOpenClient={props.onOpenClient}
        onLinkClient={props.onLinkClient}
      />

      {/* Service / Treatment */}
      <div class="flex min-w-[140px] flex-1 items-center overflow-hidden lg:min-w-0">
        <span
          title={props.booking.description}
          class="truncate text-[12.5px] text-stone-700 xl:text-[13px]"
        >
          {props.booking.description}
        </span>
      </div>

      {/* Quick reception actions */}
      <div class="ml-auto flex shrink-0 items-center gap-1 xl:gap-1.5">
        <Show when={!props.isWorker && Boolean(props.onPayBooking)}>
          <BookingPaymentAction
            booking={props.booking}
            payingBookingId={props.payingBookingId}
            onPayBooking={props.onPayBooking}
          />
        </Show>
        <Show when={props.booking.clientId}>
          {(clientId) => (
            <button
              type="button"
              aria-label={`Ver ficha de ${props.booking.clientName}`.trim()}
              onClick={() => props.onOpenClient(clientId())}
              class="cursor-pointer rounded-lg border border-stone-200 bg-white px-2 py-1 text-[11px] font-semibold whitespace-nowrap text-stone-700 transition hover:border-stone-300 hover:bg-stone-50 hover:text-stone-950 xl:px-2.5"
            >
              Ficha
            </button>
          )}
        </Show>
        <button
          type="button"
          aria-label={`Editar cita ${props.booking.clientName}`.trim()}
          onClick={() => props.onEditBooking(props.booking.workerId, props.booking.id)}
          class="cursor-pointer rounded-lg border border-stone-200 bg-stone-50 px-2 py-1 text-[11px] font-semibold whitespace-nowrap text-stone-700 transition hover:border-[#56ab29]/50 hover:bg-[#f2f9ee] hover:text-[#36671b] xl:px-2.5"
        >
          Editar
        </button>
      </div>
    </div>
  );
}
