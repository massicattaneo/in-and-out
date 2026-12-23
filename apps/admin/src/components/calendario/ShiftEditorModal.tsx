import { createSignal, For, Show, untrack } from "solid-js";
import { formatDecimalHour, WEEKDAYS, WORKING_HOURS, type ShiftPreset } from "./calendarUtils";

export interface ShiftEditorTarget {
  centerIndex: number;
  centerLabel: string;
  workerIndex: number;
  workerLabel: string;
  day: number;
  initialFrom: number;
  initialTo: number;
  hasExistingSlot: boolean;
}

export interface ShiftEditorModalProps {
  target: ShiftEditorTarget;
  presets: ShiftPreset[];
  onSaveDay: (from: number, to: number) => void;
  onApplyAllWeekdays: (from: number, to: number) => void;
  onRemoveDay: () => void;
  onRemoveAllWeekdays: () => void;
  onClose: () => void;
}

function ShiftPresetPicker(props: {
  presets: ShiftPreset[];
  from: number;
  to: number;
  onSelect: (preset: ShiftPreset) => void;
}) {
  return (
    <div>
      <div class="mb-1.5 text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
        Horarios frecuentes
      </div>
      <div class="flex flex-wrap gap-1.5">
        <For each={props.presets}>
          {(preset) => {
            const isSelected = () => props.from === preset.from && props.to === preset.to;
            return (
              <button
                type="button"
                onClick={() => props.onSelect(preset)}
                class={`cursor-pointer rounded-lg border px-2.5 py-1 font-mono text-xs font-medium transition ${
                  isSelected()
                    ? "border-[#56ab29] bg-[#f2f9ee] text-[#36671b]"
                    : "border-stone-200 bg-stone-50 text-stone-700 hover:border-stone-300 hover:bg-stone-100"
                }`}
              >
                {preset.label}
              </button>
            );
          }}
        </For>
      </div>
    </div>
  );
}

function ShiftRangeSelects(props: {
  from: number;
  to: number;
  onFromChange: (value: number) => void;
  onToChange: (value: number) => void;
}) {
  return (
    <div class="grid grid-cols-2 gap-3">
      <div>
        <label
          for="shift-editor-from"
          class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
        >
          Desde
        </label>
        <select
          id="shift-editor-from"
          value={props.from}
          onChange={(e) => props.onFromChange(Number(e.currentTarget.value))}
          class="mt-1 w-full rounded-xl border border-stone-300 bg-stone-50 px-3 py-2 text-sm font-medium text-stone-900"
        >
          <For each={WORKING_HOURS}>{(h) => <option value={h}>{formatDecimalHour(h)}</option>}</For>
        </select>
      </div>

      <div>
        <label
          for="shift-editor-to"
          class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
        >
          Hasta
        </label>
        <select
          id="shift-editor-to"
          value={props.to}
          onChange={(e) => props.onToChange(Number(e.currentTarget.value))}
          class="mt-1 w-full rounded-xl border border-stone-300 bg-stone-50 px-3 py-2 text-sm font-medium text-stone-900"
        >
          <For each={WORKING_HOURS}>{(h) => <option value={h}>{formatDecimalHour(h)}</option>}</For>
        </select>
      </div>
    </div>
  );
}

export function ShiftEditorModal(props: ShiftEditorModalProps) {
  const [from, setFrom] = createSignal(untrack(() => props.target.initialFrom));
  const [to, setTo] = createSignal(untrack(() => props.target.initialTo));
  const [error, setError] = createSignal<string | null>(null);

  const dayName = () =>
    WEEKDAYS.find((d) => d.day === props.target.day)?.label ?? `Día ${props.target.day}`;

  const validate = () => {
    if (to() <= from()) {
      setError("La hora de fin debe ser posterior a la hora de inicio.");
      return false;
    }
    setError(null);
    return true;
  };

  const handleSelectPreset = (preset: ShiftPreset) => {
    setFrom(preset.from);
    setTo(preset.to);
    setError(null);
  };

  const handleFromChange = (value: number) => {
    setFrom(value);
    setError(null);
  };

  const handleToChange = (value: number) => {
    setTo(value);
    setError(null);
  };

  const handleSaveSingle = () => {
    if (!validate()) return;
    props.onSaveDay(from(), to());
  };

  const handleApplyAll = () => {
    if (!validate()) return;
    props.onApplyAllWeekdays(from(), to());
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Editar turno de ${props.target.workerLabel}`}
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) props.onClose();
      }}
    >
      <div class="w-full max-w-md space-y-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-2xl">
        <div class="flex items-start justify-between gap-2">
          <div>
            <h3 class="text-base font-bold text-stone-900">
              {props.target.workerLabel} · {dayName()}
            </h3>
            <p class="text-xs text-stone-500">Centro: {props.target.centerLabel}</p>
          </div>
          <button
            type="button"
            aria-label="Cerrar"
            onClick={() => props.onClose()}
            class="cursor-pointer rounded-lg px-2 py-1 text-xs text-stone-500 hover:bg-stone-100 hover:text-stone-800"
          >
            ✕
          </button>
        </div>

        <ShiftPresetPicker
          presets={props.presets}
          from={from()}
          to={to()}
          onSelect={handleSelectPreset}
        />

        <ShiftRangeSelects
          from={from()}
          to={to()}
          onFromChange={handleFromChange}
          onToChange={handleToChange}
        />

        <Show when={error()}>
          {(msg) => (
            <p
              role="alert"
              class="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
            >
              {msg()}
            </p>
          )}
        </Show>

        <div class="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            onClick={handleSaveSingle}
            class="flex-1 cursor-pointer rounded-xl bg-[#56ab29] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#499322]"
          >
            Guardar {dayName()}
          </button>
          <button
            type="button"
            onClick={handleApplyAll}
            class="flex-1 cursor-pointer rounded-xl bg-[#111111] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-stone-800"
          >
            Aplicar a L–V
          </button>
        </div>

        <Show when={props.target.hasExistingSlot}>
          <div class="flex items-center justify-between gap-2 border-t border-stone-100 pt-3">
            <button
              type="button"
              onClick={() => props.onRemoveDay()}
              class="cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50"
            >
              Quitar {dayName()}
            </button>
            <button
              type="button"
              onClick={() => props.onRemoveAllWeekdays()}
              class="cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50"
            >
              Quitar de {props.target.centerLabel} (L–V)
            </button>
          </div>
        </Show>
      </div>
    </div>
  );
}
