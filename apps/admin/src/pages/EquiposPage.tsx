import type { AdminApiClient } from "@in-and-out/api-client";
import { AdminSaveBar } from "../components/shared/AdminSaveBar";
import { CatalogMasterDetailLayout } from "../components/shared/CatalogMasterDetailLayout";
import { createEquiposState } from "./equipos/createEquiposState";
import { EquipmentDetailHeader } from "./equipos/EquipmentDetailHeader";
import { EquipmentInstallationsSection } from "./equipos/EquipmentInstallationsSection";
import { EquipmentsSidebar } from "./equipos/EquipmentsSidebar";

export interface EquiposPageProps {
  adminClient: AdminApiClient;
}

export function EquiposPage(props: EquiposPageProps) {
  const state = createEquiposState(() => props.adminClient);

  return (
    <CatalogMasterDetailLayout
      hasSelection={state.hasSelection()}
      onClearSelection={state.clearSelection}
      sidebar={
        <EquipmentsSidebar
          search={state.search()}
          onSearchChange={state.setSearch}
          loading={state.loading()}
          loadError={state.loadError()}
          equipments={state.filteredEquipments()}
          selectedId={state.selectedId()}
          onStartNew={state.startNew}
          onSelectEquipment={state.selectEquipment}
          onRetryLoad={() => void state.loadEquipments()}
        />
      }
      emptyState={
        <div class="flex h-full items-center justify-center p-8 text-sm text-stone-500">
          Selecciona un equipo o crea uno nuevo.
        </div>
      }
      detail={
        <div class="mx-auto max-w-3xl p-4 md:p-6">
          <EquipmentDetailHeader
            isCreating={state.isCreating()}
            selectedEquipment={state.selectedEquipment()}
            confirmDelete={state.mutations.confirmDelete()}
            deleting={state.mutations.deleting()}
            onRequestDelete={() => state.mutations.setConfirmDelete(true)}
            onCancelDelete={() => state.mutations.setConfirmDelete(false)}
            onConfirmDelete={() => void state.mutations.handleDelete()}
          />

          <form
            id="admin-equipo-form"
            onSubmit={(e) => void state.mutations.handleSave(e)}
            class="mt-5 space-y-5"
          >
            <section class="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs">
              <label
                for="equipment-label"
                class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
              >
                Nombre del equipo *
              </label>
              <input
                id="equipment-label"
                type="text"
                required
                value={state.draft.label()}
                onInput={(e) => state.draft.setLabel(e.currentTarget.value)}
                placeholder="Ej. Indiba, Láser Diodo..."
                class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm text-stone-900 focus:border-[#56ab29] focus:bg-white focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none"
              />
            </section>

            <EquipmentInstallationsSection
              centers={state.centers()}
              availableCenters={state.availableCentersToAdd()}
              installations={state.draft.installations()}
              onAddCenter={state.draft.addCenterInstallation}
              onRemoveCenter={state.draft.removeCenterInstallation}
              onUpdateQuantity={state.draft.updateQuantity}
              onToggleRoom={state.draft.toggleRoom}
            />
          </form>
        </div>
      }
      detailFooter={
        <AdminSaveBar
          formId="admin-equipo-form"
          saving={state.mutations.saving()}
          disabled={!state.draft.isDirty()}
          onReset={state.resetForm}
          label={state.isCreating() ? "Crear equipo" : "Guardar cambios"}
          error={state.mutations.saveError()}
          success={state.mutations.saveSuccess()}
        />
      }
    />
  );
}
