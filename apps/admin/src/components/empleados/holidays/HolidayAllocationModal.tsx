import type { AdminWorkerHolidaySummaryItem, WorkerHolidayCategory } from "@in-and-out/domain";
import { createEffect, createSignal, For, Show, untrack } from "solid-js";
import { defaultAllocationDescription, type AllocationModalMode } from "./holidayBalanceFormat";
import type { SaveAllocationPayload } from "./holidayMutations";

export interface HolidayAllocationModalProps {
  mode: AllocationModalMode;
  year: number;
  workers: AdminWorkerHolidaySummaryItem[];
  busy: boolean;
  onSubmit: (payload: SaveAllocationPayload) => void;
  onValidationError: (message: string) => void;
  onClose: () => void;
}

interface AllocationWorkerSelectorProps {
  workers: AdminWorkerHolidaySummaryItem[];
  selectedIndexes: number[];
  onToggleWorker: (workerIndex: number) => void;
  onToggleAll: () => void;
}

function AllocationWorkerSelector(props: AllocationWorkerSelectorProps) {
  const allSelected = () => props.selectedIndexes.length === props.workers.length;

  return (
    <div>
      <div class="mb-1.5 flex items-center justify-between">
        <span class="text-xs font-medium text-stone-700">Empleados</span>
        <button
          type="button"
          onClick={() => props.onToggleAll()}
          class="cursor-pointer text-[11px] font-medium text-[#36671b] hover:underline"
        >
          {allSelected() ? "Deseleccionar todos" : "Seleccionar todos"}
        </button>
      </div>
      <div class="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto rounded-xl border border-stone-200 p-2">
        <For each={props.workers}>
          {(w) => {
            const selected = () => props.selectedIndexes.includes(w.workerIndex);
            return (
              <button
                type="button"
                onClick={() => props.onToggleWorker(w.workerIndex)}
                class={`cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                  selected()
                    ? "border-[#56ab29] bg-emerald-50 text-emerald-900"
                    : "border-stone-200 bg-white text-stone-600 hover:bg-stone-50"
                }`}
              >
                {w.workerLabel}
              </button>
            );
          }}
        </For>
      </div>
    </div>
  );
}

interface AllocationEntryFieldsProps {
  category: WorkerHolidayCategory;
  days: string;
  expiresAt: string;
  description: string;
  onCategoryChange: (category: WorkerHolidayCategory) => void;
  onDaysInput: (value: string) => void;
  onExpiresAtInput: (value: string) => void;
  onDescriptionInput: (value: string) => void;
}

function AllocationEntryFields(props: AllocationEntryFieldsProps) {
  return (
    <>
      <div class="grid grid-cols-2 gap-3">
        <label class="block text-xs font-medium text-stone-700">
          Categoría
          <select
            aria-label="Categoría"
            value={props.category}
            onChange={(e) => props.onCategoryChange(e.currentTarget.value as WorkerHolidayCategory)}
            class="mt-1 w-full rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs text-stone-900"
          >
            <option value="annual">Cuota anual</option>
            <option value="carryover">Remanente</option>
            <option value="extra">Extra</option>
            <option value="adjustment">Ajuste</option>
          </select>
        </label>

        <label class="block text-xs font-medium text-stone-700">
          Días (permite 0.5 y negativos)
          <input
            type="number"
            step="0.5"
            required
            aria-label="Días"
            value={props.days}
            onInput={(e) => props.onDaysInput(e.currentTarget.value)}
            class="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-xs text-stone-900"
          />
        </label>
      </div>

      <label class="block text-xs font-medium text-stone-700">
        Fecha de caducidad (opcional)
        <input
          type="date"
          aria-label="Fecha de caducidad"
          value={props.expiresAt}
          onInput={(e) => props.onExpiresAtInput(e.currentTarget.value)}
          class="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-xs text-stone-900"
        />
      </label>

      <label class="block text-xs font-medium text-stone-700">
        Descripción
        <input
          type="text"
          required
          maxLength={200}
          aria-label="Descripción del movimiento"
          value={props.description}
          onInput={(e) => props.onDescriptionInput(e.currentTarget.value)}
          placeholder="Ej. Cuota anual 2026"
          class="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-xs text-stone-900"
        />
      </label>
    </>
  );
}

export function HolidayAllocationModal(props: HolidayAllocationModalProps) {
  const [workerIndexes, setWorkerIndexes] = createSignal<number[]>([]);
  const [category, setCategory] = createSignal<WorkerHolidayCategory>("annual");
  const [days, setDays] = createSignal<string>("22");
  const [expiresAt, setExpiresAt] = createSignal<string>("");
  const [description, setDescription] = createSignal<string>("");

  createEffect(() => {
    const mode = props.mode;
    untrack(() => {
      if (mode.kind === "create") {
        const defaults =
          mode.preselectedWorkerIndexes.length > 0
            ? mode.preselectedWorkerIndexes
            : props.workers.map((w) => w.workerIndex);
        setWorkerIndexes(defaults);
        setCategory("annual");
        setDays("22");
        setExpiresAt("");
        setDescription(`Cuota anual ${props.year}`);
      } else {
        setWorkerIndexes([mode.workerIndex]);
        setCategory(mode.entry.category);
        setDays(String(mode.entry.days));
        setExpiresAt(mode.entry.expiresAt ?? "");
        setDescription(mode.entry.description);
      }
    });
  });

  const handleCategoryChange = (nextCategory: WorkerHolidayCategory) => {
    setCategory(nextCategory);
    if (nextCategory === "carryover" && !expiresAt()) {
      setExpiresAt(`${props.year}-03-31`);
    }
    if (props.mode.kind === "create") {
      setDescription(defaultAllocationDescription(nextCategory, props.year));
    }
  };

  const toggleWorker = (workerIndex: number) => {
    setWorkerIndexes((prev) =>
      prev.includes(workerIndex)
        ? prev.filter((idx) => idx !== workerIndex)
        : [...prev, workerIndex],
    );
  };

  const toggleAllWorkers = () => {
    setWorkerIndexes(
      workerIndexes().length === props.workers.length
        ? []
        : props.workers.map((w) => w.workerIndex),
    );
  };

  const handleSubmit = (e: Event) => {
    e.preventDefault();
    const daysNum = Number(days());
    if (!Number.isFinite(daysNum) || daysNum === 0) {
      props.onValidationError("Introduce un número de días distinto de 0.");
      return;
    }
    if (props.mode.kind === "create" && workerIndexes().length === 0) {
      props.onValidationError("Selecciona al menos un empleado.");
      return;
    }
    props.onSubmit({
      mode: props.mode,
      year: props.year,
      workerIndexes: workerIndexes(),
      days: daysNum,
      category: category(),
      description: description().trim(),
      expiresAt: expiresAt().trim() || null,
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={
        props.mode.kind === "create"
          ? "Añadir días de vacaciones"
          : "Editar movimiento de vacaciones"
      }
      class="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/40 p-4 backdrop-blur-[1px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) props.onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        class="w-full max-w-lg rounded-2xl border border-stone-200 bg-white p-5 shadow-xl"
      >
        <h3 class="text-base font-semibold text-stone-900">
          {props.mode.kind === "create"
            ? `Añadir días de vacaciones (${props.year})`
            : "Editar movimiento de vacaciones"}
        </h3>

        <div class="mt-4 space-y-3.5">
          <Show when={props.mode.kind === "create"}>
            <AllocationWorkerSelector
              workers={props.workers}
              selectedIndexes={workerIndexes()}
              onToggleWorker={toggleWorker}
              onToggleAll={toggleAllWorkers}
            />
          </Show>

          <AllocationEntryFields
            category={category()}
            days={days()}
            expiresAt={expiresAt()}
            description={description()}
            onCategoryChange={handleCategoryChange}
            onDaysInput={setDays}
            onExpiresAtInput={setExpiresAt}
            onDescriptionInput={setDescription}
          />
        </div>

        <div class="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => props.onClose()}
            class="cursor-pointer rounded-xl border border-stone-200 px-3.5 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={props.busy}
            class="cursor-pointer rounded-xl bg-[#56ab29] px-4 py-2 text-xs font-semibold text-white hover:bg-[#499522] disabled:opacity-50"
          >
            Guardar
          </button>
        </div>
      </form>
    </div>
  );
}
