import {
  ADMIN_HOUR_TIME_SLOTS,
  ADMIN_STARTING_HOUR,
  ADMIN_TIME_SLOTS,
  adminRangesOverlap,
  adminUtcMsToMadridDecimalHour,
  computeAdminAvailableSlots,
  getAdminMadridParts,
  type DesktopBookingDayShift,
  type DesktopBookingEvent,
  type DesktopBookingProcess,
  type DesktopBookingsDayResponse,
  type DesktopBookingWorker,
} from "@in-and-out/domain";
import {
  batch,
  createEffect,
  createMemo,
  createSignal,
  For,
  onCleanup,
  onMount,
  Show,
} from "solid-js";
import { formatClientPhone } from "./ClientSearchRail";
import { getTodayMadridDateStr } from "./cashDateUtils";
import { CLOSURE_TYPE_LABELS, normalizeSlotRange, WORKING_HOUR_SLOTS } from "./appointmentUtils";

const NOTE_HEIGHT = 22;
const WORKER_HEADER_HEIGHT = 28;
const COLUMN_HEADER_TOTAL = NOTE_HEIGHT + WORKER_HEADER_HEIGHT;
const TOOLTIP_DELAY_MS = 280;
const TOOLTIP_WIDTH = 272;
const BREAK_TIME_PROCESS_ID = 102;

interface HoverTooltipState {
  event: DesktopBookingEvent;
  workerLabel: string;
  rect: { top: number; left: number; right: number; bottom: number };
}

function formatTimeFromDecimalHour(dec: number): string {
  const totalMinutes = Math.round(dec * 60);
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function formatDurationLabel(durationHours: number): string {
  const mins = Math.round(durationHours * 60);
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

export interface BookingsGridProps {
  dayData: DesktopBookingsDayResponse;
  workers: readonly DesktopBookingWorker[];
  dateStr: string;
  isWorker: boolean;
  nowMs: number;
  selectionEvent?: DesktopBookingEvent | null;
  dragProcess?: DesktopBookingProcess | null;
  draggingEvent?: DesktopBookingEvent | null;
  onDragEventStart?: (event: DesktopBookingEvent) => void;
  onDragEndAll?: () => void;
  onSelectRange: (workerId: string, startHour: number, endHour: number) => void;
  onDropProcess?: (
    worker: DesktopBookingWorker,
    decimalHour: number,
    proc: DesktopBookingProcess,
  ) => void;
  onDropEvent?: (
    targetWorker: DesktopBookingWorker,
    decimalHour: number,
    event: DesktopBookingEvent,
  ) => void;
  onEventClick?: (event: DesktopBookingEvent, anchorEl: HTMLElement) => void;
  onNoteClick?: (worker: DesktopBookingWorker, existingNote: DesktopBookingEvent | null) => void;
  onExceptionClick?: (
    worker: DesktopBookingWorker,
    shift: DesktopBookingDayShift | undefined,
  ) => void;
}

export function BookingsGrid(props: BookingsGridProps) {
  let containerRef: HTMLDivElement | undefined;
  const [slotHeight, setSlotHeight] = createSignal(16);

  const [isPointerSelecting, setIsPointerSelecting] = createSignal(false);
  const [selWorkerId, setSelWorkerId] = createSignal<string | null>(null);
  const [selStartHour, setSelStartHour] = createSignal<number | null>(null);
  const [selEndHour, setSelEndHour] = createSignal<number | null>(null);
  const [hoverHour, setHoverHour] = createSignal<number | null>(null);
  const [tooltip, setTooltip] = createSignal<HoverTooltipState | null>(null);
  let tooltipTimer: ReturnType<typeof setTimeout> | undefined;

  const hideTooltip = () => {
    if (tooltipTimer !== undefined) {
      clearTimeout(tooltipTimer);
      tooltipTimer = undefined;
    }
    setTooltip(null);
  };

  const scheduleTooltip = (ev: DesktopBookingEvent, workerLabel: string, anchorEl: HTMLElement) => {
    if (props.draggingEvent || props.dragProcess || isPointerSelecting() || props.selectionEvent) {
      hideTooltip();
      return;
    }
    if (tooltipTimer !== undefined) clearTimeout(tooltipTimer);
    tooltipTimer = setTimeout(() => {
      tooltipTimer = undefined;
      if (
        props.draggingEvent ||
        props.dragProcess ||
        isPointerSelecting() ||
        props.selectionEvent
      ) {
        return;
      }
      const rect = anchorEl.getBoundingClientRect();
      setTooltip({
        event: ev,
        workerLabel,
        rect: { top: rect.top, left: rect.left, right: rect.right, bottom: rect.bottom },
      });
    }, TOOLTIP_DELAY_MS);
  };

  const clearSelection = () => {
    batch(() => {
      setSelWorkerId(null);
      setSelStartHour(null);
      setSelEndHour(null);
    });
  };

  createEffect(() => {
    if (props.draggingEvent || props.dragProcess || isPointerSelecting() || props.selectionEvent) {
      hideTooltip();
    }
  });

  createEffect(() => {
    if (!props.dragProcess && !props.draggingEvent && !isPointerSelecting()) {
      clearSelection();
    }
  });

  onCleanup(() => {
    if (tooltipTimer !== undefined) clearTimeout(tooltipTimer);
  });

  const tooltipPosition = createMemo(() => {
    const state = tooltip();
    if (!state) return null;
    const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
    const vh = typeof window !== "undefined" ? window.innerHeight : 800;
    const gap = 8;
    const fitsRight = state.rect.right + gap + TOOLTIP_WIDTH <= vw - 8;
    const left = fitsRight
      ? state.rect.right + gap
      : Math.max(8, state.rect.left - gap - TOOLTIP_WIDTH);
    const estimatedHeight = 200;
    const top = Math.max(8, Math.min(state.rect.top, vh - estimatedHeight - 8));
    return { left, top };
  });

  onMount(() => {
    const updateHeight = () => {
      if (!containerRef) return;
      const available = containerRef.clientHeight - COLUMN_HEADER_TOTAL - 6;
      if (available > 100) {
        setSlotHeight(Math.max(14, Math.floor((available / ADMIN_TIME_SLOTS) * 10) / 10));
      }
    };
    updateHeight();
    if (typeof ResizeObserver !== "undefined" && containerRef) {
      const observer = new ResizeObserver(updateHeight);
      observer.observe(containerRef);
      onCleanup(() => observer.disconnect());
    }
  });

  const centerByIndex = createMemo(() => {
    const map = new Map<number, DesktopBookingsDayResponse["centers"][number]>();
    for (const c of props.dayData.centers) map.set(c.index, c);
    return map;
  });

  const treatmentTitleById = createMemo(() => {
    const map = new Map<string, string>();
    for (const t of props.dayData.treatments) map.set(t.id, t.title);
    return map;
  });

  const availableSlotKeys = createMemo(() => {
    const proc = props.dragProcess;
    if (!proc || proc.duration <= 0) return new Set<string>();
    const slots = computeAdminAvailableSlots({
      dateStr: props.dateStr,
      durationHours: proc.duration,
      treatmentIds: proc.treatments,
      centers: props.dayData.centers,
      workers: props.dayData.workers,
      dayShifts: props.dayData.dayShifts,
      bookings: props.dayData.bookings,
      treatments: props.dayData.treatments,
      equipments: props.dayData.equipments,
      processes: props.dayData.processes,
      useWorkerTreatmentDuration: false,
    });
    const set = new Set<string>();
    for (const slot of slots) {
      const startH = adminUtcMsToMadridDecimalHour(slot.startMs);
      for (let h = startH; h < startH + slot.durationHours - 1e-6; h += 0.25) {
        const rounded = Math.round(h * 4) / 4;
        set.add(`${slot.workerIndex}:${rounded}`);
      }
    }
    return set;
  });

  const currentSelectionRange = createMemo(() => normalizeSlotRange(selStartHour(), selEndHour()));

  const hoverRange = createMemo(() => normalizeSlotRange(hoverHour(), hoverHour()));

  const nowDecimalHour = createMemo(() => {
    if (props.dateStr !== getTodayMadridDateStr(props.nowMs)) return null;
    const parts = getAdminMadridParts(props.nowMs);
    return parts.hours + parts.minutes / 60;
  });

  const redLineTopPx = createMemo(() => {
    const dec = nowDecimalHour();
    if (dec === null) return null;
    if (dec < ADMIN_STARTING_HOUR || dec > 20.25) return null;
    return COLUMN_HEADER_TOTAL + (dec - ADMIN_STARTING_HOUR) * ADMIN_HOUR_TIME_SLOTS * slotHeight();
  });

  const finishPointerSelection = (fallbackWorkerId?: string) => {
    if (!isPointerSelecting()) return;
    const range = currentSelectionRange();
    const workerId = selWorkerId() ?? fallbackWorkerId ?? null;
    batch(() => {
      setIsPointerSelecting(false);
      clearSelection();
    });
    if (range && workerId) {
      props.onSelectRange(workerId, range.start, range.end);
    }
  };

  const cancelPointerSelection = () => {
    if (!isPointerSelecting()) return;
    batch(() => {
      setIsPointerSelecting(false);
      clearSelection();
    });
  };

  onMount(() => {
    const handleWindowPointerUp = () => {
      if (!props.isWorker && isPointerSelecting()) {
        finishPointerSelection();
      }
    };
    const handleWindowPointerCancel = () => {
      cancelPointerSelection();
    };
    window.addEventListener("pointerup", handleWindowPointerUp);
    window.addEventListener("pointercancel", handleWindowPointerCancel);
    onCleanup(() => {
      window.removeEventListener("pointerup", handleWindowPointerUp);
      window.removeEventListener("pointercancel", handleWindowPointerCancel);
    });
  });

  return (
    <div
      ref={containerRef}
      onScroll={hideTooltip}
      onDragLeave={(e) => {
        if (!isPointerSelecting() && !e.currentTarget.contains(e.relatedTarget as Node | null)) {
          clearSelection();
        }
      }}
      class="isolate flex h-full min-h-0 w-full flex-1 overflow-auto rounded-xl border border-stone-200/80 bg-white shadow-xs select-none"
    >
      <div class="relative flex min-w-full text-xs">
        {/* Left Time Axis */}
        <div class="sticky left-0 z-[92] w-[52px] shrink-0 border-r border-stone-200 bg-white">
          <div style={{ height: `${COLUMN_HEADER_TOTAL}px` }} class="border-b border-stone-200" />
          <For each={WORKING_HOUR_SLOTS}>
            {(slot) => {
              const isHourMark = Math.round(slot.decimalHour) === slot.decimalHour;
              const isSelectedRow = () => {
                const sel = currentSelectionRange();
                if (sel && slot.decimalHour >= sel.start && slot.decimalHour < sel.end) return true;
                const hov = hoverRange();
                return Boolean(hov && slot.decimalHour >= hov.start && slot.decimalHour < hov.end);
              };
              return (
                <div
                  style={{
                    height: `${slotHeight()}px`,
                    "background-color": isSelectedRow() ? "#d6d3d1" : undefined,
                  }}
                  class={`relative flex items-center justify-end pr-1.5 text-[11px] text-stone-600 tabular-nums ${
                    isHourMark ? "border-t border-stone-400" : "border-t border-stone-200"
                  }`}
                >
                  {slot.label}
                </div>
              );
            }}
          </For>
        </div>

        {/* Red Current Time Line */}
        <Show when={redLineTopPx() !== null}>
          <div
            aria-hidden="true"
            class="pointer-events-none absolute right-0 left-[52px] z-[91] border-t-2 border-rose-500/90"
            style={{ top: `${redLineTopPx()}px` }}
          >
            <span class="absolute -top-[5px] -left-1 h-2 w-2 rounded-full bg-rose-500" />
          </div>
        </Show>

        {/* Worker Columns */}
        <Show
          when={props.workers.length > 0}
          fallback={
            <div class="flex flex-1 items-center justify-center p-8 text-sm text-stone-500">
              No hay columnas visibles para los centros seleccionados.
            </div>
          }
        >
          <div class="flex min-w-0 flex-1">
            <For each={props.workers}>
              {(worker) => {
                const shift = createMemo(() =>
                  props.dayData.dayShifts.find((s) => s.workerIndex === worker.index),
                );
                const center = createMemo(() => {
                  const idx = shift()?.centerIndex;
                  return idx !== undefined ? centerByIndex().get(idx) : undefined;
                });
                const isWorking = createMemo(() => {
                  const s = shift();
                  return Boolean(s && s.to > s.from);
                });

                const workerBookings = createMemo(() =>
                  props.dayData.bookings.filter(
                    (b) => b.workerId === worker.id && b.id !== props.selectionEvent?.id,
                  ),
                );
                const noteEvent = createMemo(
                  () => workerBookings().find((b) => b.processId === 96) ?? null,
                );
                const events = createMemo(() => {
                  const base = workerBookings().filter((b) => b.processId !== 96);
                  if (props.selectionEvent && props.selectionEvent.workerId === worker.id) {
                    return [...base, props.selectionEvent];
                  }
                  return base;
                });

                return (
                  <div
                    data-worker-column={worker.id}
                    class="relative min-w-[118px] flex-1 border-r border-stone-300 last:border-r-0"
                  >
                    {/* Day notes top cell */}
                    <button
                      type="button"
                      disabled={props.isWorker}
                      title={noteEvent()?.summary || "No hay notas"}
                      onClick={() => props.onNoteClick?.(worker, noteEvent())}
                      style={{ height: `${NOTE_HEIGHT}px` }}
                      class={`block w-full truncate px-1.5 text-left text-[11px] font-medium transition ${
                        props.isWorker ? "cursor-default" : "cursor-pointer hover:bg-stone-100"
                      } ${noteEvent() ? "text-rose-600" : "text-stone-400"}`}
                    >
                      {noteEvent() ? noteEvent()!.summary : "NOTAS"}
                    </button>

                    {/* Worker Header */}
                    <button
                      type="button"
                      disabled={props.isWorker}
                      title={props.isWorker ? "" : "Haz clic para modificar el horario"}
                      onClick={() => props.onExceptionClick?.(worker, shift())}
                      style={{ height: `${WORKER_HEADER_HEIGHT}px` }}
                      class={`flex w-full items-center justify-between gap-1 bg-[#56ab29] px-1.5 text-left text-xs font-semibold text-white ${
                        props.isWorker ? "cursor-default" : "cursor-pointer hover:bg-[#4b9823]"
                      }`}
                    >
                      <span class="truncate">{worker.label}</span>
                      <Show when={shift()?.hasException}>
                        <svg
                          viewBox="0 0 24 24"
                          class="h-3.5 w-3.5 shrink-0"
                          fill="currentColor"
                          aria-label="Horario modificado"
                        >
                          <path d="M19 3h-1V1h-2v2H8V1H6v2H5c-1.1 0-2 .9-2 2v14a2 2 0 0 0 2 2h7v-2H5V8h14v4h2V5c0-1.1-.9-2-2-2zm-2.3 11.35 1-1a.996.996 0 0 1 1.41 0l1.54 1.54c.39.39.39 1.02 0 1.41l-1 1-2.95-2.95zm-1.06 1.06-4.64 4.64V23h2.95l4.64-4.64-2.95-2.95z" />
                        </svg>
                      </Show>
                    </button>

                    {/* Closure vertical label when not working */}
                    <Show when={!isWorking() && shift()?.closureType}>
                      {(closureType) => (
                        <div class="pointer-events-none relative w-full">
                          <div
                            class="absolute top-2 left-1.5 z-10 text-xs font-semibold tracking-widest text-stone-700"
                            style={{
                              "writing-mode": "vertical-lr",
                              "text-orientation": "upright",
                            }}
                          >
                            {CLOSURE_TYPE_LABELS[closureType()]}
                          </div>
                        </div>
                      )}
                    </Show>

                    {/* 15-min Slots */}
                    <div
                      onPointerLeave={() => {
                        if (!props.isWorker) setHoverHour(null);
                      }}
                      onPointerUp={() => {
                        if (!props.isWorker) finishPointerSelection(worker.id);
                      }}
                      onDragLeave={(e) => {
                        if (
                          !isPointerSelecting() &&
                          !e.currentTarget.contains(e.relatedTarget as Node | null)
                        ) {
                          clearSelection();
                        }
                      }}
                    >
                      <For each={WORKING_HOUR_SLOTS}>
                        {(slot) => {
                          const slotDisabled = () => {
                            const s = shift();
                            if (!s) return true;
                            return slot.decimalHour < s.from || slot.decimalHour >= s.to;
                          };

                          const bgColor = () => {
                            if (slotDisabled()) return "#ffffff";
                            const sel = currentSelectionRange();
                            if (
                              sel &&
                              selWorkerId() === worker.id &&
                              slot.decimalHour >= sel.start &&
                              slot.decimalHour < sel.end
                            ) {
                              return "#aaaaaa";
                            }
                            if (
                              props.dragProcess &&
                              availableSlotKeys().has(`${worker.index}:${slot.decimalHour}`)
                            ) {
                              return "#fef08a";
                            }
                            const c = center();
                            return c ? `${c.color}88` : "#f5f5f4";
                          };

                          const isHourMark = Math.round(slot.decimalHour) === slot.decimalHour;

                          return (
                            <div
                              data-hour={slot.decimalHour}
                              data-worker-id={worker.id}
                              data-disabled={slotDisabled() ? "true" : "false"}
                              style={{
                                height: `${slotHeight()}px`,
                                "background-color": bgColor(),
                              }}
                              class={`${
                                slotDisabled()
                                  ? "pointer-events-none border-t border-white"
                                  : isHourMark
                                    ? "border-t border-stone-300/95"
                                    : "border-t border-stone-200/70"
                              }`}
                              onPointerDown={(e) => {
                                if (props.isWorker || slotDisabled() || e.button !== 0) return;
                                batch(() => {
                                  setIsPointerSelecting(true);
                                  setSelWorkerId(worker.id);
                                  setSelStartHour(slot.decimalHour);
                                  setSelEndHour(slot.decimalHour);
                                });
                              }}
                              onPointerMove={() => {
                                if (props.isWorker || slotDisabled()) return;
                                setHoverHour(slot.decimalHour);
                                if (isPointerSelecting() && selWorkerId() === worker.id) {
                                  setSelEndHour(slot.decimalHour);
                                }
                              }}
                              onDragOver={(e) => {
                                if (props.isWorker || slotDisabled()) return;
                                e.preventDefault();
                                const activeDuration =
                                  props.dragProcess?.duration ??
                                  props.draggingEvent?.duration ??
                                  0.25;
                                const isFullDayProc =
                                  props.dragProcess &&
                                  props.dragProcess.processId > 97 &&
                                  props.dragProcess.processId < 103;
                                setSelWorkerId(worker.id);
                                setSelStartHour(slot.decimalHour);
                                setSelEndHour(
                                  isFullDayProc
                                    ? slot.decimalHour
                                    : slot.decimalHour + Math.max(0.25, activeDuration) - 0.25,
                                );
                              }}
                              onDrop={(e) => {
                                if (props.isWorker || slotDisabled()) return;
                                e.preventDefault();
                                const proc = props.dragProcess;
                                const dragEv = props.draggingEvent;
                                setSelWorkerId(null);
                                setSelStartHour(null);
                                setSelEndHour(null);
                                if (proc) {
                                  props.onDropProcess?.(worker, slot.decimalHour, proc);
                                } else if (dragEv) {
                                  props.onDropEvent?.(worker, slot.decimalHour, dragEv);
                                }
                                props.onDragEndAll?.();
                              }}
                            />
                          );
                        }}
                      </For>
                    </div>

                    {/* Event Blocks */}
                    <For each={events()}>
                      {(ev) => {
                        const startDec = () => adminUtcMsToMadridDecimalHour(ev.start);
                        const slotCount = () => Math.max(1, Math.round(ev.duration / 0.25));
                        const topPx = () =>
                          COLUMN_HEADER_TOTAL +
                          (startDec() - ADMIN_STARTING_HOUR) *
                            ADMIN_HOUR_TIME_SLOTS *
                            slotHeight() +
                          1;
                        const heightPx = () =>
                          Math.max(slotHeight() - 2, (ev.duration / 0.25) * slotHeight() - 2);
                        const isSelectionPreview = () =>
                          Boolean(props.selectionEvent && ev.id === props.selectionEvent.id);
                        const isFaded = () =>
                          Boolean(props.selectionEvent && ev.id !== props.selectionEvent.id);
                        const hasPreviewOverlap = () => {
                          const sel = props.selectionEvent;
                          if (!sel || !isSelectionPreview()) return false;
                          return workerBookings().some(
                            (other) =>
                              other.processId !== 96 &&
                              adminRangesOverlap(sel.start, sel.end, other.start, other.end),
                          );
                        };
                        const colorClass = () =>
                          isFaded()
                            ? "process-color-disabled"
                            : `process-color-${ev.resolvedProcessId}`;
                        const clientFullName = () =>
                          [ev.clientName, ev.clientSurname].filter(Boolean).join(" ").trim();
                        const treatmentTitles = () =>
                          ev.treatments.map((tid) => treatmentTitleById().get(tid) ?? tid);
                        const detailText = () => {
                          if (ev.summary && ev.processId !== 97) return ev.summary.trim();
                          return treatmentTitles().join(", ");
                        };
                        const formattedPhone = () =>
                          ev.clientTel ? formatClientPhone(ev.clientTel) : "";

                        const renderStatusIcons = () => (
                          <Show
                            when={
                              ev.processId === 97 ||
                              (ev.reminderSent !== "none" && !props.selectionEvent)
                            }
                          >
                            <span class="ml-auto flex shrink-0 items-center gap-0.5 opacity-90">
                              <Show when={ev.processId === 97}>
                                <svg
                                  viewBox="0 0 24 24"
                                  class="h-3 w-3"
                                  fill="currentColor"
                                  aria-label="Reserva online"
                                >
                                  <path d="M19.35 10.04A7.49 7.49 0 0 0 12 4C9.11 4 6.6 5.64 5.35 8.04A5.994 5.994 0 0 0 0 14c0 3.31 2.69 6 6 6h13c2.76 0 5-2.24 5-5 0-2.64-2.05-4.78-4.65-4.96z" />
                                </svg>
                              </Show>
                              <Show when={ev.reminderSent !== "none" && !props.selectionEvent}>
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

                        const renderBlockedBadge = () => (
                          <Show when={ev.blockedWith}>
                            <span
                              class="inline-flex shrink-0 items-center rounded bg-black/15 px-1 text-[9px] leading-tight font-bold tracking-tight"
                              aria-label="Empleada fija"
                            >
                              **
                            </span>
                          </Show>
                        );

                        return (
                          <div
                            role="button"
                            tabIndex={props.isWorker || props.selectionEvent ? -1 : 0}
                            data-booking-id={ev.id}
                            data-occupied={isFaded() ? "true" : "false"}
                            draggable={!props.isWorker && !props.selectionEvent}
                            onKeyDown={(e) => {
                              if (e.key !== "Enter" && e.key !== " ") return;
                              if (props.isWorker || props.selectionEvent) return;
                              e.preventDefault();
                              hideTooltip();
                              e.stopPropagation();
                              props.onEventClick?.(ev, e.currentTarget);
                            }}
                            onMouseEnter={(e) => {
                              if (
                                isSelectionPreview() ||
                                isFaded() ||
                                slotCount() > 2 ||
                                ev.processId === BREAK_TIME_PROCESS_ID ||
                                ev.resolvedProcessId === BREAK_TIME_PROCESS_ID
                              ) {
                                return;
                              }
                              scheduleTooltip(ev, worker.label, e.currentTarget);
                            }}
                            onMouseLeave={hideTooltip}
                            onPointerDown={hideTooltip}
                            onDragStart={(e) => {
                              hideTooltip();
                              if (props.isWorker || props.selectionEvent) {
                                e.preventDefault();
                                return;
                              }
                              e.dataTransfer?.setData("text/plain", ev.id);
                              props.onDragEventStart?.(ev);
                            }}
                            onDragEnd={() => {
                              hideTooltip();
                              setSelWorkerId(null);
                              setSelStartHour(null);
                              setSelEndHour(null);
                              props.onDragEndAll?.();
                            }}
                            onClick={(e) => {
                              hideTooltip();
                              if (props.isWorker || props.selectionEvent) return;
                              e.stopPropagation();
                              props.onEventClick?.(ev, e.currentTarget);
                            }}
                            style={{
                              top: `${topPx()}px`,
                              height: `${heightPx()}px`,
                              "z-index": isSelectionPreview()
                                ? 90
                                : Math.max(10, Math.round(startDec() * 4)),
                            }}
                            class={`absolute right-[1.5px] left-[1.5px] overflow-hidden rounded-[5px] px-1.5 text-[11px] leading-tight transition-[filter,box-shadow] ${
                              slotCount() === 1 ? "py-0" : "py-0.5"
                            } ${colorClass()} ${
                              isSelectionPreview()
                                ? `pointer-events-none shadow-md ring-2 ${
                                    hasPreviewOverlap() ? "ring-rose-600" : "ring-stone-900"
                                  }`
                                : isFaded()
                                  ? "cursor-not-allowed ring-1 ring-stone-400/80"
                                  : props.isWorker
                                    ? "cursor-default shadow-[0_1px_2px_rgba(0,0,0,0.08)] ring-1 ring-black/10"
                                    : "cursor-pointer shadow-[0_1px_2px_rgba(0,0,0,0.08)] ring-1 ring-black/10 hover:shadow-sm hover:brightness-[0.96]"
                            }`}
                          >
                            {/* 1-slot (15 min): single-line compact layout */}
                            <Show when={slotCount() === 1}>
                              <div class="flex h-full min-w-0 items-center gap-1">
                                {renderBlockedBadge()}
                                <Show
                                  when={clientFullName()}
                                  fallback={
                                    <span class="min-w-0 truncate text-[11px] font-medium">
                                      {detailText() || formattedPhone()}
                                    </span>
                                  }
                                >
                                  <span class="truncate text-[11px] font-semibold">
                                    {clientFullName()}
                                  </span>
                                  <Show when={detailText() || formattedPhone()}>
                                    <span class="min-w-0 truncate text-[10px] opacity-80">
                                      · {detailText() || formattedPhone()}
                                    </span>
                                  </Show>
                                </Show>
                                {renderStatusIcons()}
                              </div>
                            </Show>

                            {/* 2-slot (30 min): clean 2-line layout */}
                            <Show when={slotCount() === 2}>
                              <div class="flex h-full flex-col justify-center gap-0.5 overflow-hidden">
                                <div class="flex min-w-0 items-center gap-1">
                                  {renderBlockedBadge()}
                                  <Show
                                    when={clientFullName()}
                                    fallback={
                                      <span class="min-w-0 truncate text-[11px] font-semibold">
                                        {detailText() || formattedPhone()}
                                      </span>
                                    }
                                  >
                                    <span class="min-w-0 truncate text-[11.5px] font-semibold">
                                      {clientFullName()}
                                    </span>
                                  </Show>
                                  {renderStatusIcons()}
                                </div>
                                <Show when={clientFullName() && (formattedPhone() || detailText())}>
                                  <div class="truncate text-[10px] tabular-nums opacity-85">
                                    {[formattedPhone(), detailText()].filter(Boolean).join(" · ")}
                                  </div>
                                </Show>
                              </div>
                            </Show>

                            {/* 3+ slots (45 min+): full multi-line layout */}
                            <Show when={slotCount() >= 3}>
                              <div class="flex min-w-0 items-center gap-1">
                                {renderBlockedBadge()}
                                <Show
                                  when={clientFullName()}
                                  fallback={
                                    <span class="min-w-0 truncate text-[11.5px] font-semibold">
                                      {detailText() || formattedPhone()}
                                    </span>
                                  }
                                >
                                  <span class="min-w-0 truncate text-[11.5px] font-semibold">
                                    {clientFullName()}
                                  </span>
                                </Show>
                                {renderStatusIcons()}
                              </div>

                              <Show when={ev.clientTel}>
                                <div class="mt-0.5 truncate text-[10.5px] tabular-nums opacity-85">
                                  {formattedPhone()}
                                </div>
                              </Show>

                              <Show when={clientFullName() || ev.clientTel}>
                                <Show
                                  when={ev.summary && ev.processId !== 97}
                                  fallback={
                                    <Show when={treatmentTitles().length > 0}>
                                      <div class="mt-0.5 space-y-0.5 text-[10.5px] leading-snug opacity-90">
                                        <For each={treatmentTitles()}>
                                          {(title) => <div class="truncate">• {title}</div>}
                                        </For>
                                      </div>
                                    </Show>
                                  }
                                >
                                  <div class="mt-0.5 text-[10.5px] leading-snug break-words opacity-90">
                                    {ev.summary}
                                  </div>
                                </Show>
                              </Show>
                            </Show>
                          </div>
                        );
                      }}
                    </For>
                  </div>
                );
              }}
            </For>
          </div>
        </Show>
      </div>

      {/* Drag-safe Hover Tooltip */}
      <Show when={tooltipPosition()}>
        {(pos) => {
          const state = () => tooltip()!;
          const ev = () => state().event;
          const startDec = () => adminUtcMsToMadridDecimalHour(ev().start);
          const endDec = () => startDec() + ev().duration;
          const clientName = () =>
            [ev().clientName, ev().clientSurname].filter(Boolean).join(" ").trim();
          const treatments = () =>
            ev().treatments.map((tid) => treatmentTitleById().get(tid) ?? tid);

          return (
            <div
              role="tooltip"
              style={{
                top: `${pos().top}px`,
                left: `${pos().left}px`,
                width: `${TOOLTIP_WIDTH}px`,
              }}
              class="pointer-events-none fixed z-[200] overflow-hidden rounded-xl border border-stone-200/90 bg-white/98 text-xs text-stone-800 shadow-xl ring-1 ring-black/5 backdrop-blur-xs"
            >
              <div class={`h-1.5 w-full process-color-${ev().resolvedProcessId}`} />
              <div class="space-y-1.5 p-2.5">
                <div class="flex items-center justify-between gap-2 text-[11px] text-stone-500">
                  <span class="font-semibold text-stone-800 tabular-nums">
                    {formatTimeFromDecimalHour(startDec())} – {formatTimeFromDecimalHour(endDec())}
                    <span class="ml-1 font-normal text-stone-500">
                      ({formatDurationLabel(ev().duration)})
                    </span>
                  </span>
                  <span class="truncate rounded-md bg-stone-100 px-1.5 py-0.5 text-[10px] font-medium text-stone-700">
                    {state().workerLabel}
                  </span>
                </div>

                <Show when={clientName()}>
                  <div class="text-[13px] leading-snug font-bold text-stone-950">
                    {clientName()}
                  </div>
                </Show>

                <Show when={ev().clientTel}>
                  <div class="text-[11px] font-medium text-stone-600 tabular-nums">
                    {formatClientPhone(ev().clientTel)}
                  </div>
                </Show>

                <Show
                  when={ev().summary && ev().processId !== 97}
                  fallback={
                    <Show when={treatments().length > 0}>
                      <ul class="space-y-0.5 border-t border-stone-100 pt-1.5 text-[11px] text-stone-700">
                        <For each={treatments()}>
                          {(title) => <li class="leading-snug">• {title}</li>}
                        </For>
                      </ul>
                    </Show>
                  }
                >
                  <div class="border-t border-stone-100 pt-1.5 text-[11px] leading-snug break-words whitespace-pre-wrap text-stone-700">
                    {ev().summary}
                  </div>
                </Show>

                <Show
                  when={ev().blockedWith || ev().processId === 97 || ev().reminderSent !== "none"}
                >
                  <div class="flex flex-wrap gap-1 border-t border-stone-100 pt-1.5">
                    <Show when={ev().blockedWith}>
                      <span class="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-900">
                        ** Empleada fija
                      </span>
                    </Show>
                    <Show when={ev().processId === 97}>
                      <span class="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-semibold text-sky-800">
                        Reserva online
                      </span>
                    </Show>
                    <Show when={ev().reminderSent !== "none"}>
                      <span class="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                        Recordatorio enviado
                      </span>
                    </Show>
                  </div>
                </Show>
              </div>
            </div>
          );
        }}
      </Show>
    </div>
  );
}
