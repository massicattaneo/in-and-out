import type { AdminWorkerTreatmentOption } from "@in-and-out/domain";
import { Show } from "solid-js";
import { WorkerBasicFields } from "./WorkerBasicFields";
import { WorkerPhotoUploader } from "./WorkerPhotoUploader";
import { WorkerTreatmentsSection } from "./WorkerTreatmentsSection";
import type { WorkerFormState } from "./workerForm";

export interface WorkerDetailFormProps {
  selectedId: string | "new" | null;
  form: WorkerFormState;
  allTreatments: AdminWorkerTreatmentOption[];
  apiBaseUrl: string;
  saving: boolean;
  formError: string | null;
  saveMessage: string | null;
  photoError: string | null;
  onManageHolidays?: (workerIndex: number) => void;
  onSendAppGuideToWorker: (workerId: string) => void;
  onRequestDelete: () => void;
  onFieldChange: <K extends keyof WorkerFormState>(key: K, value: WorkerFormState[K]) => void;
  onPhotoErrorChange: (error: string | null) => void;
  onPhotoUploaded: (path: string) => void;
  onRemovePhoto: () => void;
  onAddTreatment: (treatment: AdminWorkerTreatmentOption) => void;
  onAdjustTreatmentDuration: (treatmentId: string, deltaMinutes: number) => void;
  onRemoveTreatment: (treatmentId: string) => void;
  onSubmit: (e: SubmitEvent) => void;
}

export function WorkerDetailForm(props: WorkerDetailFormProps) {
  return (
    <div class="min-h-0 rounded-2xl border border-stone-200/90 bg-white p-5 shadow-xs lg:col-span-8 lg:h-full lg:overflow-y-auto">
      <Show
        when={props.selectedId !== null}
        fallback={
          <div class="py-12 text-center">
            <p class="text-sm font-medium text-stone-700">
              Selecciona un empleado o crea uno nuevo
            </p>
          </div>
        }
      >
        <form class="space-y-6" onSubmit={(e) => props.onSubmit(e)}>
          <div class="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-4">
            <div>
              <h2 class="text-base font-semibold text-stone-900">
                {props.form.id === null ? "Nuevo empleado" : props.form.label}
              </h2>
              <Show when={props.form.id !== null}>
                <p class="mt-0.5 text-[11px] text-stone-500">
                  ID: {props.form.id} · Índice: #{props.form.index}
                </p>
              </Show>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <Show when={props.form.id !== null && !props.form.deleted}>
                <button
                  type="button"
                  onClick={() => {
                    if (props.form.id) props.onSendAppGuideToWorker(props.form.id);
                  }}
                  class="cursor-pointer rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100"
                >
                  Enviar guía app ✉
                </button>
              </Show>
              <Show when={props.form.index !== null && props.onManageHolidays}>
                <button
                  type="button"
                  onClick={() => {
                    const idx = props.form.index;
                    if (idx !== null) props.onManageHolidays?.(idx);
                  }}
                  class="cursor-pointer rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 transition hover:bg-stone-50"
                >
                  Gestionar vacaciones →
                </button>
              </Show>
              <Show when={props.form.id !== null && !props.form.deleted}>
                <button
                  type="button"
                  onClick={() => props.onRequestDelete()}
                  class="cursor-pointer rounded-xl border border-rose-200 bg-white px-3 py-1.5 text-xs font-medium text-rose-700 transition hover:bg-rose-50"
                >
                  Eliminar (baja)
                </button>
              </Show>
            </div>
          </div>

          <WorkerPhotoUploader
            photo={props.form.photo}
            label={props.form.label}
            fullName={props.form.fullName}
            apiBaseUrl={props.apiBaseUrl}
            error={props.photoError}
            onErrorChange={props.onPhotoErrorChange}
            onPhotoUploaded={props.onPhotoUploaded}
            onRemove={props.onRemovePhoto}
          />

          <WorkerBasicFields form={props.form} onFieldChange={props.onFieldChange} />

          <WorkerTreatmentsSection
            assignedTreatments={props.form.treatments}
            allTreatments={props.allTreatments}
            onAddTreatment={props.onAddTreatment}
            onAdjustDuration={props.onAdjustTreatmentDuration}
            onRemoveTreatment={props.onRemoveTreatment}
          />

          <Show when={props.formError}>
            {(err) => (
              <p
                role="alert"
                class="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
              >
                {err()}
              </p>
            )}
          </Show>

          <Show when={props.saveMessage}>
            {(msg) => (
              <p
                role="status"
                class="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800"
              >
                {msg()}
              </p>
            )}
          </Show>

          <div class="flex justify-end gap-2 border-t border-stone-200 pt-4">
            <button
              type="submit"
              disabled={props.saving}
              class="cursor-pointer rounded-xl bg-[#56ab29] px-5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#499322] disabled:opacity-50"
            >
              {props.saving
                ? "Guardando..."
                : props.form.id === null
                  ? "Crear empleado"
                  : "Guardar cambios"}
            </button>
          </div>
        </form>
      </Show>
    </div>
  );
}
