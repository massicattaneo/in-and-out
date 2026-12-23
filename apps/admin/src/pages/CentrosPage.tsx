import type { AdminApiClient } from "@in-and-out/api-client";
import { Show } from "solid-js";
import { AdminSaveBar } from "../components/shared/AdminSaveBar";
import { CatalogMasterDetailLayout } from "../components/shared/CatalogMasterDetailLayout";
import { CenterDetailForm } from "./centros/CenterDetailForm";
import { CentersSidebar } from "./centros/CentersSidebar";
import { createCentrosState } from "./centros/createCentrosState";

export interface CentrosPageProps {
  adminClient: AdminApiClient;
}

export function CentrosPage(props: CentrosPageProps) {
  const state = createCentrosState(() => props.adminClient);

  return (
    <CatalogMasterDetailLayout
      hasSelection={Boolean(state.selectedCenter())}
      onClearSelection={state.clearSelection}
      sidebar={
        <CentersSidebar
          search={state.search()}
          onSearchChange={state.setSearch}
          loading={state.loading()}
          loadError={state.loadError()}
          centers={state.filteredCenters()}
          selectedId={state.selectedId()}
          onSelectCenter={state.selectCenter}
          onRetryLoad={() => void state.loadCenters()}
        />
      }
      emptyState={
        <div class="flex h-full items-center justify-center p-8 text-sm text-stone-500">
          Selecciona un centro para ver y editar su configuración.
        </div>
      }
      detail={
        <Show when={state.selectedCenter()}>
          {(center) => (
            <CenterDetailForm
              center={center()}
              label={state.fields.label()}
              address={state.fields.address()}
              phone={state.fields.phone()}
              mobile={state.fields.mobile()}
              color={state.fields.color()}
              rooms={state.fields.rooms()}
              newRoom={state.fields.newRoom()}
              onLabelChange={state.fields.setLabel}
              onAddressChange={state.fields.setAddress}
              onPhoneChange={state.fields.setPhone}
              onMobileChange={state.fields.setMobile}
              onColorChange={state.fields.setColor}
              onNewRoomChange={state.fields.setNewRoom}
              onAddRoom={state.form.addRoom}
              onRemoveRoom={state.form.removeRoom}
              onSubmit={(event) => void state.save.submit(event)}
            />
          )}
        </Show>
      }
      detailFooter={
        <Show when={state.selectedCenter()}>
          <AdminSaveBar
            formId="admin-centro-form"
            saving={state.save.saving()}
            disabled={!state.form.isDirty()}
            onReset={state.resetSelected}
            label="Guardar cambios"
            error={state.save.saveError()}
            success={state.save.saveSuccess()}
          />
        </Show>
      }
    />
  );
}
