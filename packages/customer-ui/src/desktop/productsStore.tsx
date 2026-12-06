import type { PublicProduct } from "@in-and-out/domain";
import {
  createContext,
  createEffect,
  createResource,
  on,
  useContext,
  type Accessor,
  type ParentProps,
} from "solid-js";
import { isServer } from "solid-js/web";
import { useCustomerPlatform } from "../CustomerHomePage";
import { useAuth } from "./authStore";

export interface ProductsContextValue {
  products: Accessor<PublicProduct[]>;
  bestSellers: Accessor<PublicProduct[]>;
  loading: Accessor<boolean>;
  bestSellersLoading: Accessor<boolean>;
  error: Accessor<unknown>;
  refetch: () => void;
}

const defaultProductsContext: ProductsContextValue = {
  products: () => [],
  bestSellers: () => [],
  loading: () => false,
  bestSellersLoading: () => false,
  error: () => undefined,
  refetch: () => {},
};

const ProductsContext = createContext<ProductsContextValue>(defaultProductsContext);

export interface ProductsProviderProps extends ParentProps {
  initialProducts?: PublicProduct[];
  fetchProducts?: () => Promise<PublicProduct[]>;
  initialBestSellers?: PublicProduct[];
  fetchBestSellers?: () => Promise<PublicProduct[]>;
}

/** Provides SSR-compatible reactive product catalog data and automatically refreshes when auth state changes. */
export function ProductsProvider(props: ProductsProviderProps) {
  const platform = useCustomerPlatform();
  const auth = useAuth();

  const shouldFetch = () => {
    if (props.initialProducts !== undefined) return false;
    return Boolean(props.fetchProducts ?? platform().apiClient);
  };

  const shouldFetchBestSellers = () => {
    if (props.initialBestSellers !== undefined) return false;
    if (props.fetchBestSellers) return true;
    if (props.fetchProducts) return false;
    return Boolean(platform().apiClient);
  };

  const [resource, { refetch }] = createResource(shouldFetch, async () => {
    if (props.fetchProducts) return props.fetchProducts();
    const client = platform().apiClient;
    if (!client) return [];
    return client.products.list.query();
  });

  const [bestSellersResource, { refetch: refetchBestSellers }] = createResource(
    shouldFetchBestSellers,
    async () => {
      if (props.fetchBestSellers) return props.fetchBestSellers();
      const client = platform().apiClient;
      if (!client) return [];
      return client.products.bestSellers.query();
    },
  );

  createEffect(
    on(
      () => auth.authenticated(),
      () => {
        if (isServer) return;
        if (shouldFetch()) {
          void refetch();
        }
        if (shouldFetchBestSellers()) {
          void refetchBestSellers();
        }
      },
      { defer: true },
    ),
  );

  const products = () => {
    if (props.initialProducts !== undefined) return props.initialProducts;
    if (!shouldFetch()) return [];
    return resource.error ? [] : (resource() ?? []);
  };

  const value: ProductsContextValue = {
    products,
    bestSellers: () => {
      if (props.initialBestSellers !== undefined) return props.initialBestSellers;
      if (shouldFetchBestSellers() && !bestSellersResource.error) {
        const fetched = bestSellersResource();
        if (fetched && fetched.length > 0) return fetched;
      }
      return [...products()].sort((a, b) => a.position - b.position).slice(0, 5);
    },
    loading: () => {
      if (props.initialProducts !== undefined || !shouldFetch()) return false;
      return resource.loading;
    },
    bestSellersLoading: () => {
      if (props.initialBestSellers !== undefined) return false;
      if (shouldFetchBestSellers()) return bestSellersResource.loading;
      return resource.loading;
    },
    error: () => {
      if (props.initialProducts !== undefined || !shouldFetch()) return undefined;
      return resource.error;
    },
    refetch: () => {
      if (shouldFetch()) {
        void refetch();
      }
      if (shouldFetchBestSellers()) {
        void refetchBestSellers();
      }
    },
  };

  return <ProductsContext.Provider value={value}>{props.children}</ProductsContext.Provider>;
}

export function useProducts(): ProductsContextValue {
  return useContext(ProductsContext);
}
