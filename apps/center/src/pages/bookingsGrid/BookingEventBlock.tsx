import {
  ADMIN_HOUR_TIME_SLOTS,
  ADMIN_STARTING_HOUR,
  adminRangesOverlap,
  adminUtcMsToMadridDecimalHour,
  type DesktopBookingEvent,
} from "@in-and-out/domain";
import { For, onCleanup, Show } from "solid-js";
import { formatClientPhone } from "../ClientSearchRail";
import {
  BREAK_TIME_PROCESS_ID,
  COLUMN_HEADER_TOTAL,
  createDeferredClickDispatcher,
  DAY_NOTE_PROCESS_ID,
  formatClientFullName,
  ONLINE_BOOKING_PROCESS_ID,
  resolveEventSurfaceClass,
} from "./bookingGridMetrics";

export interface BookingEventBlockProps {
  event: DesktopBookingEvent;
  workerLabel: string;
  workerBookings: readonly DesktopBookingEvent[];
  treatmentTitleById: Map<string, string>;
  slotHeight: number;
  isWorker: boolean;
  selectionEvent?: DesktopBookingEvent | null;
  onScheduleTooltip: (
    event: DesktopBookingEvent,
    workerLabel: string,
    anchorEl: HTMLElement,
  ) => void;
  onHideTooltip: () => void;
  onClearSelection: () => void;
  onDragEventStart?: (event: DesktopBookingEvent) => void;
  onDragEndAll?: () => void;
  onEventClick?: (event: DesktopBookingEvent, anchorEl: HTMLElement) => void;
  onEventDoubleClick?: (event: DesktopBookingEvent) => void;
}

function canShowCompactTooltip(params: {
  isSelectionPreview: boolean;
  isFaded: boolean;
  slotCount: number;
  event: DesktopBookingEvent;
}): boolean {
  if (params.isSelectionPreview || params.isFaded || params.slotCount > 2) return false;
  return (
    params.event.processId !== BREAK_TIME_PROCESS_ID &&
    params.event.resolvedProcessId !== BREAK_TIME_PROCESS_ID
  );
}

function EventBlockedBadge(props: { blocked: boolean }) {
  return (
    <Show when={props.blocked}>
      <span
        class="inline-flex shrink-0 items-center rounded bg-black/15 px-1 text-[9px] leading-tight font-bold tracking-tight"
        aria-label="Empleada fija"
      >
        **
      </span>
    </Show>
  );
}

function EventStatusIcons(props: { isOnline: boolean; showReminder: boolean }) {
  return (
    <Show when={props.isOnline || props.showReminder}>
      <span class="ml-auto flex shrink-0 items-center gap-0.5 opacity-90">
        <Show when={props.isOnline}>
          <svg viewBox="0 0 24 24" class="h-3 w-3" fill="currentColor" aria-label="Reserva online">
            <path d="M19.35 10.04A7.49 7.49 0 0 0 12 4C9.11 4 6.6 5.64 5.35 8.04A5.994 5.994 0 0 0 0 14c0 3.31 2.69 6 6 6h13c2.76 0 5-2.24 5-5 0-2.64-2.05-4.78-4.65-4.96z" />
          </svg>
        </Show>
        <Show when={props.showReminder}>
          <svg
            viewBox="0 0 24 24"
            class="h-3 w-3"
            fill="currentColor"
            aria-label="Recordatorio enviado"
          >
            <path d="M20 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4-8 5-8-5V6l8 5 8-5v2z" />
          </svg>
        </Show>
      </span>
    </Show>
  );
}

interface EventLayoutProps {
  event: DesktopBookingEvent;
  clientFullName: string;
  detailText: string;
  formattedPhone: string;
  treatmentTitles: readonly string[];
  hasSelectionEvent: boolean;
}

function SingleSlotEventLayout(props: EventLayoutProps) {
  return (
    <div class="flex h-full min-w-0 items-center gap-1">
      <EventBlockedBadge blocked={Boolean(props.event.blockedWith)} />
      <Show
        when={props.clientFullName}
        fallback={
          <span class="min-w-0 truncate text-[11px] font-medium">
            {props.detailText || props.formattedPhone}
          </span>
        }
      >
        <span class="truncate text-[11px] font-semibold">{props.clientFullName}</span>
        <Show when={props.detailText || props.formattedPhone}>
          <span class="min-w-0 truncate text-[10px] opacity-80">
            · {props.detailText || props.formattedPhone}
          </span>
        </Show>
      </Show>
      <EventStatusIcons
        isOnline={props.event.processId === ONLINE_BOOKING_PROCESS_ID}
        showReminder={props.event.reminderSent !== "none" && !props.hasSelectionEvent}
      />
    </div>
  );
}

function TwoSlotEventLayout(props: EventLayoutProps) {
  return (
    <div class="flex h-full flex-col justify-center gap-0.5 overflow-hidden">
      <div class="flex min-w-0 items-center gap-1">
        <EventBlockedBadge blocked={Boolean(props.event.blockedWith)} />
        <Show
          when={props.clientFullName}
          fallback={
            <span class="min-w-0 truncate text-[11px] font-semibold">
              {props.detailText || props.formattedPhone}
            </span>
          }
        >
          <span class="min-w-0 truncate text-[11.5px] font-semibold">{props.clientFullName}</span>
        </Show>
        <EventStatusIcons
          isOnline={props.event.processId === ONLINE_BOOKING_PROCESS_ID}
          showReminder={props.event.reminderSent !== "none" && !props.hasSelectionEvent}
        />
      </div>
      <Show when={props.clientFullName && (props.formattedPhone || props.detailText)}>
        <div class="truncate text-[10px] tabular-nums opacity-85">
          {[props.formattedPhone, props.detailText].filter(Boolean).join(" · ")}
        </div>
      </Show>
    </div>
  );
}

function MultiSlotEventLayout(props: EventLayoutProps) {
  return (
    <>
      <div class="flex min-w-0 items-center gap-1">
        <EventBlockedBadge blocked={Boolean(props.event.blockedWith)} />
        <Show
          when={props.clientFullName}
          fallback={
            <span class="min-w-0 truncate text-[11.5px] font-semibold">
              {props.detailText || props.formattedPhone}
            </span>
          }
        >
          <span class="min-w-0 truncate text-[11.5px] font-semibold">{props.clientFullName}</span>
        </Show>
        <EventStatusIcons
          isOnline={props.event.processId === ONLINE_BOOKING_PROCESS_ID}
          showReminder={props.event.reminderSent !== "none" && !props.hasSelectionEvent}
        />
      </div>

      <Show when={props.event.clientTel}>
        <div class="mt-0.5 truncate text-[10.5px] tabular-nums opacity-85">
          {props.formattedPhone}
        </div>
      </Show>

      <Show when={props.clientFullName || props.event.clientTel}>
        <Show
          when={props.event.summary && props.event.processId !== ONLINE_BOOKING_PROCESS_ID}
          fallback={
            <Show when={props.treatmentTitles.length > 0}>
              <div class="mt-0.5 space-y-0.5 text-[10.5px] leading-snug opacity-90">
                <For each={props.treatmentTitles}>
                  {(title) => <div class="truncate">• {title}</div>}
                </For>
              </div>
            </Show>
          }
        >
          <div class="mt-0.5 text-[10.5px] leading-snug break-words opacity-90">
            {props.event.summary}
          </div>
        </Show>
      </Show>
    </>
  );
}

export function BookingEventBlock(props: BookingEventBlockProps) {
  const startDec = () => adminUtcMsToMadridDecimalHour(props.event.start);
  const slotCount = () => Math.max(1, Math.round(props.event.duration / 0.25));
  const topPx = () =>
    COLUMN_HEADER_TOTAL +
    (startDec() - ADMIN_STARTING_HOUR) * ADMIN_HOUR_TIME_SLOTS * props.slotHeight +
    1;
  const heightPx = () =>
    Math.max(props.slotHeight - 2, (props.event.duration / 0.25) * props.slotHeight - 2);
  const isSelectionPreview = () =>
    Boolean(props.selectionEvent && props.event.id === props.selectionEvent.id);
  const isFaded = () => Boolean(props.selectionEvent && props.event.id !== props.selectionEvent.id);
  const hasPreviewOverlap = () => {
    const sel = props.selectionEvent;
    if (!sel || !isSelectionPreview()) return false;
    return props.workerBookings.some(
      (other) =>
        other.processId !== DAY_NOTE_PROCESS_ID &&
        adminRangesOverlap(sel.start, sel.end, other.start, other.end),
    );
  };
  const colorClass = () =>
    isFaded() ? "process-color-disabled" : `process-color-${props.event.resolvedProcessId}`;
  const clientFullName = () => formatClientFullName(props.event);
  const treatmentTitles = () =>
    props.event.treatments.map((tid) => props.treatmentTitleById.get(tid) ?? tid);
  const detailText = () =>
    props.event.summary && props.event.processId !== ONLINE_BOOKING_PROCESS_ID
      ? props.event.summary.trim()
      : treatmentTitles().join(", ");
  const formattedPhone = () =>
    props.event.clientTel ? formatClientPhone(props.event.clientTel) : "";
  const isInteractive = () => !props.isWorker && !props.selectionEvent;
  const clickDispatcher = createDeferredClickDispatcher(() => Boolean(props.onEventDoubleClick));
  onCleanup(() => clickDispatcher.cancel());

  const surfaceClass = () =>
    resolveEventSurfaceClass({
      isSelectionPreview: isSelectionPreview(),
      hasPreviewOverlap: hasPreviewOverlap(),
      isFaded: isFaded(),
      isWorker: props.isWorker,
    });

  return (
    <div
      role="button"
      tabIndex={isInteractive() ? 0 : -1}
      data-booking-id={props.event.id}
      data-occupied={isFaded() ? "true" : "false"}
      draggable={isInteractive()}
      onKeyDown={(e) => {
        if ((e.key !== "Enter" && e.key !== " ") || !isInteractive()) return;
        e.preventDefault();
        props.onHideTooltip();
        e.stopPropagation();
        props.onEventClick?.(props.event, e.currentTarget);
      }}
      onMouseEnter={(e) => {
        if (
          !canShowCompactTooltip({
            isSelectionPreview: isSelectionPreview(),
            isFaded: isFaded(),
            slotCount: slotCount(),
            event: props.event,
          })
        ) {
          return;
        }
        props.onScheduleTooltip(props.event, props.workerLabel, e.currentTarget);
      }}
      onMouseLeave={() => props.onHideTooltip()}
      onPointerDown={() => props.onHideTooltip()}
      onDragStart={(e) => {
        clickDispatcher.cancel();
        props.onHideTooltip();
        if (!isInteractive()) return e.preventDefault();
        e.dataTransfer?.setData("text/plain", props.event.id);
        props.onDragEventStart?.(props.event);
      }}
      onDragEnd={() => {
        props.onHideTooltip();
        props.onClearSelection();
        props.onDragEndAll?.();
      }}
      onClick={(e) => {
        props.onHideTooltip();
        if (!isInteractive()) return;
        e.stopPropagation();
        const anchorEl = e.currentTarget;
        const ev = props.event;
        const onClick = props.onEventClick;
        clickDispatcher.click(() => onClick?.(ev, anchorEl));
      }}
      onDblClick={(e) => {
        props.onHideTooltip();
        if (!isInteractive() || !props.onEventDoubleClick) return;
        e.stopPropagation();
        const ev = props.event;
        const onDblClick = props.onEventDoubleClick;
        clickDispatcher.doubleClick(() => onDblClick(ev));
      }}
      style={{
        top: `${topPx()}px`,
        height: `${heightPx()}px`,
        "z-index": isSelectionPreview() ? 90 : Math.max(10, Math.round(startDec() * 4)),
      }}
      class={`absolute right-[1.5px] left-[1.5px] overflow-hidden rounded-[5px] px-1.5 text-[11px] leading-tight transition-[filter,box-shadow] ${
        slotCount() === 1 ? "py-0" : "py-0.5"
      } ${colorClass()} ${surfaceClass()}`}
    >
      <Show when={slotCount() === 1}>
        <SingleSlotEventLayout
          event={props.event}
          clientFullName={clientFullName()}
          detailText={detailText()}
          formattedPhone={formattedPhone()}
          treatmentTitles={treatmentTitles()}
          hasSelectionEvent={Boolean(props.selectionEvent)}
        />
      </Show>

      <Show when={slotCount() === 2}>
        <TwoSlotEventLayout
          event={props.event}
          clientFullName={clientFullName()}
          detailText={detailText()}
          formattedPhone={formattedPhone()}
          treatmentTitles={treatmentTitles()}
          hasSelectionEvent={Boolean(props.selectionEvent)}
        />
      </Show>

      <Show when={slotCount() >= 3}>
        <MultiSlotEventLayout
          event={props.event}
          clientFullName={clientFullName()}
          detailText={detailText()}
          formattedPhone={formattedPhone()}
          treatmentTitles={treatmentTitles()}
          hasSelectionEvent={Boolean(props.selectionEvent)}
        />
      </Show>
    </div>
  );
}
