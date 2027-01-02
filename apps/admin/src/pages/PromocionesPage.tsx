import type { AdminApiClient } from "@in-and-out/api-client";
import { AdminSaveBar } from "../components/shared/AdminSaveBar";
import { CatalogMasterDetailLayout } from "../components/shared/CatalogMasterDetailLayout";
import { createPromocionesState } from "./promociones/createPromocionesState";
import { PromocionesSidebar } from "./promociones/PromocionesSidebar";
import { PromotionDetailPanel } from "./promociones/PromotionDetailPanel";

export interface PromocionesPageProps {
  adminClient: AdminApiClient;
  apiBaseUrl: string;
}

export function PromocionesPage(props: PromocionesPageProps) {
  const state = createPromocionesState(() => props.adminClient);

  return (
    <CatalogMasterDetailLayout
      hasSelection={state.hasSelection()}
      onClearSelection={() => state.setSelectedId(null)}
      sidebar={
        <PromocionesSidebar
          search={state.search()}
          onSearchChange={state.setSearch}
          statusFilter={state.statusFilter()}
          onStatusFilterChange={state.setStatusFilter}
          loading={state.loader.loading()}
          loadError={state.loader.loadError()}
          onRetryLoad={() => void state.loader.loadPromotions()}
          promotions={state.filteredPromotions()}
          selectedId={state.selectedId()}
          nowMs={state.nowMs}
          onStartNew={state.startNew}
          onSelectPromo={state.selectPromo}
        />
      }
      emptyState={
        <div class="flex h-full items-center justify-center p-8 text-sm text-stone-500">
          Selecciona una promoción o crea una nueva.
        </div>
      }
      detail={
        <PromotionDetailPanel
          apiBaseUrl={props.apiBaseUrl}
          isCreating={state.isCreating()}
          selectedPromo={state.selectedPromo()}
          locale={state.draft.text.locale()}
          onLocaleChange={state.draft.text.setLocale}
          hasEnglishContent={state.draft.text.hasEnglishContent()}
          confirmDelete={state.mutations.confirmDelete()}
          deleting={state.mutations.deleting()}
          onRequestDelete={() => state.mutations.setConfirmDelete(true)}
          onCancelDelete={() => state.mutations.setConfirmDelete(false)}
          onConfirmDelete={() => void state.mutations.handleDelete()}
          onSubmit={(e) => void state.mutations.handleSave(e)}
          title={state.draft.text.title()}
          onTitleChange={state.draft.text.setTitle}
          fromDate={state.draft.text.fromDate()}
          onFromDateChange={state.draft.text.setFromDate}
          toDate={state.draft.text.toDate()}
          onToDateChange={state.draft.text.setToDate}
          description={state.draft.text.description()}
          onDescriptionChange={state.draft.text.setDescription}
          photo={state.draft.text.photo()}
          onPhotoChange={state.draft.text.setPhoto}
          enTitle={state.draft.text.enTitle()}
          onEnTitleChange={state.draft.text.setEnTitle}
          enDescription={state.draft.text.enDescription()}
          onEnDescriptionChange={state.draft.text.setEnDescription}
          operator={state.draft.discount.operator()}
          onOperatorChange={state.draft.discount.handleOperatorChange}
          targetSearch={state.draft.discount.targetSearch()}
          onTargetSearchChange={state.draft.discount.setTargetSearch}
          filteredTargetOptions={state.filteredTargetOptions()}
          targets={state.targets()}
          discounts={state.draft.discount.discounts()}
          estimatedDiscount={state.estimatedDiscount()}
          onAddTarget={state.draft.discount.addDiscountTarget}
          onUpdateMultiplier={state.draft.discount.updateDiscountMultiplier}
          onUpdatePrice={state.draft.discount.updateDiscountPrice}
          onUpdateQty={state.draft.discount.updateDiscountQty}
          onRemoveDiscount={state.draft.discount.removeDiscount}
        />
      }
      detailFooter={
        <AdminSaveBar
          formId="admin-promocion-form"
          saving={state.mutations.saving()}
          disabled={!state.isDirty()}
          onReset={state.resetForm}
          label={state.isCreating() ? "Crear promoción" : "Guardar cambios"}
          error={state.mutations.saveError()}
          success={state.mutations.saveSuccess()}
        />
      }
    />
  );
}
