import type { PublicBeautyParty } from "@in-and-out/domain";
import {
  createContext,
  createResource,
  useContext,
  type Accessor,
  type ParentProps,
} from "solid-js";
import { useCustomerPlatform } from "../CustomerHomePage";

export interface BeautyPartiesContextValue {
  beautyParties: Accessor<PublicBeautyParty[]>;
  loading: Accessor<boolean>;
  error: Accessor<unknown>;
  refetch: () => void;
}

const defaultBeautyPartiesContext: BeautyPartiesContextValue = {
  beautyParties: () => [],
  loading: () => false,
  error: () => undefined,
  refetch: () => {},
};

const BeautyPartiesContext = createContext<BeautyPartiesContextValue>(defaultBeautyPartiesContext);

export interface BeautyPartiesProviderProps extends ParentProps {
  initialBeautyParties?: PublicBeautyParty[];
  fetchBeautyParties?: () => Promise<PublicBeautyParty[]>;
}

/** Provides SSR-compatible reactive beauty parties data fetched from the server tRPC API. */
export function BeautyPartiesProvider(props: BeautyPartiesProviderProps) {
  const platform = useCustomerPlatform();

  const shouldFetch = () => {
    if (props.initialBeautyParties !== undefined) return false;
    return Boolean(props.fetchBeautyParties ?? platform().apiClient);
  };

  const [resource, { refetch }] = createResource(shouldFetch, async () => {
    if (props.fetchBeautyParties) return props.fetchBeautyParties();
    const client = platform().apiClient;
    if (!client) return [];
    return client.beautyParties.list.query();
  });

  const value: BeautyPartiesContextValue = {
    beautyParties: () => {
      if (props.initialBeautyParties !== undefined) return props.initialBeautyParties;
      if (!shouldFetch()) return [];
      return resource.error ? [] : (resource() ?? []);
    },
    loading: () => {
      if (props.initialBeautyParties !== undefined || !shouldFetch()) return false;
      return resource.loading;
    },
    error: () => {
      if (props.initialBeautyParties !== undefined || !shouldFetch()) return undefined;
      return resource.error;
    },
    refetch: () => {
      if (shouldFetch()) {
        void refetch();
      }
    },
  };

  return (
    <BeautyPartiesContext.Provider value={value}>{props.children}</BeautyPartiesContext.Provider>
  );
}

export function useBeautyParties(): BeautyPartiesContextValue {
  return useContext(BeautyPartiesContext);
}
