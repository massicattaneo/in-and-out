import type { AdminApiClient } from "@in-and-out/api-client";
import { Show } from "solid-js";
import { AdminSaveBar } from "../components/shared/AdminSaveBar";
import { CatalogMasterDetailLayout } from "../components/shared/CatalogMasterDetailLayout";
import { RichTextEditor } from "../components/shared/RichTextEditor";
import { BonosSidebar } from "./bonos/BonosSidebar";
import { BonusCoreFieldsSection } from "./bonos/BonusCoreFieldsSection";
import { BonusDetailHeader } from "./bonos/BonusDetailHeader";
import { BonusTreatmentsSection } from "./bonos/BonusTreatmentsSection";
import { createBonosEditorState } from "./bonos/createBonosEditorState";

export interface BonosPageProps {
  adminClient: AdminApiClient;
}

export function BonosPage(props: BonosPageProps) {
  const state = createBonosEditorState(() => props.adminClient);
  const nowMs = Date.now();

  return (
    <CatalogMasterDetailLayout
      hasSelection={state.hasSelection()}
      onClearSelection={() => state.setSelectedId(null)}
      sidebar={
        <BonosSidebar
          bonuses={state.filteredBonuses()}
          selectedId={state.selectedId()}
          search={state.search()}
          loading={state.loading()}
          loadError={state.loadError()}
          nowMs={nowMs}
          onStartNew={() => state.startNew()}
          onSearchChange={(value) => state.setSearch(value)}
          onRetryLoad={() => void state.reloadCatalog()}
          onSelectBonus={(bonus) => state.selectBonus(bonus)}
        />
      }
      emptyState={
        <div class="flex h-full items-center justify-center p-8 text-sm text-stone-500">
          Selecciona un bono o crea uno nuevo.
        </div>
      }
      detail={
        <div class="mx-auto max-w-3xl p-4 md:p-6">
          <BonusDetailHeader
            isCreating={state.isCreating()}
            selectedBonus={state.selectedBonus()}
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
            id="admin-bono-form"
            onSubmit={(e) => void state.handleSave(e)}
            class="mt-5 space-y-5"
          >
            <Show
              when={state.form.locale() === "es"}
              fallback={
                <section class="space-y-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs">
                  <div>
                    <label
                      for="bonus-en-title"
                      class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
                    >
                      Title (EN)
                    </label>
                    <input
                      id="bonus-en-title"
                      type="text"
                      value={state.form.enTitle()}
                      onInput={(e) => state.form.setEnTitle(e.currentTarget.value)}
                      class="mt-1.5 w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-sm text-stone-900 focus:border-[#56ab29] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <RichTextEditor
                    id="bonus-en-description"
                    label="Description (EN)"
                    value={state.form.enDescription()}
                    onChange={(value) => state.form.setEnDescription(value)}
                  />
                </section>
              }
            >
              <BonusCoreFieldsSection
                title={state.form.title()}
                fromDate={state.form.fromDate()}
                toDate={state.form.toDate()}
                price={state.form.price()}
                credit={state.form.credit()}
                position={state.form.position()}
                onTitleChange={(value) => state.form.setTitle(value)}
                onFromDateChange={(value) => state.form.setFromDate(value)}
                onToDateChange={(value) => state.form.setToDate(value)}
                onPriceChange={(value) => state.form.setPrice(value)}
                onCreditChange={(value) => state.form.setCredit(value)}
                onPositionChange={(value) => state.form.setPosition(value)}
              />

              <BonusTreatmentsSection
                treatments={state.treatments()}
                includedTreatments={state.form.includedTreatments()}
                filteredTreatmentOptions={state.form.filteredTreatmentOptions()}
                treatmentSearch={state.form.treatmentSearch()}
                realTotalPrice={state.form.realTotalPrice()}
                onTreatmentSearchChange={(value) => state.form.setTreatmentSearch(value)}
                onAddTreatment={(id) => state.form.addTreatment(id)}
                onUpdateTreatmentQty={(id, delta) => state.form.updateTreatmentQty(id, delta)}
                onRemoveTreatment={(id) => state.form.removeTreatment(id)}
              />

              <section class="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs">
                <RichTextEditor
                  id="bonus-description"
                  label="Descripción"
                  value={state.form.description()}
                  onChange={(value) => state.form.setDescription(value)}
                />
              </section>
            </Show>
          </form>
        </div>
      }
      detailFooter={
        <AdminSaveBar
          formId="admin-bono-form"
          saving={state.saving()}
          disabled={!state.form.isDirty()}
          onReset={() => state.hydrateForm(state.isCreating() ? null : state.selectedBonus())}
          label={state.isCreating() ? "Crear bono" : "Guardar cambios"}
          error={state.saveError()}
          success={state.saveSuccess()}
        />
      }
    />
  );
}
