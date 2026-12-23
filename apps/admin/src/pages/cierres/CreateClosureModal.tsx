import type { AdminClosureCenterOption } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import type { CenterClosureType } from "./closureFormatting";

export interface CreateClosureModalProps {
  open: boolean;
  type: CenterClosureType;
  description: string;
  fromDate: string;
  toDate: string;
  centers: readonly AdminClosureCenterOption[];
  centerIndexes: readonly number[];
  error: string | null;
  saving: boolean;
  onDescriptionChange: (value: string) => void;
  onFromDateChange: (value: string) => void;
  onToDateChange: (value: string) => void;
  onToggleCenter: (centerIndex: number) => void;
  onSelectDefaultCenters: () => void;
  onClearCenters: () => void;
  onClose: () => void;
  onSubmit: (event: SubmitEvent) => void;
}

export function CreateClosureModal(props: CreateClosureModalProps) {
  return (
    <Show when={props.open}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={props.type === "bankHoliday" ? "Nueva festividad" : "Nuevo cierre"}
        class="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
      >
        <div class="w-full max-w-md overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xl">
          <div class="flex items-center justify-between border-b border-stone-200 px-5 py-4">
            <h2 class="text-sm font-semibold text-stone-900">
              {props.type === "bankHoliday" ? "Nueva festividad" : "Nuevo cierre de centro"}
            </h2>
            <button
              type="button"
              onClick={() => props.onClose()}
              class="cursor-pointer rounded-lg px-2 py-1 text-xs text-stone-500 hover:bg-stone-100"
            >
              ✕
            </button>
          </div>

          <form class="space-y-4 p-5" onSubmit={(e) => props.onSubmit(e)}>
            <div>
              <label for="closure-description" class="block text-xs font-semibold text-stone-600">
                Descripción
              </label>
              <input
                id="closure-description"
                type="text"
                required
                value={props.description}
                onInput={(e) => props.onDescriptionChange(e.currentTarget.value)}
                class="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-xs text-stone-900 focus:border-[#56ab29] focus:outline-none"
              />
            </div>

            <div class="grid grid-cols-2 gap-3">
              <div>
                <label for="closure-from" class="block text-xs font-semibold text-stone-600">
                  Desde
                </label>
                <input
                  id="closure-from"
                  type="date"
                  required
                  value={props.fromDate}
                  onInput={(e) => props.onFromDateChange(e.currentTarget.value)}
                  class="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-xs text-stone-900 focus:border-[#56ab29] focus:outline-none"
                />
              </div>
              <div>
                <label for="closure-to" class="block text-xs font-semibold text-stone-600">
                  Hasta
                </label>
                <input
                  id="closure-to"
                  type="date"
                  required
                  min={props.fromDate}
                  value={props.toDate}
                  onInput={(e) => props.onToDateChange(e.currentTarget.value)}
                  class="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-xs text-stone-900 focus:border-[#56ab29] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <div class="flex items-center justify-between">
                <span class="text-xs font-semibold text-stone-600">Centros afectados</span>
                <div class="flex gap-2 text-[11px]">
                  <button
                    type="button"
                    onClick={() => props.onSelectDefaultCenters()}
                    class="cursor-pointer font-medium text-[#56ab29] hover:underline"
                  >
                    Todos
                  </button>
                  <button
                    type="button"
                    onClick={() => props.onClearCenters()}
                    class="cursor-pointer font-medium text-stone-500 hover:underline"
                  >
                    Ninguno
                  </button>
                </div>
              </div>
              <div class="mt-2 grid grid-cols-2 gap-2">
                <For each={props.centers}>
                  {(center) => {
                    const checked = () => props.centerIndexes.includes(center.index);
                    return (
                      <label class="flex cursor-pointer items-center gap-2 rounded-xl border border-stone-200 px-3 py-2 text-xs text-stone-800 hover:bg-stone-50">
                        <input
                          type="checkbox"
                          checked={checked()}
                          onChange={() => props.onToggleCenter(center.index)}
                          class="accent-[#56ab29]"
                        />
                        <span class="truncate font-medium">{center.label}</span>
                      </label>
                    );
                  }}
                </For>
              </div>
            </div>

            <Show when={props.error}>
              {(msg) => (
                <p
                  role="alert"
                  class="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
                >
                  {msg()}
                </p>
              )}
            </Show>

            <div class="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => props.onClose()}
                class="cursor-pointer rounded-xl border border-stone-300 bg-white px-4 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={props.saving}
                class="cursor-pointer rounded-xl bg-[#56ab29] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#499322] disabled:opacity-50"
              >
                {props.saving ? "Guardando..." : "Guardar"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </Show>
  );
}
