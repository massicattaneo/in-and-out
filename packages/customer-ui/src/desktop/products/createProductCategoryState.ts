import type { PublicProduct } from "@in-and-out/domain";
import { createMemo, createSignal } from "solid-js";
import { useAuth } from "../authStore";
import { useLocale, type Locale } from "../i18n";
import {
  findProductBrandBySlug,
  getLocalizedProductCategory,
  getLocalizedProductDescription,
  getLocalizedProductTitle,
  getProductBrandHref,
  getProductBrandTabs,
  getProductsBasePath,
  type ProductBrandTab,
} from "../productHelpers";
import { useProducts } from "../productsStore";
import { formatTreatmentDescription, getLoginBasePath } from "../treatmentHelpers";

export interface ProductCategoryStateSourceProps {
  categorySlug?: string;
  products?: PublicProduct[];
}

export interface ProductSubCategoryCount {
  name: string;
  count: number;
}

export function selectProductsForBrand(
  products: readonly PublicProduct[],
  brand: ProductBrandTab | undefined,
): PublicProduct[] {
  if (!brand) return [];
  return products.filter((product) => (product.brand.trim() || product.brand) === brand.brand);
}

export function countProductSubCategories(
  products: readonly PublicProduct[],
  locale: Locale,
): ProductSubCategoryCount[] {
  const counts = new Map<string, number>();
  for (const product of products) {
    const category = getLocalizedProductCategory(product, locale).trim();
    if (!category) continue;
    counts.set(category, (counts.get(category) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

function matchesProductSearch(product: PublicProduct, query: string, locale: Locale): boolean {
  const title = getLocalizedProductTitle(product, locale).toLowerCase();
  const category = getLocalizedProductCategory(product, locale).toLowerCase();
  const description = formatTreatmentDescription(
    getLocalizedProductDescription(product, locale),
  ).toLowerCase();
  return (
    title.includes(query) ||
    category.includes(query) ||
    description.includes(query) ||
    product.title.toLowerCase().includes(query)
  );
}

export function filterBrandProducts(params: {
  products: readonly PublicProduct[];
  subCategory: string;
  searchQuery: string;
  locale: Locale;
}): PublicProduct[] {
  const query = params.searchQuery.trim().toLowerCase();
  return params.products.filter((product) => {
    if (
      params.subCategory !== "all" &&
      getLocalizedProductCategory(product, params.locale).trim() !== params.subCategory
    ) {
      return false;
    }
    if (!query) return true;
    return matchesProductSearch(product, query, params.locale);
  });
}

function buildCategoryLoginHref(brand: ProductBrandTab | undefined, locale: Locale): string {
  const currentPath = brand ? getProductBrandHref(brand, locale) : getProductsBasePath(locale);
  return `${getLoginBasePath(locale)}?redirect=${encodeURIComponent(currentPath)}`;
}

export function createProductCategoryState(props: ProductCategoryStateSourceProps) {
  const { locale } = useLocale();
  const auth = useAuth();
  const productsStore = useProducts();

  const [selectedSubCategory, setSelectedSubCategory] = createSignal("all");
  const [searchQuery, setSearchQuery] = createSignal("");

  const products = () => props.products ?? productsStore.products();
  const isLoading = () => (props.products ? false : productsStore.loading());
  const hasError = () => (props.products ? false : Boolean(productsStore.error()));

  const brands = createMemo(() => getProductBrandTabs(products(), locale()));
  const activeBrand = createMemo(() =>
    findProductBrandBySlug(products(), props.categorySlug ?? "", locale()),
  );
  const brandProducts = createMemo(() => selectProductsForBrand(products(), activeBrand()));
  const subCategories = createMemo(() => countProductSubCategories(brandProducts(), locale()));
  const filteredProducts = createMemo(() =>
    filterBrandProducts({
      products: brandProducts(),
      subCategory: selectedSubCategory(),
      searchQuery: searchQuery(),
      locale: locale(),
    }),
  );
  const hasAuthProtectedProducts = createMemo(() =>
    brandProducts().some((product) => product.priceRequiresAuth),
  );
  const loginHref = () => buildCategoryLoginHref(activeBrand(), locale());
  const resetFilters = () => {
    setSelectedSubCategory("all");
    setSearchQuery("");
  };

  return {
    products,
    isLoading,
    hasError,
    refetch: () => productsStore.refetch(),
    authenticated: auth.authenticated,
    brands,
    activeBrand,
    brandProducts,
    subCategories,
    filteredProducts,
    selectedSubCategory,
    setSelectedSubCategory,
    searchQuery,
    setSearchQuery,
    resetFilters,
    hasAuthProtectedProducts,
    loginHref,
  };
}
