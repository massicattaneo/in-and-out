import type { AdminApiClient } from "@in-and-out/api-client";
import { AdminSaveBar } from "../components/shared/AdminSaveBar";
import { CatalogMasterDetailLayout } from "../components/shared/CatalogMasterDetailLayout";
import { CitaRapidaDetailPanel } from "./citasRapidas/CitaRapidaDetailPanel";
import { CitasRapidasSidebar } from "./citasRapidas/CitasRapidasSidebar";
import { createCitasRapidasState } from "./citasRapidas/createCitasRapidasState";

export interface CitasRapidasPageProps {
  adminClient: AdminApiClient;
}

export function CitasRapidasPage(props: CitasRapidasPageProps) {
  const state = createCitasRapidasState(() => props.adminClient);

  return (
    <CatalogMasterDetailLayout
      hasSelection={state.hasSelection()}
      onClearSelection={state.clearSelection}
      sidebar={
        <CitasRapidasSidebar
          search={state.search()}
          onSearchChange={state.setSearch}
          loading={state.loading()}
          loadError={state.loadError()}
          items={state.filteredItems()}
          selectedId={state.selectedId()}
          onStartNew={state.startNew}
          onSelectItem={state.selectCita}
          onRetryLoad={() => void state.loadCitasRapidas()}
        />
      }
      emptyState={
        <div class="flex h-full items-center justify-center p-8 text-sm text-stone-500">
          Selecciona una cita rápida o crea una nueva plantilla.
        </div>
      }
      detail={
        <CitaRapidaDetailPanel
          isCreating={state.isCreating()}
          selectedCita={state.selectedCita()}
          summary={state.fields.summary()}
          duration={state.fields.duration()}
          treatments={state.treatments()}
          selectedTreatments={state.fields.selectedTreatments()}
          treatmentSearch={state.fields.treatmentSearch()}
          filteredTreatmentOptions={state.filteredTreatmentOptions()}
          confirmDelete={state.status.confirmDelete()}
          deleting={state.status.deleting()}
          onSummaryChange={state.fields.setSummary}
          onDurationChange={state.fields.setDuration}
          onTreatmentSearchChange={state.fields.setTreatmentSearch}
          onAddTreatment={state.form.addTreatment}
          onRemoveTreatment={state.form.removeTreatment}
          onRequestDelete={() => state.status.setConfirmDelete(true)}
          onCancelDelete={() => state.status.setConfirmDelete(false)}
          onConfirmDelete={() => void state.handleDelete()}
          onSubmit={(event) => void state.handleSave(event)}
        />
      }
      detailFooter={
        <AdminSaveBar
          formId="admin-cita-rapida-form"
          saving={state.status.saving()}
          disabled={!state.form.isDirty()}
          onReset={state.resetForm}
          label={state.isCreating() ? "Crear cita rápida" : "Guardar cambios"}
          error={state.status.saveError()}
          success={state.status.saveSuccess()}
        />
      }
    />
  );
}
