import type { PublicCenter } from "@in-and-out/domain";
import {
  createContext,
  createResource,
  useContext,
  type Accessor,
  type ParentProps,
} from "solid-js";
import { useCustomerPlatform } from "../CustomerHomePage";

export interface CentersContextValue {
  centers: Accessor<PublicCenter[]>;
  loading: Accessor<boolean>;
  error: Accessor<unknown>;
  refetch: () => void;
}

const defaultCentersContext: CentersContextValue = {
  centers: () => [],
  loading: () => false,
  error: () => undefined,
  refetch: () => {},
};

const CentersContext = createContext<CentersContextValue>(defaultCentersContext);

export interface CentersProviderProps extends ParentProps {
  initialCenters?: PublicCenter[];
  fetchCenters?: () => Promise<PublicCenter[]>;
}

/** Provides SSR-compatible reactive beauty center data fetched from the server tRPC API. */
export function CentersProvider(props: CentersProviderProps) {
  const platform = useCustomerPlatform();

  const shouldFetch = () => {
    if (props.initialCenters !== undefined) return false;
    return Boolean(props.fetchCenters ?? platform().apiClient);
  };

  const [resource, { refetch }] = createResource(shouldFetch, async () => {
    if (props.fetchCenters) return props.fetchCenters();
    const client = platform().apiClient;
    if (!client) return [];
    return client.centers.list.query();
  });

  const value: CentersContextValue = {
    centers: () => {
      if (props.initialCenters !== undefined) return props.initialCenters;
      if (!shouldFetch()) return [];
      return resource.error ? [] : (resource() ?? []);
    },
    loading: () => {
      if (props.initialCenters !== undefined || !shouldFetch()) return false;
      return resource.loading;
    },
    error: () => {
      if (props.initialCenters !== undefined || !shouldFetch()) return undefined;
      return resource.error;
    },
    refetch: () => {
      if (shouldFetch()) {
        void refetch();
      }
    },
  };

  return <CentersContext.Provider value={value}>{props.children}</CentersContext.Provider>;
}

export function useCenters(): CentersContextValue {
  return useContext(CentersContext);
}
