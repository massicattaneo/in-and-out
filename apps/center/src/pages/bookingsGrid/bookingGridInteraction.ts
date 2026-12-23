import type { DesktopBookingEvent } from "@in-and-out/domain";
import { batch, createEffect, createMemo, createSignal, onCleanup, onMount } from "solid-js";
import { normalizeSlotRange } from "../appointmentUtils";
import {
  computeTooltipPosition,
  TOOLTIP_DELAY_MS,
  type HoverTooltipState,
  type SlotTimeRange,
  type TooltipPosition,
} from "./bookingGridMetrics";

export interface GridSelection {
  workerId: string;
  startHour: number;
  endHour: number;
}

export interface BookingTooltipState {
  tooltip: () => HoverTooltipState | null;
  tooltipPosition: () => TooltipPosition | null;
  hideTooltip: () => void;
  scheduleTooltip: (event: DesktopBookingEvent, workerLabel: string, anchorEl: HTMLElement) => void;
}

export interface GridSelectionState {
  isPointerSelecting: () => boolean;
  selection: () => GridSelection | null;
  currentSelectionRange: () => SlotTimeRange | null;
  hoverRange: () => SlotTimeRange | null;
  clearSelection: () => void;
  setHoverHour: (hour: number | null) => void;
  startPointerSelection: (workerId: string, decimalHour: number) => void;
  updatePointerSelectionEnd: (workerId: string, decimalHour: number) => void;
  setDragSelection: (workerId: string, startHour: number, endHour: number) => void;
  finishPointerSelection: (fallbackWorkerId?: string) => void;
}

export function createBookingTooltipState(isSuppressed: () => boolean): BookingTooltipState {
  const [tooltip, setTooltip] = createSignal<HoverTooltipState | null>(null);
  let tooltipTimer: ReturnType<typeof setTimeout> | undefined;

  const hideTooltip = () => {
    if (tooltipTimer !== undefined) {
      clearTimeout(tooltipTimer);
      tooltipTimer = undefined;
    }
    setTooltip(null);
  };

  const scheduleTooltip = (
    event: DesktopBookingEvent,
    workerLabel: string,
    anchorEl: HTMLElement,
  ) => {
    if (isSuppressed()) {
      hideTooltip();
      return;
    }
    if (tooltipTimer !== undefined) clearTimeout(tooltipTimer);
    tooltipTimer = setTimeout(() => {
      tooltipTimer = undefined;
      if (isSuppressed()) return;
      const rect = anchorEl.getBoundingClientRect();
      setTooltip({
        event,
        workerLabel,
        rect: { top: rect.top, left: rect.left, right: rect.right, bottom: rect.bottom },
      });
    }, TOOLTIP_DELAY_MS);
  };

  createEffect(() => {
    if (isSuppressed()) hideTooltip();
  });

  onCleanup(() => {
    if (tooltipTimer !== undefined) clearTimeout(tooltipTimer);
  });

  const tooltipPosition = createMemo(() => {
    const state = tooltip();
    return state ? computeTooltipPosition(state.rect) : null;
  });

  return { tooltip, tooltipPosition, hideTooltip, scheduleTooltip };
}

function attachWindowSelectionListeners(params: {
  isWorker: () => boolean;
  isPointerSelecting: () => boolean;
  onFinish: () => void;
  onCancel: () => void;
}) {
  onMount(() => {
    const handleWindowPointerUp = () => {
      if (!params.isWorker() && params.isPointerSelecting()) {
        params.onFinish();
      }
    };
    const handleWindowPointerCancel = () => params.onCancel();
    window.addEventListener("pointerup", handleWindowPointerUp);
    window.addEventListener("pointercancel", handleWindowPointerCancel);
    onCleanup(() => {
      window.removeEventListener("pointerup", handleWindowPointerUp);
      window.removeEventListener("pointercancel", handleWindowPointerCancel);
    });
  });
}

function updateSelectionEndIfMatching(
  prev: GridSelection | null,
  workerId: string,
  decimalHour: number,
): GridSelection | null {
  if (!prev || prev.workerId !== workerId || prev.endHour === decimalHour) return prev;
  return { ...prev, endHour: decimalHour };
}

function replaceDragSelectionIfChanged(
  prev: GridSelection | null,
  next: GridSelection,
): GridSelection {
  if (
    prev &&
    prev.workerId === next.workerId &&
    prev.startHour === next.startHour &&
    prev.endHour === next.endHour
  ) {
    return prev;
  }
  return next;
}

function createPointerSelectionActions(params: {
  isPointerSelecting: () => boolean;
  setIsPointerSelecting: (value: boolean) => void;
  selection: () => GridSelection | null;
  setSelection: (
    value: GridSelection | null | ((prev: GridSelection | null) => GridSelection | null),
  ) => void;
  currentSelectionRange: () => SlotTimeRange | null;
  onSelectRange: (workerId: string, startHour: number, endHour: number) => void;
}) {
  const clearSelection = () => params.setSelection(null);

  const startPointerSelection = (workerId: string, decimalHour: number) => {
    batch(() => {
      params.setIsPointerSelecting(true);
      params.setSelection({ workerId, startHour: decimalHour, endHour: decimalHour });
    });
  };

  const updatePointerSelectionEnd = (workerId: string, decimalHour: number) => {
    if (!params.isPointerSelecting()) return;
    params.setSelection((prev) => updateSelectionEndIfMatching(prev, workerId, decimalHour));
  };

  const setDragSelection = (workerId: string, startHour: number, endHour: number) => {
    params.setSelection((prev) =>
      replaceDragSelectionIfChanged(prev, { workerId, startHour, endHour }),
    );
  };

  const finishPointerSelection = (fallbackWorkerId?: string) => {
    if (!params.isPointerSelecting()) return;
    const range = params.currentSelectionRange();
    const workerId = params.selection()?.workerId ?? fallbackWorkerId ?? null;
    batch(() => {
      params.setIsPointerSelecting(false);
      clearSelection();
    });
    if (range && workerId) params.onSelectRange(workerId, range.start, range.end);
  };

  const cancelPointerSelection = () => {
    if (!params.isPointerSelecting()) return;
    batch(() => {
      params.setIsPointerSelecting(false);
      clearSelection();
    });
  };

  return {
    clearSelection,
    startPointerSelection,
    updatePointerSelectionEnd,
    setDragSelection,
    finishPointerSelection,
    cancelPointerSelection,
  };
}

export function createGridSelectionState(params: {
  isWorker: () => boolean;
  hasActiveDrag: () => boolean;
  onSelectRange: (workerId: string, startHour: number, endHour: number) => void;
}): GridSelectionState {
  const [isPointerSelecting, setIsPointerSelecting] = createSignal(false);
  const [selection, setSelection] = createSignal<GridSelection | null>(null);
  const [hoverHour, setHoverHour] = createSignal<number | null>(null);

  const currentSelectionRange = createMemo(() => {
    const active = selection();
    return active ? normalizeSlotRange(active.startHour, active.endHour) : null;
  });
  const hoverRange = createMemo(() => normalizeSlotRange(hoverHour(), hoverHour()));

  const actions = createPointerSelectionActions({
    isPointerSelecting,
    setIsPointerSelecting,
    selection,
    setSelection,
    currentSelectionRange,
    onSelectRange: params.onSelectRange,
  });

  createEffect(() => {
    if (!params.hasActiveDrag() && !isPointerSelecting()) actions.clearSelection();
  });

  attachWindowSelectionListeners({
    isWorker: params.isWorker,
    isPointerSelecting,
    onFinish: () => actions.finishPointerSelection(),
    onCancel: actions.cancelPointerSelection,
  });

  return {
    isPointerSelecting,
    selection,
    currentSelectionRange,
    hoverRange,
    clearSelection: actions.clearSelection,
    setHoverHour,
    startPointerSelection: actions.startPointerSelection,
    updatePointerSelectionEnd: actions.updatePointerSelectionEnd,
    setDragSelection: actions.setDragSelection,
    finishPointerSelection: actions.finishPointerSelection,
  };
}
