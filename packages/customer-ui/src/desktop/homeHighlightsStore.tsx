import type { HomeHighlights } from "@in-and-out/domain";
import {
  createContext,
  createResource,
  useContext,
  type Accessor,
  type ParentProps,
} from "solid-js";
import { useCustomerPlatform } from "../CustomerHomePage";

export interface HomeHighlightsContextValue {
  highlights: Accessor<HomeHighlights>;
  loading: Accessor<boolean>;
  error: Accessor<unknown>;
  refetch: () => void;
}

const EMPTY_HIGHLIGHTS: HomeHighlights = {
  promotions: [],
  news: [],
};

const defaultHomeHighlightsContext: HomeHighlightsContextValue = {
  highlights: () => EMPTY_HIGHLIGHTS,
  loading: () => false,
  error: () => undefined,
  refetch: () => {},
};

const HomeHighlightsContext = createContext<HomeHighlightsContextValue>(
  defaultHomeHighlightsContext,
);

export interface HomeHighlightsProviderProps extends ParentProps {
  initialHighlights?: HomeHighlights;
  fetchHighlights?: () => Promise<HomeHighlights>;
}

/** Provides SSR-compatible reactive active promotions and latest news fetched from the server tRPC API. */
export function HomeHighlightsProvider(props: HomeHighlightsProviderProps) {
  const platform = useCustomerPlatform();

  const shouldFetch = () => {
    if (props.initialHighlights !== undefined) return false;
    return Boolean(props.fetchHighlights ?? platform().apiClient);
  };

  const [resource, { refetch }] = createResource(shouldFetch, async () => {
    if (props.fetchHighlights) return props.fetchHighlights();
    const client = platform().apiClient;
    if (!client) return EMPTY_HIGHLIGHTS;
    return client.highlights.home.query();
  });

  const value: HomeHighlightsContextValue = {
    highlights: () => {
      if (props.initialHighlights !== undefined) return props.initialHighlights;
      if (!shouldFetch()) return EMPTY_HIGHLIGHTS;
      return resource.error ? EMPTY_HIGHLIGHTS : (resource() ?? EMPTY_HIGHLIGHTS);
    },
    loading: () => {
      if (props.initialHighlights !== undefined || !shouldFetch()) return false;
      return resource.loading;
    },
    error: () => {
      if (props.initialHighlights !== undefined || !shouldFetch()) return undefined;
      return resource.error;
    },
    refetch: () => {
      if (shouldFetch()) {
        void refetch();
      }
    },
  };

  return (
    <HomeHighlightsContext.Provider value={value}>{props.children}</HomeHighlightsContext.Provider>
  );
}

export function useHomeHighlights(): HomeHighlightsContextValue {
  return useContext(HomeHighlightsContext);
}
