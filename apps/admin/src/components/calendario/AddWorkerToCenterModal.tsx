import type { AdminCalendarWorkerOption } from "@in-and-out/domain";
import { createMemo, createSignal, For, Show, untrack } from "solid-js";
import { formatDecimalHour, WEEKDAYS, WORKING_HOURS, type ShiftPreset } from "./calendarUtils";

export interface AddWorkerToCenterModalProps {
  centerLabel: string;
  workers: AdminCalendarWorkerOption[];
  existingWorkerIndexes: Set<number>;
  presets: ShiftPreset[];
  onAdd: (workerIndex: number, days: number[], from: number, to: number) => void;
  onClose: () => void;
}

function sortWorkersForCenter(
  workers: AdminCalendarWorkerOption[],
  existing: Set<number>,
): AdminCalendarWorkerOption[] {
  return [...workers].sort((a, b) => {
    const aExists = existing.has(a.index) ? 1 : 0;
    const bExists = existing.has(b.index) ? 1 : 0;
    if (aExists !== bExists) return aExists - bExists;
    return a.label.localeCompare(b.label, "es");
  });
}

function WeekdayToggleGroup(props: { selectedDays: number[]; onToggleDay: (day: number) => void }) {
  return (
    <div>
      <div class="mb-1.5 text-xs font-semibold tracking-wide text-stone-600 uppercase">Días</div>
      <div class="flex gap-1.5">
        <For each={WEEKDAYS}>
          {({ day, short }) => {
            const active = () => props.selectedDays.includes(day);
            return (
              <button
                type="button"
                onClick={() => props.onToggleDay(day)}
                class={`flex-1 cursor-pointer rounded-lg border py-1.5 text-xs font-semibold transition ${
                  active()
                    ? "border-[#56ab29] bg-[#56ab29] text-white"
                    : "border-stone-200 bg-stone-50 text-stone-600 hover:bg-stone-100"
                }`}
              >
                {short}
              </button>
            );
          }}
        </For>
      </div>
    </div>
  );
}

function FrequentShiftPresets(props: {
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
          {(preset) => (
            <button
              type="button"
              onClick={() => props.onSelect(preset)}
              class={`cursor-pointer rounded-lg border px-2.5 py-1 font-mono text-xs font-medium transition ${
                props.from === preset.from && props.to === preset.to
                  ? "border-[#56ab29] bg-[#f2f9ee] text-[#36671b]"
                  : "border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100"
              }`}
            >
              {preset.label}
            </button>
          )}
        </For>
      </div>
    </div>
  );
}

function ShiftHourRangeSelects(props: {
  from: number;
  to: number;
  onFromChange: (value: number) => void;
  onToChange: (value: number) => void;
}) {
  return (
    <div class="grid grid-cols-2 gap-3">
      <div>
        <label
          for="add-worker-from"
          class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
        >
          Desde
        </label>
        <select
          id="add-worker-from"
          value={props.from}
          onChange={(e) => props.onFromChange(Number(e.currentTarget.value))}
          class="mt-1 w-full rounded-xl border border-stone-300 bg-stone-50 px-3 py-2 text-sm"
        >
          <For each={WORKING_HOURS}>{(h) => <option value={h}>{formatDecimalHour(h)}</option>}</For>
        </select>
      </div>
      <div>
        <label
          for="add-worker-to"
          class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
        >
          Hasta
        </label>
        <select
          id="add-worker-to"
          value={props.to}
          onChange={(e) => props.onToChange(Number(e.currentTarget.value))}
          class="mt-1 w-full rounded-xl border border-stone-300 bg-stone-50 px-3 py-2 text-sm"
        >
          <For each={WORKING_HOURS}>{(h) => <option value={h}>{formatDecimalHour(h)}</option>}</For>
        </select>
      </div>
    </div>
  );
}

export function AddWorkerToCenterModal(props: AddWorkerToCenterModalProps) {
  const sortedWorkers = createMemo(() =>
    sortWorkersForCenter(props.workers, props.existingWorkerIndexes),
  );

  const [workerIndex, setWorkerIndex] = createSignal<number | null>(
    untrack(() => sortedWorkers()[0]?.index ?? null),
  );
  const [selectedDays, setSelectedDays] = createSignal<number[]>([1, 2, 3, 4, 5]);
  const [from, setFrom] = createSignal(untrack(() => props.presets[0]?.from ?? 9.5));
  const [to, setTo] = createSignal(untrack(() => props.presets[0]?.to ?? 18));
  const [error, setError] = createSignal<string | null>(null);

  const toggleDay = (day: number) => {
    setSelectedDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort((a, b) => a - b),
    );
  };

  const handleSelectPreset = (preset: ShiftPreset) => {
    setFrom(preset.from);
    setTo(preset.to);
    setError(null);
  };

  const handleSubmit = (event: SubmitEvent) => {
    event.preventDefault();
    const wIdx = workerIndex();
    if (wIdx === null) {
      setError("Selecciona una empleada.");
      return;
    }
    if (selectedDays().length === 0) {
      setError("Selecciona al menos un día.");
      return;
    }
    if (to() <= from()) {
      setError("La hora de fin debe ser posterior a la hora de inicio.");
      return;
    }
    props.onAdd(wIdx, selectedDays(), from(), to());
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Añadir empleada a ${props.centerLabel}`}
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) props.onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        class="w-full max-w-md space-y-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-2xl"
      >
        <div class="flex items-start justify-between gap-2">
          <div>
            <h3 class="text-base font-bold text-stone-900">
              Añadir empleada a {props.centerLabel}
            </h3>
            <p class="text-xs text-stone-500">Asigna el horario en varios días a la vez.</p>
          </div>
          <button
            type="button"
            aria-label="Cerrar"
            onClick={() => props.onClose()}
            class="cursor-pointer rounded-lg px-2 py-1 text-xs text-stone-500 hover:bg-stone-100"
          >
            ✕
          </button>
        </div>

        <div>
          <label
            for="add-worker-select"
            class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
          >
            Empleada
          </label>
          <select
            id="add-worker-select"
            value={workerIndex() ?? ""}
            onChange={(e) => setWorkerIndex(Number(e.currentTarget.value))}
            class="mt-1 w-full rounded-xl border border-stone-300 bg-stone-50 px-3 py-2 text-sm font-medium text-stone-900"
          >
            <For each={sortedWorkers()}>
              {(w) => (
                <option value={w.index}>
                  {w.label}
                  {props.existingWorkerIndexes.has(w.index) ? " (ya en este centro)" : ""}
                </option>
              )}
            </For>
          </select>
        </div>

        <WeekdayToggleGroup selectedDays={selectedDays()} onToggleDay={toggleDay} />

        <FrequentShiftPresets
          presets={props.presets}
          from={from()}
          to={to()}
          onSelect={handleSelectPreset}
        />

        <ShiftHourRangeSelects from={from()} to={to()} onFromChange={setFrom} onToChange={setTo} />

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

        <div class="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={() => props.onClose()}
            class="cursor-pointer rounded-xl border border-stone-300 px-4 py-2 text-xs font-medium text-stone-700"
          >
            Cancelar
          </button>
          <button
            type="submit"
            class="cursor-pointer rounded-xl bg-[#56ab29] px-4 py-2 text-xs font-semibold text-white hover:bg-[#499322]"
          >
            Añadir turno
          </button>
        </div>
      </form>
    </div>
  );
}
