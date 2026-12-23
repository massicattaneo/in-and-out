import type { AdminApiClient } from "@in-and-out/api-client";
import { Show } from "solid-js";
import { AdminSaveBar } from "../components/shared/AdminSaveBar";
import { CatalogMasterDetailLayout } from "../components/shared/CatalogMasterDetailLayout";
import { createProductosState } from "./productos/createProductosState";
import { ProductCatalogSidebar } from "./productos/ProductCatalogSidebar";
import { ProductDetailHeader } from "./productos/ProductDetailHeader";
import {
  ProductEnglishFormSection,
  ProductSpanishFieldsSection,
  ProductSpanishMediaSection,
} from "./productos/ProductFormSections";

export interface ProductosPageProps {
  adminClient: AdminApiClient;
  apiBaseUrl: string;
}

export function ProductosPage(props: ProductosPageProps) {
  const state = createProductosState(() => props.adminClient);

  return (
    <CatalogMasterDetailLayout
      hasSelection={state.hasSelection()}
      onClearSelection={() => state.setSelectedId(null)}
      sidebar={
        <ProductCatalogSidebar
          search={state.filters.search()}
          onSearchChange={state.filters.setSearch}
          filterBrand={state.filters.filterBrand()}
          onFilterBrandChange={state.filters.setFilterBrand}
          filterOnlineOnly={state.filters.filterOnlineOnly()}
          onFilterOnlineOnlyChange={state.filters.setFilterOnlineOnly}
          brands={state.brands()}
          products={state.filters.filteredProducts()}
          selectedId={state.selectedId()}
          loading={state.loading()}
          loadError={state.loadError()}
          onRetryLoad={() => void state.loadProducts()}
          onStartNew={state.startNew}
          onSelectProduct={state.selectProduct}
        />
      }
      emptyState={
        <div class="flex h-full items-center justify-center p-8 text-sm text-stone-500">
          Selecciona un producto o crea uno nuevo.
        </div>
      }
      detail={
        <div class="mx-auto max-w-3xl p-4 md:p-6">
          <ProductDetailHeader
            isCreating={state.isCreating()}
            selectedProduct={state.selectedProduct()}
            locale={state.draft.locale()}
            onLocaleChange={state.draft.setLocale}
            hasEnglishContent={state.draft.hasEnglishContent()}
            confirmDelete={state.mutations.confirmDelete()}
            deleting={state.mutations.deleting()}
            onRequestDelete={() => state.mutations.setConfirmDelete(true)}
            onCancelDelete={() => state.mutations.setConfirmDelete(false)}
            onConfirmDelete={() => void state.mutations.handleDelete()}
          />

          <form
            id="admin-producto-form"
            onSubmit={(e) => void state.mutations.handleSave(e)}
            class="mt-5 space-y-5"
          >
            <Show
              when={state.draft.locale() === "es"}
              fallback={<ProductEnglishFormSection english={state.draft.english} />}
            >
              <ProductSpanishFieldsSection
                spanish={state.draft.spanish}
                brands={state.brands()}
                categories={state.categories()}
              />
              <ProductSpanishMediaSection
                spanish={state.draft.spanish}
                apiBaseUrl={props.apiBaseUrl}
              />
            </Show>
          </form>
        </div>
      }
      detailFooter={
        <AdminSaveBar
          formId="admin-producto-form"
          saving={state.mutations.saving()}
          disabled={!state.isDirty()}
          onReset={state.resetForm}
          label={state.isCreating() ? "Crear producto" : "Guardar cambios"}
          error={state.mutations.saveError()}
          success={state.mutations.saveSuccess()}
        />
      }
    />
  );
}
