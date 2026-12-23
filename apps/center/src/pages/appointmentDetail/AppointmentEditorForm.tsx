import {
  formatEur,
  type DesktopBookingEvent,
  type DesktopBookingsDayResponse,
} from "@in-and-out/domain";
import { createEffect, For, Show } from "solid-js";
import { formatDurationSpanish } from "../appointmentUtils";
import { formatLongSpanishDate, getMadridDateTimeParts } from "../cashDateUtils";
import { formatClientPhone } from "../ClientSearchRail";

export interface AppointmentEditorFormProps {
  booking: DesktopBookingEvent;
  daySchedule: DesktopBookingsDayResponse;
  worker: DesktopBookingsDayResponse["workers"][number] | null;
  bookDate: string;
  isNew: boolean;
  canEdit: boolean;
  canSendEmail: boolean;
  sendConfirmationEmail: boolean;
  estimatedHours: number;
  totalEur: number;
  saving: boolean;
  saveError: string | null;
  onClearClient: () => void;
  onToggleBlocked: (checked: boolean) => void;
  onAdjustDuration: (deltaHours: number) => void;
  onApplyEstimatedDuration: () => void;
  onRemoveTreatmentAt: (index: number) => void;
  onUpdateClientNotes: (value: string) => void;
  onUpdateInternalNotes: (value: string) => void;
  onToggleSendConfirmationEmail: (checked: boolean) => void;
  onSave: () => void;
  onCancel: () => void;
}

function AppointmentContactSection(props: {
  booking: DesktopBookingEvent;
  clientFullName: string;
  canEdit: boolean;
  onClearClient: () => void;
}) {
  return (
    <div>
      <div class="text-[11px] font-semibold tracking-wider text-stone-500 uppercase">CONTACTO:</div>
      <div class="mt-1 flex items-center gap-1.5">
        <Show when={props.booking.clientId || props.clientFullName}>
          <button
            type="button"
            aria-label="Quitar contacto"
            disabled={!props.canEdit}
            onClick={() => props.onClearClient()}
            class="flex h-6 w-6 cursor-pointer items-center justify-center rounded text-stone-500 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-40"
          >
            ✕
          </button>
        </Show>
        <span class="text-base font-semibold text-stone-900 capitalize">
          {props.clientFullName ? props.clientFullName.toLowerCase() : "Sin contacto"}
        </span>
      </div>
      <Show when={props.booking.clientEmail || props.booking.clientTel}>
        <div class="mt-0.5 text-[12px] text-stone-600">
          {(props.booking.clientEmail || props.booking.email).toLowerCase()}
          {props.booking.clientTel ? ` (${formatClientPhone(props.booking.clientTel)})` : ""}
        </div>
      </Show>
    </div>
  );
}

function AppointmentScheduleSection(props: {
  booking: DesktopBookingEvent;
  workerLabel: string;
  onAdjustDuration: (deltaHours: number) => void;
}) {
  const startStr = () => getMadridDateTimeParts(props.booking.start).timeStr;
  const endStr = () => getMadridDateTimeParts(props.booking.end).timeStr;

  return (
    <div>
      <div class="text-[11px] font-semibold tracking-wider text-stone-500 uppercase">HORARIO:</div>
      <div class="mt-1 flex items-center gap-2">
        <span class="text-sm font-semibold text-stone-900 tabular-nums">
          {startStr()} - {endStr()}
        </span>
        <button
          type="button"
          aria-label="Reducir duración 15 minutos"
          onClick={() => props.onAdjustDuration(-0.25)}
          class="flex h-6 w-6 cursor-pointer items-center justify-center rounded border border-stone-300 bg-white text-sm font-bold text-stone-700 hover:bg-stone-100"
        >
          -
        </button>
        <button
          type="button"
          aria-label="Aumentar duración 15 minutos"
          onClick={() => props.onAdjustDuration(0.25)}
          class="flex h-6 w-6 cursor-pointer items-center justify-center rounded border border-stone-300 bg-white text-sm font-bold text-stone-700 hover:bg-stone-100"
        >
          +
        </button>
      </div>
      <div class="mt-1.5">
        <span
          class={`inline-flex items-center rounded-full border border-stone-900 px-2.5 py-0.5 text-[11px] font-medium process-color-${props.booking.resolvedProcessId}`}
        >
          {props.workerLabel}
        </span>
      </div>
    </div>
  );
}

function AppointmentTreatmentsSection(props: {
  booking: DesktopBookingEvent;
  treatmentsCatalog: DesktopBookingsDayResponse["treatments"];
  canEdit: boolean;
  estimatedHours: number;
  totalEur: number;
  onRemoveTreatmentAt: (index: number) => void;
  onApplyEstimatedDuration: () => void;
}) {
  return (
    <Show when={props.booking.treatments.length > 0}>
      <div class="space-y-1.5">
        <div class="text-[11px] font-semibold tracking-wider text-stone-500 uppercase">
          TRATAMIENTOS:
        </div>
        <ul class="max-h-36 space-y-1 overflow-y-auto">
          <For each={props.booking.treatments}>
            {(treatmentId, index) => {
              const treatment = props.treatmentsCatalog.find((entry) => entry.id === treatmentId);
              return (
                <li class="flex items-center gap-1.5 text-xs">
                  <button
                    type="button"
                    aria-label={`Eliminar tratamiento ${treatment?.title ?? treatmentId}`}
                    disabled={!props.canEdit}
                    onClick={() => props.onRemoveTreatmentAt(index())}
                    class="flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded text-stone-500 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-40"
                  >
                    ✕
                  </button>
                  <span class="truncate">
                    {treatment ? `${treatment.type}: ${treatment.title}` : treatmentId}
                  </span>
                </li>
              );
            }}
          </For>
        </ul>

        <Show
          when={
            props.estimatedHours > 0 &&
            Math.abs(props.estimatedHours - props.booking.duration) > 1e-4
          }
        >
          <div class="flex items-center gap-2 text-xs text-stone-700">
            <span>Duracion estimada: {formatDurationSpanish(props.estimatedHours)}</span>
            <button
              type="button"
              disabled={!props.canEdit}
              onClick={() => props.onApplyEstimatedDuration()}
              class="cursor-pointer rounded bg-stone-200 px-2 py-0.5 text-[10px] font-semibold text-stone-900 hover:bg-stone-300 disabled:opacity-50"
            >
              APLICA
            </button>
          </div>
        </Show>

        <div class="text-sm font-semibold text-stone-900 tabular-nums">
          TOTAL: {formatEur(props.totalEur)}
        </div>
      </div>
      <hr class="border-stone-200" />
    </Show>
  );
}

export function AppointmentEditorForm(props: AppointmentEditorFormProps) {
  let internalNotesRef: HTMLTextAreaElement | undefined;
  let lastAutoFocusedKey: string | null = null;

  createEffect(() => {
    if (!props.canEdit) return;
    const focusKey = `${props.booking.id}:${props.bookDate}`;
    if (lastAutoFocusedKey === focusKey) return;
    lastAutoFocusedKey = focusKey;
    queueMicrotask(() => {
      internalNotesRef?.focus();
    });
  });

  const clientFullName = () =>
    [props.booking.clientName, props.booking.clientSurname].filter(Boolean).join(" ").trim();
  const workerLabel = () => props.worker?.label ?? props.booking.workerId;

  return (
    <section
      aria-label="Formulario de cita"
      class="flex min-h-0 w-full shrink-0 flex-col overflow-y-auto rounded-xl border border-stone-200/80 bg-white p-3.5 shadow-xs lg:w-[340px]"
    >
      <div class="space-y-2.5 text-xs text-stone-800">
        <AppointmentContactSection
          booking={props.booking}
          clientFullName={clientFullName()}
          canEdit={props.canEdit}
          onClearClient={props.onClearClient}
        />

        <hr class="border-stone-200" />

        <div>
          <div class="text-[11px] font-semibold tracking-wider text-stone-500 uppercase">
            FECHA:
          </div>
          <div class="mt-0.5 text-sm font-medium text-stone-900 capitalize">
            {formatLongSpanishDate(props.bookDate)}
          </div>
        </div>

        <hr class="border-stone-200" />

        <label class="flex cursor-pointer items-center gap-2 text-xs text-stone-800 select-none">
          <input
            type="checkbox"
            checked={Boolean(props.booking.blockedWith)}
            onChange={(event) => props.onToggleBlocked(event.currentTarget.checked)}
            class="h-3.5 w-3.5 cursor-pointer accent-[#56ab29]"
          />
          <span>
            {props.booking.blockedWith ? `Cita bloqueada con ${workerLabel()}` : "Cita libre"}
          </span>
        </label>

        <hr class="border-stone-200" />

        <AppointmentScheduleSection
          booking={props.booking}
          workerLabel={workerLabel()}
          onAdjustDuration={props.onAdjustDuration}
        />

        <hr class="border-stone-200" />

        <AppointmentTreatmentsSection
          booking={props.booking}
          treatmentsCatalog={props.daySchedule.treatments}
          canEdit={props.canEdit}
          estimatedHours={props.estimatedHours}
          totalEur={props.totalEur}
          onRemoveTreatmentAt={props.onRemoveTreatmentAt}
          onApplyEstimatedDuration={props.onApplyEstimatedDuration}
        />

        <Show when={props.booking.clientId || clientFullName()}>
          <div>
            <label for="citas-client-notes" class="block text-[11px] font-medium text-stone-600">
              Notas para el cliente ...
            </label>
            <textarea
              id="citas-client-notes"
              rows={2}
              value={props.booking.label}
              onInput={(event) => props.onUpdateClientNotes(event.currentTarget.value)}
              class="mt-1 w-full rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs focus:border-[#56ab29] focus:outline-none"
            />
          </div>
        </Show>

        <div>
          <label for="citas-internal-notes" class="block text-[11px] font-medium text-stone-600">
            Notas internas ...
          </label>
          <textarea
            ref={internalNotesRef}
            id="citas-internal-notes"
            rows={2}
            value={props.booking.summary}
            onFocus={(event) => event.currentTarget.select()}
            onInput={(event) => props.onUpdateInternalNotes(event.currentTarget.value)}
            class="mt-1 w-full rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs focus:border-[#56ab29] focus:outline-none"
          />
        </div>

        <Show when={props.isNew}>
          <label
            title="Selecionando esta opcion se enviarà un correo al cliente AHORA con los datos de la cita. El recordatorio es automatico para todos y no depende de esta casilla"
            class={`flex items-center gap-2 text-xs select-none ${
              props.canSendEmail ? "cursor-pointer text-stone-800" : "text-stone-400"
            }`}
          >
            <input
              type="checkbox"
              disabled={!props.canSendEmail}
              checked={props.sendConfirmationEmail}
              onChange={(event) => props.onToggleSendConfirmationEmail(event.currentTarget.checked)}
              class="h-3.5 w-3.5 accent-[#56ab29]"
            />
            <span>Enviar correo de confirmación</span>
          </label>
        </Show>

        <Show when={props.saveError}>
          {(err) => (
            <p
              role="alert"
              class="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-medium text-rose-800"
            >
              {err()}
            </p>
          )}
        </Show>

        <div class="flex items-center gap-2 pt-1">
          <button
            type="button"
            disabled={!props.canEdit || props.saving}
            title="Guardar cita (Enter)"
            onClick={() => props.onSave()}
            class="cursor-pointer rounded-lg bg-[#56ab29] px-3.5 py-2 text-xs font-semibold tracking-wide text-white uppercase hover:bg-[#499322] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {props.saving ? "Guardando..." : "GUARDAR CITA"}
          </button>
          <button
            type="button"
            disabled={props.saving}
            title="Anular (Esc)"
            onClick={() => props.onCancel()}
            class="cursor-pointer rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-xs font-medium text-stone-700 uppercase hover:bg-stone-50"
          >
            ANULAR
          </button>
        </div>
      </div>
    </section>
  );
}
