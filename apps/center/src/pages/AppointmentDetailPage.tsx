import type { DesktopApiClient } from "@in-and-out/api-client";
import { Show } from "solid-js";
import { ClientSearchRail } from "./ClientSearchRail";
import { MiniCalendar } from "./MiniCalendar";
import { AppointmentEditorForm } from "./appointmentDetail/AppointmentEditorForm";
import { AppointmentSchedulePreview } from "./appointmentDetail/AppointmentSchedulePreview";
import { AppointmentTreatmentsFinder } from "./appointmentDetail/AppointmentTreatmentsFinder";
import { createAppointmentEditorState } from "./appointmentDetail/createAppointmentEditorState";

export interface AppointmentDetailPageProps {
  desktopClient: DesktopApiClient;
}

export function AppointmentDetailPage(props: AppointmentDetailPageProps) {
  const editor = createAppointmentEditorState(() => props.desktopClient);

  return (
    <div class="flex h-full min-h-0 flex-col md:flex-row">
      <ClientSearchRail
        desktopClient={props.desktopClient}
        selectedClientId={editor.selection()?.clientId || null}
        onClientSelect={editor.selectClient}
        topSlot={<MiniCalendar selectedDate={editor.bookDate()} onSelectDate={editor.changeDate} />}
      />

      <div class="flex min-h-0 min-w-0 flex-1 flex-col gap-2.5 overflow-y-auto p-3 lg:flex-row lg:overflow-hidden">
        <Show
          when={!editor.loading() && editor.selection() && editor.daySchedule()}
          fallback={
            <div class="flex flex-1 items-center justify-center rounded-xl border border-stone-200 bg-white p-6 text-sm text-stone-500">
              <Show when={editor.loadError()} fallback={"Cargando editor de cita..."}>
                {(err) => <span class="text-rose-700">{err()}</span>}
              </Show>
            </div>
          }
        >
          <AppointmentEditorForm
            booking={editor.selection()!}
            daySchedule={editor.daySchedule()!}
            worker={editor.worker()}
            bookDate={editor.bookDate()}
            isNew={editor.isNew()}
            canEdit={editor.canEdit()}
            canSendEmail={editor.canSendEmail()}
            sendConfirmationEmail={editor.sendConfirmationEmail()}
            estimatedHours={editor.estimatedHours()}
            totalEur={editor.totalEur()}
            saving={editor.saving()}
            saveError={editor.saveError()}
            onClearClient={editor.clearClient}
            onToggleBlocked={editor.toggleBlocked}
            onAdjustDuration={editor.adjustDuration}
            onApplyEstimatedDuration={editor.applyEstimatedDuration}
            onRemoveTreatmentAt={editor.removeTreatmentAt}
            onUpdateClientNotes={editor.updateClientNotes}
            onUpdateInternalNotes={editor.updateInternalNotes}
            onToggleSendConfirmationEmail={editor.setSendConfirmationEmail}
            onSave={() => void editor.saveBooking()}
            onCancel={editor.cancelBooking}
          />

          <AppointmentTreatmentsFinder
            query={editor.treatmentSearch()}
            treatments={editor.filteredTreatments()}
            daySchedule={editor.daySchedule()!}
            onQueryChange={editor.setTreatmentSearch}
            onAddTreatment={editor.addTreatment}
          />

          <AppointmentSchedulePreview
            daySchedule={editor.daySchedule()!}
            worker={editor.worker()}
            bookDate={editor.bookDate()}
            booking={editor.selection()!}
            onSelectRange={editor.selectRange}
          />
        </Show>
      </div>
    </div>
  );
}
