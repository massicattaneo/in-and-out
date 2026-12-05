import type { PublicTreatment } from "@in-and-out/domain";
import {
  createContext,
  createResource,
  useContext,
  type Accessor,
  type ParentProps,
} from "solid-js";
import { useCustomerPlatform } from "../CustomerHomePage";

export interface TreatmentsContextValue {
  treatments: Accessor<PublicTreatment[]>;
  loading: Accessor<boolean>;
  error: Accessor<unknown>;
  refetch: () => void;
}

const defaultTreatmentsContext: TreatmentsContextValue = {
  treatments: () => [],
  loading: () => false,
  error: () => undefined,
  refetch: () => {},
};

const TreatmentsContext = createContext<TreatmentsContextValue>(defaultTreatmentsContext);

export interface TreatmentsProviderProps extends ParentProps {
  initialTreatments?: PublicTreatment[];
  fetchTreatments?: () => Promise<PublicTreatment[]>;
}

/** Provides SSR-compatible reactive beauty treatment data fetched from the server tRPC API. */
export function TreatmentsProvider(props: TreatmentsProviderProps) {
  const platform = useCustomerPlatform();

  const shouldFetch = () => {
    if (props.initialTreatments !== undefined) return false;
    return Boolean(props.fetchTreatments ?? platform().apiClient);
  };

  const [resource, { refetch }] = createResource(shouldFetch, async () => {
    if (props.fetchTreatments) return props.fetchTreatments();
    const client = platform().apiClient;
    if (!client) return [];
    return client.treatments.list.query();
  });

  const value: TreatmentsContextValue = {
    treatments: () => {
      if (props.initialTreatments !== undefined) return props.initialTreatments;
      if (!shouldFetch()) return [];
      return resource.error ? [] : (resource() ?? []);
    },
    loading: () => {
      if (props.initialTreatments !== undefined || !shouldFetch()) return false;
      return resource.loading;
    },
    error: () => {
      if (props.initialTreatments !== undefined || !shouldFetch()) return undefined;
      return resource.error;
    },
    refetch: () => {
      if (shouldFetch()) {
        void refetch();
      }
    },
  };

  return <TreatmentsContext.Provider value={value}>{props.children}</TreatmentsContext.Provider>;
}

export function useTreatments(): TreatmentsContextValue {
  return useContext(TreatmentsContext);
}
