import { For } from "solid-js";
import { BREAK_OPTIONS, type WorkerFormState } from "./workerForm";

export interface WorkerBasicFieldsProps {
  form: WorkerFormState;
  onFieldChange: <K extends keyof WorkerFormState>(key: K, value: WorkerFormState[K]) => void;
}

export function WorkerBasicFields(props: WorkerBasicFieldsProps) {
  return (
    <>
      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label for="worker-full-name" class="block text-xs font-semibold text-stone-600">
            Nombre completo
          </label>
          <input
            id="worker-full-name"
            type="text"
            required
            value={props.form.fullName}
            onInput={(e) => props.onFieldChange("fullName", e.currentTarget.value)}
            class="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-xs text-stone-900 focus:border-[#56ab29] focus:outline-none"
          />
        </div>

        <div>
          <label for="worker-label" class="block text-xs font-semibold text-stone-600">
            Nombre calendario
          </label>
          <input
            id="worker-label"
            type="text"
            required
            value={props.form.label}
            onInput={(e) => props.onFieldChange("label", e.currentTarget.value)}
            class="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-xs text-stone-900 focus:border-[#56ab29] focus:outline-none"
          />
        </div>

        <div>
          <label for="worker-email" class="block text-xs font-semibold text-stone-600">
            Correo personal
          </label>
          <input
            id="worker-email"
            type="email"
            value={props.form.email}
            onInput={(e) => props.onFieldChange("email", e.currentTarget.value)}
            placeholder="empleado@inandoutbelleza.es"
            class="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-xs text-stone-900 focus:border-[#56ab29] focus:outline-none"
          />
        </div>

        <div>
          <label for="worker-break" class="block text-xs font-semibold text-stone-600">
            Pausa comida
          </label>
          <select
            id="worker-break"
            value={String(props.form.breakTimeDuration)}
            onChange={(e) =>
              props.onFieldChange("breakTimeDuration", Number(e.currentTarget.value))
            }
            class="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs text-stone-900 focus:border-[#56ab29] focus:outline-none"
          >
            <For each={BREAK_OPTIONS}>
              {(opt) => <option value={String(opt.value)}>{opt.label}</option>}
            </For>
          </select>
        </div>
      </div>

      <div class="flex flex-wrap gap-6">
        <label class="flex cursor-pointer items-center gap-2 text-xs font-medium text-stone-700">
          <input
            type="checkbox"
            checked={props.form.autoAcceptHours}
            onChange={(e) => props.onFieldChange("autoAcceptHours", e.currentTarget.checked)}
            class="accent-[#56ab29]"
          />
          Firma horario diario automático
        </label>

        <label class="flex cursor-pointer items-center gap-2 text-xs font-medium text-stone-700">
          <input
            type="checkbox"
            checked={props.form.isWaitingList}
            onChange={(e) => props.onFieldChange("isWaitingList", e.currentTarget.checked)}
            class="accent-[#56ab29]"
          />
          Es una lista de espera
        </label>

        <div class="group relative inline-flex items-center gap-1.5">
          <label class="flex cursor-pointer items-center gap-2 text-xs font-medium text-rose-700">
            <input
              type="checkbox"
              checked={props.form.accessBlocked}
              onChange={(e) => props.onFieldChange("accessBlocked", e.currentTarget.checked)}
              class="accent-rose-600"
            />
            Bloquear acceso
          </label>
          <button
            type="button"
            aria-label="Impide iniciar sesión en la app de empleados y cierra inmediatamente todas sus sesiones activas."
            title="Impide iniciar sesión en la app de empleados y cierra inmediatamente todas sus sesiones activas."
            class="inline-flex h-4 w-4 cursor-help items-center justify-center rounded-full border border-stone-300 bg-stone-100 text-[10px] font-bold text-stone-600 focus:ring-2 focus:ring-rose-300 focus:outline-none"
          >
            ?
          </button>
          <div class="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 hidden w-64 -translate-x-1/2 rounded-lg bg-stone-900 px-3 py-2 text-[11px] leading-snug text-white shadow-lg group-focus-within:block group-hover:block">
            Impide que el empleado inicie sesión en la app de empleados y cierra inmediatamente
            todas sus sesiones activas.
          </div>
        </div>
      </div>
    </>
  );
}
