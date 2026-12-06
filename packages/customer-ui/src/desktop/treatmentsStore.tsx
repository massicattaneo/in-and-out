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
  mostRequested: Accessor<PublicTreatment[]>;
  loading: Accessor<boolean>;
  mostRequestedLoading: Accessor<boolean>;
  error: Accessor<unknown>;
  refetch: () => void;
}

const defaultTreatmentsContext: TreatmentsContextValue = {
  treatments: () => [],
  mostRequested: () => [],
  loading: () => false,
  mostRequestedLoading: () => false,
  error: () => undefined,
  refetch: () => {},
};

const TreatmentsContext = createContext<TreatmentsContextValue>(defaultTreatmentsContext);

export interface TreatmentsProviderProps extends ParentProps {
  initialTreatments?: PublicTreatment[];
  fetchTreatments?: () => Promise<PublicTreatment[]>;
  initialMostRequested?: PublicTreatment[];
  fetchMostRequested?: () => Promise<PublicTreatment[]>;
}

/** Provides SSR-compatible reactive beauty treatment data fetched from the server tRPC API. */
export function TreatmentsProvider(props: TreatmentsProviderProps) {
  const platform = useCustomerPlatform();

  const shouldFetch = () => {
    if (props.initialTreatments !== undefined) return false;
    return Boolean(props.fetchTreatments ?? platform().apiClient);
  };

  const shouldFetchMostRequested = () => {
    if (props.initialMostRequested !== undefined) return false;
    if (props.fetchMostRequested) return true;
    if (props.fetchTreatments) return false;
    return Boolean(platform().apiClient);
  };

  const [resource, { refetch }] = createResource(shouldFetch, async () => {
    if (props.fetchTreatments) return props.fetchTreatments();
    const client = platform().apiClient;
    if (!client) return [];
    return client.treatments.list.query();
  });

  const [mostRequestedResource, { refetch: refetchMostRequested }] = createResource(
    shouldFetchMostRequested,
    async () => {
      if (props.fetchMostRequested) return props.fetchMostRequested();
      const client = platform().apiClient;
      if (!client) return [];
      return client.treatments.mostRequested.query();
    },
  );

  const treatments = () => {
    if (props.initialTreatments !== undefined) return props.initialTreatments;
    if (!shouldFetch()) return [];
    return resource.error ? [] : (resource() ?? []);
  };

  const value: TreatmentsContextValue = {
    treatments,
    mostRequested: () => {
      if (props.initialMostRequested !== undefined) return props.initialMostRequested;
      if (shouldFetchMostRequested() && !mostRequestedResource.error) {
        const fetched = mostRequestedResource();
        if (fetched && fetched.length > 0) return fetched;
      }
      return [...treatments()].sort((a, b) => a.position - b.position).slice(0, 5);
    },
    loading: () => {
      if (props.initialTreatments !== undefined || !shouldFetch()) return false;
      return resource.loading;
    },
    mostRequestedLoading: () => {
      if (props.initialMostRequested !== undefined) return false;
      if (shouldFetchMostRequested()) return mostRequestedResource.loading;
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
      if (shouldFetchMostRequested()) {
        void refetchMostRequested();
      }
    },
  };

  return <TreatmentsContext.Provider value={value}>{props.children}</TreatmentsContext.Provider>;
}

export function useTreatments(): TreatmentsContextValue {
  return useContext(TreatmentsContext);
}
