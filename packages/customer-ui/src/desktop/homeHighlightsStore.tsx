import type { HomeHighlights, NewsDetail, PublicNews } from "@in-and-out/domain";
import {
  createContext,
  createResource,
  createSignal,
  useContext,
  type Accessor,
  type ParentProps,
} from "solid-js";
import { useCustomerPlatform } from "../CustomerHomePage";

export interface CachedNewsArchiveState {
  items: PublicNews[];
  total: number;
  nextOffset: number | null;
  pageSize: number;
  scrollY: number;
  shouldRestoreScroll: boolean;
}

export interface HomeHighlightsContextValue {
  highlights: Accessor<HomeHighlights>;
  loading: Accessor<boolean>;
  error: Accessor<unknown>;
  refetch: () => void;
  newsArchive: Accessor<CachedNewsArchiveState | null>;
  setNewsArchive: (next: CachedNewsArchiveState | null) => void;
  markNewsScrollRestore: (scrollY?: number) => void;
  clearNewsScrollRestore: () => void;
  getCachedNewsDetail: (slug: string) => NewsDetail | null;
  setCachedNewsDetail: (slugs: readonly string[], detail: NewsDetail) => void;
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
  newsArchive: () => null,
  setNewsArchive: () => {},
  markNewsScrollRestore: () => {},
  clearNewsScrollRestore: () => {},
  getCachedNewsDetail: () => null,
  setCachedNewsDetail: () => {},
};

const HomeHighlightsContext = createContext<HomeHighlightsContextValue>(
  defaultHomeHighlightsContext,
);

export interface HomeHighlightsProviderProps extends ParentProps {
  initialHighlights?: HomeHighlights;
  fetchHighlights?: () => Promise<HomeHighlights>;
}

/** Provides SSR-compatible reactive active promotions, latest news, and client-side news archive/detail caches. */
export function HomeHighlightsProvider(props: HomeHighlightsProviderProps) {
  const platform = useCustomerPlatform();
  const [newsArchive, setNewsArchive] = createSignal<CachedNewsArchiveState | null>(null);
  const newsDetailBySlug = new Map<string, NewsDetail>();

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
    newsArchive,
    setNewsArchive,
    markNewsScrollRestore: (scrollY) => {
      setNewsArchive((prev) =>
        prev
          ? {
              ...prev,
              scrollY: scrollY ?? prev.scrollY,
              shouldRestoreScroll: true,
            }
          : null,
      );
    },
    clearNewsScrollRestore: () => {
      setNewsArchive((prev) => (prev ? { ...prev, shouldRestoreScroll: false } : null));
    },
    getCachedNewsDetail: (slug) => newsDetailBySlug.get(slug.trim().toLowerCase()) ?? null,
    setCachedNewsDetail: (slugs, detail) => {
      for (const slug of slugs) {
        const clean = slug.trim().toLowerCase();
        if (clean) {
          newsDetailBySlug.set(clean, detail);
        }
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
