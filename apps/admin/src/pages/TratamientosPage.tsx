import type { AdminApiClient } from "@in-and-out/api-client";
import { Show } from "solid-js";
import { AdminSaveBar } from "../components/shared/AdminSaveBar";
import { CatalogMasterDetailLayout } from "../components/shared/CatalogMasterDetailLayout";
import { MediaImageUploader } from "../components/shared/MediaImageUploader";
import { RichTextEditor } from "../components/shared/RichTextEditor";
import { createTratamientosEditorState } from "./tratamientos/createTratamientosEditorState";
import { TratamientosSidebar } from "./tratamientos/TratamientosSidebar";
import { TreatmentCoreFieldsSection } from "./tratamientos/TreatmentCoreFieldsSection";
import { TreatmentDetailHeader } from "./tratamientos/TreatmentDetailHeader";
import { TreatmentEnglishSection } from "./tratamientos/TreatmentEnglishSection";
import { TreatmentEquipmentsSection } from "./tratamientos/TreatmentEquipmentsSection";

export interface TratamientosPageProps {
  adminClient: AdminApiClient;
  apiBaseUrl: string;
}

export function TratamientosPage(props: TratamientosPageProps) {
  const state = createTratamientosEditorState(() => props.adminClient);

  return (
    <CatalogMasterDetailLayout
      hasSelection={state.hasSelection()}
      onClearSelection={() => state.setSelectedId(null)}
      sidebar={
        <TratamientosSidebar
          treatments={state.filteredTreatments()}
          types={state.types()}
          selectedId={state.selectedId()}
          search={state.search()}
          filterType={state.filterType()}
          filterOnlineOnly={state.filterOnlineOnly()}
          loading={state.loading()}
          loadError={state.loadError()}
          onStartNew={() => state.startNew()}
          onSearchChange={(value) => state.setSearch(value)}
          onFilterTypeChange={(value) => state.setFilterType(value)}
          onFilterOnlineOnlyChange={(checked) => state.setFilterOnlineOnly(checked)}
          onRetryLoad={() => void state.reloadCatalog()}
          onSelectTreatment={(treatment) => state.selectTreatment(treatment)}
        />
      }
      emptyState={
        <div class="flex h-full items-center justify-center p-8 text-sm text-stone-500">
          Selecciona un tratamiento o crea uno nuevo.
        </div>
      }
      detail={
        <div class="mx-auto max-w-3xl p-4 md:p-6">
          <TreatmentDetailHeader
            isCreating={state.isCreating()}
            selectedTreatment={state.selectedTreatment()}
            locale={state.form.locale()}
            hasEnglishContent={state.form.hasEnglishContent()}
            confirmDelete={state.confirmDelete()}
            deleting={state.deleting()}
            onLocaleChange={(locale) => state.form.setLocale(locale)}
            onRequestDelete={() => state.setConfirmDelete(true)}
            onCancelDelete={() => state.setConfirmDelete(false)}
            onConfirmDelete={() => void state.handleDelete()}
          />

          <form
            id="admin-tratamiento-form"
            onSubmit={(e) => void state.handleSave(e)}
            class="mt-5 space-y-5"
          >
            <Show
              when={state.form.locale() === "es"}
              fallback={
                <TreatmentEnglishSection
                  enType={state.form.enType()}
                  enTitle={state.form.enTitle()}
                  enDescription={state.form.enDescription()}
                  onEnTypeChange={(value) => state.form.setEnType(value)}
                  onEnTitleChange={(value) => state.form.setEnTitle(value)}
                  onEnDescriptionChange={(value) => state.form.setEnDescription(value)}
                />
              }
            >
              <TreatmentCoreFieldsSection
                types={state.types()}
                type={state.form.type()}
                title={state.form.title()}
                price={state.form.price()}
                averageDuration={state.form.averageDuration()}
                position={state.form.position()}
                active={state.form.active()}
                canBookOnline={state.form.canBookOnline()}
                needRoom={state.form.needRoom()}
                onTypeChange={(value) => state.form.setType(value)}
                onTitleChange={(value) => state.form.setTitle(value)}
                onPriceChange={(value) => state.form.setPrice(value)}
                onAverageDurationChange={(value) => state.form.setAverageDuration(value)}
                onPositionChange={(value) => state.form.setPosition(value)}
                onActiveChange={(checked) => state.form.setActive(checked)}
                onCanBookOnlineChange={(checked) => state.form.setCanBookOnline(checked)}
                onNeedRoomChange={(checked) => state.form.setNeedRoom(checked)}
              />

              <TreatmentEquipmentsSection
                equipments={state.equipments()}
                selectedEquipments={state.form.selectedEquipments()}
                onToggleEquipment={(eqId) => state.form.toggleEquipment(eqId)}
              />

              <section class="space-y-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs">
                <RichTextEditor
                  id="trt-description"
                  label="Descripción"
                  value={state.form.description()}
                  onChange={(value) => state.form.setDescription(value)}
                />

                <MediaImageUploader
                  label="Foto del tratamiento"
                  folder="treatments"
                  value={state.form.photo()}
                  apiBaseUrl={props.apiBaseUrl}
                  onChange={(value) => state.form.setPhoto(value)}
                />
              </section>
            </Show>
          </form>
        </div>
      }
      detailFooter={
        <AdminSaveBar
          formId="admin-tratamiento-form"
          saving={state.saving()}
          disabled={!state.form.isDirty()}
          onReset={() => state.hydrateForm(state.isCreating() ? null : state.selectedTreatment())}
          label={state.isCreating() ? "Crear tratamiento" : "Guardar cambios"}
          error={state.saveError()}
          success={state.saveSuccess()}
        />
      }
    />
  );
}
