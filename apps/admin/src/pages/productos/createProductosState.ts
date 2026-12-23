import type { AdminApiClient } from "@in-and-out/api-client";
import type { AdminProductDetail, CreateAdminProductInput } from "@in-and-out/domain";
import { createMemo, createSignal, onMount, type Accessor } from "solid-js";
import { createDirtyTracker } from "../../components/shared/AdminSaveBar";
import { createProductDraft, type ProductDraft } from "./productDraft";

const NEW_PRODUCT_ID = "__new__";

interface ProductFilterCriteria {
  query: string;
  brand: string;
  onlineOnly: boolean;
}

function compareProducts(left: AdminProductDetail, right: AdminProductDetail): number {
  return `${left.brand} ${left.title}`.localeCompare(`${right.brand} ${right.title}`, "es");
}

function sortProducts(list: AdminProductDetail[]): AdminProductDetail[] {
  return [...list].sort(compareProducts);
}

function appendUniqueSorted(list: string[], value: string): string[] {
  if (list.includes(value)) return list;
  return [...list, value].sort((a, b) => a.localeCompare(b, "es"));
}

function matchesProductFilters(
  product: AdminProductDetail,
  criteria: ProductFilterCriteria,
): boolean {
  if (criteria.brand && product.brand !== criteria.brand) return false;
  if (criteria.onlineOnly && !product.online) return false;
  if (!criteria.query) return true;
  return (
    product.title.toLowerCase().includes(criteria.query) ||
    product.brand.toLowerCase().includes(criteria.query) ||
    product.category.toLowerCase().includes(criteria.query) ||
    product.id.toLowerCase().includes(criteria.query)
  );
}

function formatProductError(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

function resolveProductAfterReload(
  products: AdminProductDetail[],
  currentId: string | null,
): AdminProductDetail | null | undefined {
  if (currentId && currentId !== NEW_PRODUCT_ID) {
    return products.find((product) => product.id === currentId) ?? products[0] ?? null;
  }
  if (!currentId && products[0]) {
    return products[0];
  }
  return undefined;
}

function createProductCatalogFilters(products: Accessor<AdminProductDetail[]>) {
  const [search, setSearch] = createSignal("");
  const [filterBrand, setFilterBrand] = createSignal("");
  const [filterOnlineOnly, setFilterOnlineOnly] = createSignal(false);

  const filteredProducts = createMemo(() => {
    const criteria: ProductFilterCriteria = {
      query: search().trim().toLowerCase(),
      brand: filterBrand(),
      onlineOnly: filterOnlineOnly(),
    };
    return products().filter((product) => matchesProductFilters(product, criteria));
  });

  return {
    search,
    setSearch,
    filterBrand,
    setFilterBrand,
    filterOnlineOnly,
    setFilterOnlineOnly,
    filteredProducts,
  };
}

function createProductCatalogRecords() {
  const [products, setProducts] = createSignal<AdminProductDetail[]>([]);
  const [brands, setBrands] = createSignal<string[]>([]);
  const [categories, setCategories] = createSignal<string[]>([]);
  const [selectedId, setSelectedId] = createSignal<string | null>(null);

  const isCreating = createMemo(() => selectedId() === NEW_PRODUCT_ID);
  const selectedProduct = createMemo(() =>
    isCreating() ? null : (products().find((product) => product.id === selectedId()) ?? null),
  );
  const hasSelection = createMemo(() => isCreating() || Boolean(selectedProduct()));

  return {
    products,
    setProducts,
    brands,
    setBrands,
    categories,
    setCategories,
    selectedId,
    setSelectedId,
    isCreating,
    selectedProduct,
    hasSelection,
  };
}

type ProductCatalogRecords = ReturnType<typeof createProductCatalogRecords>;

interface ProductMutationDeps {
  getAdminClient: () => AdminApiClient;
  catalog: ProductCatalogRecords;
  draft: ProductDraft;
  selectProduct: (product: AdminProductDetail) => void;
  hydrateForm: (product: AdminProductDetail | null) => void;
}

function createProductSaveActions(deps: ProductMutationDeps) {
  const createNewProduct = async (payload: CreateAdminProductInput) => {
    const created = await deps.getAdminClient().products.create.mutate(payload);
    deps.catalog.setProducts((prev) => sortProducts([...prev, created]));
    deps.catalog.setBrands((prev) => appendUniqueSorted(prev, created.brand));
    deps.catalog.setCategories((prev) => appendUniqueSorted(prev, created.category));
    deps.selectProduct(created);
    return "Producto creado correctamente.";
  };

  const updateExistingProduct = async (
    current: AdminProductDetail,
    payload: CreateAdminProductInput,
  ) => {
    const updated = await deps.getAdminClient().products.update.mutate({
      id: current.id,
      ...payload,
    });
    deps.catalog.setProducts((prev) =>
      sortProducts(prev.map((p) => (p.id === updated.id ? updated : p))),
    );
    deps.hydrateForm(updated);
    return "Producto actualizado correctamente.";
  };

  return { createNewProduct, updateExistingProduct };
}

function createMutationFeedback() {
  const [confirmDelete, setConfirmDelete] = createSignal(false);
  const [saveError, setSaveError] = createSignal<string | null>(null);
  const [saveSuccess, setSaveSuccess] = createSignal<string | null>(null);

  const clear = () => {
    setConfirmDelete(false);
    setSaveError(null);
    setSaveSuccess(null);
  };

  return {
    confirmDelete,
    setConfirmDelete,
    saveError,
    setSaveError,
    saveSuccess,
    setSaveSuccess,
    clear,
  };
}

function createProductMutations(deps: ProductMutationDeps) {
  const [saving, setSaving] = createSignal(false);
  const [deleting, setDeleting] = createSignal(false);
  const feedback = createMutationFeedback();
  const { createNewProduct, updateExistingProduct } = createProductSaveActions(deps);

  const handleSave = async (event: SubmitEvent) => {
    event.preventDefault();
    setSaving(true);
    feedback.setSaveError(null);
    feedback.setSaveSuccess(null);
    const payload = deps.draft.toMutationPayload();
    try {
      if (deps.catalog.isCreating()) {
        feedback.setSaveSuccess(await createNewProduct(payload));
        return;
      }
      const current = deps.catalog.selectedProduct();
      if (!current) return;
      feedback.setSaveSuccess(await updateExistingProduct(current, payload));
    } catch (error) {
      feedback.setSaveError(formatProductError(error, "No se pudo guardar el producto."));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    const current = deps.catalog.selectedProduct();
    if (!current) return;
    setDeleting(true);
    feedback.setSaveError(null);
    try {
      await deps.getAdminClient().products.delete.mutate({ id: current.id });
      const remaining = deps.catalog.products().filter((p) => p.id !== current.id);
      deps.catalog.setProducts(remaining);
      feedback.setConfirmDelete(false);
      if (remaining[0]) deps.selectProduct(remaining[0]);
      else deps.catalog.setSelectedId(null);
    } catch (error) {
      feedback.setSaveError(formatProductError(error, "No se pudo eliminar el producto."));
    } finally {
      setDeleting(false);
    }
  };

  return {
    saving,
    deleting,
    confirmDelete: feedback.confirmDelete,
    setConfirmDelete: feedback.setConfirmDelete,
    saveError: feedback.saveError,
    saveSuccess: feedback.saveSuccess,
    clearFeedback: feedback.clear,
    handleSave,
    handleDelete,
  };
}

interface CatalogLoadDeps {
  getAdminClient: () => AdminApiClient;
  catalog: ProductCatalogRecords;
  selectProduct: (product: AdminProductDetail) => void;
}

function createCatalogLoader(deps: CatalogLoadDeps) {
  const [loading, setLoading] = createSignal(true);
  const [loadError, setLoadError] = createSignal<string | null>(null);

  const loadProducts = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const response = await deps.getAdminClient().products.list.query();
      deps.catalog.setProducts(response.products);
      deps.catalog.setBrands(response.brands);
      deps.catalog.setCategories(response.categories);
      const nextSelection = resolveProductAfterReload(response.products, deps.catalog.selectedId());
      if (nextSelection) deps.selectProduct(nextSelection);
      else if (nextSelection === null) deps.catalog.setSelectedId(null);
    } catch (error) {
      setLoadError(formatProductError(error, "No se pudieron cargar los productos."));
    } finally {
      setLoading(false);
    }
  };

  return { loading, loadError, loadProducts };
}

export function createProductosState(getAdminClient: () => AdminApiClient) {
  const catalog = createProductCatalogRecords();
  const draft = createProductDraft();
  const filters = createProductCatalogFilters(catalog.products);
  const { isDirty, markClean } = createDirtyTracker(() => draft.serialize());

  let clearMutationFeedback = () => {};
  const hydrateForm = (product: AdminProductDetail | null) => {
    draft.applyProduct(product);
    clearMutationFeedback();
    markClean();
  };

  const selectProduct = (product: AdminProductDetail) => {
    catalog.setSelectedId(product.id);
    hydrateForm(product);
  };

  const startNew = () => {
    catalog.setSelectedId(NEW_PRODUCT_ID);
    hydrateForm(null);
  };

  const mutations = createProductMutations({
    getAdminClient,
    catalog,
    draft,
    selectProduct,
    hydrateForm,
  });
  clearMutationFeedback = mutations.clearFeedback;

  const loader = createCatalogLoader({ getAdminClient, catalog, selectProduct });

  onMount(() => {
    void loader.loadProducts();
  });

  return {
    loading: loader.loading,
    loadError: loader.loadError,
    loadProducts: loader.loadProducts,
    brands: catalog.brands,
    categories: catalog.categories,
    selectedId: catalog.selectedId,
    setSelectedId: catalog.setSelectedId,
    isCreating: catalog.isCreating,
    selectedProduct: catalog.selectedProduct,
    hasSelection: catalog.hasSelection,
    isDirty,
    draft,
    filters,
    mutations,
    selectProduct,
    startNew,
    resetForm: () => hydrateForm(catalog.isCreating() ? null : catalog.selectedProduct()),
  };
}
