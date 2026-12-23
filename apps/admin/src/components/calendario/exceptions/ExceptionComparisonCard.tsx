import type { AdminCalendarWorkerOption, AdminSettingsCenterSummary } from "@in-and-out/domain";
import { createMemo, For, Show } from "solid-js";
import { formatDecimalHour, resolveNormalShiftForDate, type CalendarWeek } from "../calendarUtils";
import {
  AXIS_HOURS,
  computeTimelineBarBounds,
  exceptionKey,
  type CalendarExceptionEntry,
} from "./exceptionCalendar";

export interface ExceptionComparisonCardProps {
  exception: CalendarExceptionEntry;
  calendarFromDate: string;
  weeks: CalendarWeek[];
  workerMap: Map<number, AdminCalendarWorkerOption>;
  centerMap: Map<number, AdminSettingsCenterSummary>;
  confirmKey: string | null;
  saving: boolean;
  onRequestConfirm: (key: string) => void;
  onCancelConfirm: () => void;
  onConfirmDelete: (ex: CalendarExceptionEntry) => void;
}

interface ExceptionTimelineBarProps {
  normalSlots: ReadonlyArray<{ from: number; to: number }>;
  exceptionFrom: number;
  exceptionTo: number;
}

function ExceptionTimelineBar(props: ExceptionTimelineBarProps) {
  const exBounds = () => computeTimelineBarBounds(props.exceptionFrom, props.exceptionTo);

  return (
    <div class="rounded-lg border border-stone-200/80 bg-white px-2.5 py-2">
      <div class="mb-1 flex justify-between font-mono text-[9px] text-stone-400">
        <For each={AXIS_HOURS}>{(h) => <span>{String(h).padStart(2, "0")}:00</span>}</For>
      </div>
      <div class="relative h-4 rounded bg-stone-100">
        <Show
          when={props.normalSlots.length > 0}
          fallback={
            <span class="absolute inset-0 flex items-center justify-center text-[9px] text-stone-400">
              Sin turno habitual
            </span>
          }
        >
          <For each={props.normalSlots}>
            {(slot) => {
              const b = computeTimelineBarBounds(slot.from, slot.to);
              return (
                <div
                  style={{ left: b.left, width: b.width }}
                  class="absolute top-0 bottom-0 flex items-center justify-center overflow-hidden rounded border border-dashed border-stone-400 bg-stone-200/90 font-mono text-[9px] font-medium text-stone-600"
                >
                  {formatDecimalHour(slot.from)}–{formatDecimalHour(slot.to)}
                </div>
              );
            }}
          </For>
        </Show>
      </div>
      <div class="relative mt-1 h-5 rounded bg-stone-100">
        <div
          style={{ left: exBounds().left, width: exBounds().width }}
          class="absolute top-0 bottom-0 flex items-center justify-center overflow-hidden rounded bg-[#56ab29] font-mono text-[10px] font-semibold text-white"
        >
          {formatDecimalHour(props.exceptionFrom)}–{formatDecimalHour(props.exceptionTo)}
        </div>
      </div>
    </div>
  );
}

export function ExceptionComparisonCard(props: ExceptionComparisonCardProps) {
  const key = () => exceptionKey(props.exception);
  const worker = () => props.workerMap.get(props.exception.workerIndex);
  const exCenter = () => props.centerMap.get(props.exception.centerIndex);
  const workerDisplayName = () =>
    worker()?.label || worker()?.fullName || `Empleada #${props.exception.workerIndex}`;

  const normal = createMemo(() =>
    resolveNormalShiftForDate(
      props.calendarFromDate,
      props.weeks,
      props.exception.timestamp,
      props.exception.workerIndex,
    ),
  );

  const normalSummary = createMemo(() => {
    const slots = normal().slots;
    if (slots.length === 0) return "Día libre (sin turno habitual)";
    return slots
      .map((s) => {
        const c = props.centerMap.get(s.centerIndex)?.label ?? `Centro #${s.centerIndex}`;
        return `${formatDecimalHour(s.from)}–${formatDecimalHour(s.to)} (${c})`;
      })
      .join(", ");
  });

  const centerChanged = createMemo(() => {
    const slots = normal().slots;
    return slots.length > 0 && slots.every((s) => s.centerIndex !== props.exception.centerIndex);
  });

  const isConfirming = () => props.confirmKey === key();

  return (
    <div class="space-y-2.5 rounded-xl border border-stone-200 bg-stone-50/40 p-3.5">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div class="flex flex-wrap items-center gap-2">
            <span class="text-sm font-bold text-stone-900">{workerDisplayName()}</span>
            <span class="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-stone-700 ring-1 ring-stone-200">
              <span
                class="h-2 w-2 rounded-full"
                style={{ "background-color": exCenter()?.color || "#56ab29" }}
              />
              {exCenter()?.label ?? `Centro #${props.exception.centerIndex}`}
            </span>
            <Show when={centerChanged()}>
              <span class="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                Cambio de centro
              </span>
            </Show>
          </div>
          <div class="mt-1 text-xs text-stone-600">
            <span>Habitual: {normalSummary()}</span>
            <span class="mx-1.5 text-stone-300">→</span>
            <strong class="text-[#36671b]">
              {formatDecimalHour(props.exception.from)}–{formatDecimalHour(props.exception.to)}
            </strong>
          </div>
        </div>

        <Show when={!isConfirming()}>
          <button
            type="button"
            disabled={props.saving}
            onClick={() => props.onRequestConfirm(key())}
            class="cursor-pointer rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
          >
            Quitar
          </button>
        </Show>
      </div>

      <ExceptionTimelineBar
        normalSlots={normal().slots}
        exceptionFrom={props.exception.from}
        exceptionTo={props.exception.to}
      />

      <Show when={isConfirming()}>
        <div class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-900">
          <span>
            Volverá a: <strong>{normalSummary()}</strong>.
          </span>
          <div class="flex items-center gap-2">
            <button
              type="button"
              onClick={() => props.onCancelConfirm()}
              class="cursor-pointer rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-medium text-stone-700"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={props.saving}
              onClick={() => props.onConfirmDelete(props.exception)}
              class="cursor-pointer rounded-lg bg-rose-600 px-3 py-1 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
            >
              Confirmar y quitar
            </button>
          </div>
        </div>
      </Show>
    </div>
  );
}
