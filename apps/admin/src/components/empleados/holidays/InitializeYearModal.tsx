import { createEffect, createSignal, Show } from "solid-js";
import type { InitializeYearPayload } from "./holidayMutations";

export interface InitializeYearModalProps {
  year: number;
  busy: boolean;
  onSubmit: (payload: InitializeYearPayload) => void;
  onClose: () => void;
}

export function InitializeYearModal(props: InitializeYearModalProps) {
  const [fromYear, setFromYear] = createSignal<number>(0);
  const [includeCarryover, setIncludeCarryover] = createSignal<boolean>(true);
  const [carryoverExpiresAt, setCarryoverExpiresAt] = createSignal<string>("");

  createEffect(() => {
    const targetYear = props.year;
    setFromYear(targetYear - 1);
    setIncludeCarryover(true);
    setCarryoverExpiresAt(`${targetYear}-03-31`);
  });

  const handleSubmit = (e: Event) => {
    e.preventDefault();
    props.onSubmit({
      fromYear: fromYear(),
      toYear: props.year,
      includeCarryover: includeCarryover(),
      carryoverExpiresAt: includeCarryover() ? carryoverExpiresAt().trim() || null : null,
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Inicializar año de vacaciones"
      class="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/40 p-4 backdrop-blur-[1px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) props.onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        class="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-5 shadow-xl"
      >
        <h3 class="text-base font-semibold text-stone-900">Inicializar año {props.year}</h3>
        <p class="mt-1 text-xs text-stone-500">
          Copia las cuotas anuales del año origen para los empleados activos que aún no tengan
          movimientos en {props.year}.
        </p>

        <div class="mt-4 space-y-3.5">
          <label class="block text-xs font-medium text-stone-700">
            Año origen
            <input
              type="number"
              min={2000}
              max={2100}
              required
              aria-label="Año origen"
              value={fromYear()}
              onInput={(e) => setFromYear(Number(e.currentTarget.value))}
              class="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-xs text-stone-900"
            />
          </label>

          <label class="flex items-center gap-2 text-xs font-medium text-stone-700">
            <input
              type="checkbox"
              checked={includeCarryover()}
              onChange={(e) => setIncludeCarryover(e.currentTarget.checked)}
            />
            Arrastrar días sobrantes como remanente (carryover)
          </label>

          <Show when={includeCarryover()}>
            <label class="block text-xs font-medium text-stone-700">
              Caducidad del remanente
              <input
                type="date"
                aria-label="Caducidad del remanente"
                value={carryoverExpiresAt()}
                onInput={(e) => setCarryoverExpiresAt(e.currentTarget.value)}
                class="mt-1 w-full rounded-xl border border-stone-200 px-3 py-2 text-xs text-stone-900"
              />
            </label>
          </Show>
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
            Inicializar
          </button>
        </div>
      </form>
    </div>
  );
}
