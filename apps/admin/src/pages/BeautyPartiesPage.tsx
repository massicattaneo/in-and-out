import type { AdminApiClient } from "@in-and-out/api-client";
import { AdminSaveBar } from "../components/shared/AdminSaveBar";
import { CatalogMasterDetailLayout } from "../components/shared/CatalogMasterDetailLayout";
import { BeautyPartiesSidebar } from "./beautyParties/BeautyPartiesSidebar";
import { BeautyPartyDetailPanel } from "./beautyParties/BeautyPartyDetailPanel";
import { createBeautyPartiesState } from "./beautyParties/createBeautyPartiesState";

export interface BeautyPartiesPageProps {
  adminClient: AdminApiClient;
  apiBaseUrl: string;
}

export function BeautyPartiesPage(props: BeautyPartiesPageProps) {
  const state = createBeautyPartiesState(() => props.adminClient);

  return (
    <CatalogMasterDetailLayout
      hasSelection={state.collection.hasSelection()}
      onClearSelection={state.clearSelection}
      sidebar={
        <BeautyPartiesSidebar
          search={state.collection.search()}
          onSearchChange={state.collection.setSearch}
          loading={state.loader.loading()}
          loadError={state.loader.loadError()}
          items={state.collection.filteredItems()}
          selectedId={state.collection.selectedId()}
          onStartNew={state.startNew}
          onSelectItem={state.selectItem}
          onRetryLoad={() => void state.loader.loadBeautyParties()}
        />
      }
      emptyState={
        <div class="flex h-full items-center justify-center p-8 text-sm text-stone-500">
          Selecciona una Beauty Party o crea una nueva.
        </div>
      }
      detail={
        <BeautyPartyDetailPanel
          apiBaseUrl={props.apiBaseUrl}
          isCreating={state.collection.isCreating()}
          selectedItem={state.collection.selectedItem()}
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
          price={state.fields.price()}
          onPriceChange={state.fields.setPrice}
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
          formId="admin-beauty-party-form"
          saving={state.mutations.saving()}
          disabled={!state.isDirty()}
          onReset={state.resetForm}
          label={state.collection.isCreating() ? "Crear Beauty Party" : "Guardar cambios"}
          error={state.mutations.saveError()}
          success={state.mutations.saveSuccess()}
        />
      }
    />
  );
}
