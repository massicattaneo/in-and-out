import type { AdminApiClient } from "@in-and-out/api-client";
import { AdminSaveBar } from "../components/shared/AdminSaveBar";
import { CatalogMasterDetailLayout } from "../components/shared/CatalogMasterDetailLayout";
import { createNovedadesState } from "./novedades/createNovedadesState";
import { NovedadDetailPanel } from "./novedades/NovedadDetailPanel";
import { NovedadesSidebar } from "./novedades/NovedadesSidebar";

export interface NovedadesPageProps {
  adminClient: AdminApiClient;
  apiBaseUrl: string;
}

export function NovedadesPage(props: NovedadesPageProps) {
  const state = createNovedadesState(() => props.adminClient);

  return (
    <CatalogMasterDetailLayout
      hasSelection={state.hasSelection()}
      onClearSelection={state.clearSelection}
      sidebar={
        <NovedadesSidebar
          search={state.search()}
          onSearchChange={state.setSearch}
          loading={state.loader.loading()}
          loadError={state.loader.loadError()}
          items={state.filteredItems()}
          selectedId={state.selectedId()}
          onStartNew={state.startNew}
          onSelectItem={state.selectItem}
          onRetryLoad={() => void state.loader.loadNews()}
        />
      }
      emptyState={
        <div class="flex h-full items-center justify-center p-8 text-sm text-stone-500">
          Selecciona una novedad o publica una nueva.
        </div>
      }
      detail={
        <NovedadDetailPanel
          apiBaseUrl={props.apiBaseUrl}
          isCreating={state.isCreating()}
          selectedItem={state.selectedItem()}
          locale={state.fields.locale()}
          onLocaleChange={state.fields.setLocale}
          hasEnglishContent={state.fields.hasEnglishContent()}
          confirmDelete={state.mutations.confirmDelete()}
          deleting={state.mutations.deleting()}
          onRequestDelete={() => state.mutations.setConfirmDelete(true)}
          onCancelDelete={() => state.mutations.setConfirmDelete(false)}
          onConfirmDelete={() => void state.mutations.handleDelete()}
          onSubmit={(e) => void state.mutations.handleSave(e)}
          title={state.fields.title()}
          onTitleChange={state.fields.setTitle}
          dateStr={state.fields.dateStr()}
          onDateStrChange={state.fields.setDateStr}
          description={state.fields.description()}
          onDescriptionChange={state.fields.setDescription}
          photo={state.fields.photo()}
          onPhotoChange={state.fields.setPhoto}
          enTitle={state.fields.enTitle()}
          onEnTitleChange={state.fields.setEnTitle}
          enDescription={state.fields.enDescription()}
          onEnDescriptionChange={state.fields.setEnDescription}
        />
      }
      detailFooter={
        <AdminSaveBar
          formId="admin-novedad-form"
          saving={state.mutations.saving()}
          disabled={!state.isDirty()}
          onReset={state.resetForm}
          label={state.isCreating() ? "Crear novedad" : "Guardar cambios"}
          error={state.mutations.saveError()}
          success={state.mutations.saveSuccess()}
        />
      }
    />
  );
}
