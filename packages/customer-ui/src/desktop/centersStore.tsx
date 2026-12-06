import type { PublicCenter } from "@in-and-out/domain";
import {
  createContext,
  createResource,
  createSignal,
  onCleanup,
  onMount,
  useContext,
  type Accessor,
  type ParentProps,
} from "solid-js";
import { isServer } from "solid-js/web";
import { useCustomerPlatform } from "../CustomerHomePage";

export interface CentersContextValue {
  centers: Accessor<PublicCenter[]>;
  selectedCenterId: Accessor<string | null>;
  selectCenter: (centerId: string, options?: { syncUrl?: boolean }) => void;
  loading: Accessor<boolean>;
  error: Accessor<unknown>;
  refetch: () => void;
}

const defaultCentersContext: CentersContextValue = {
  centers: () => [],
  selectedCenterId: () => null,
  selectCenter: () => {},
  loading: () => false,
  error: () => undefined,
  refetch: () => {},
};

const CentersContext = createContext<CentersContextValue>(defaultCentersContext);

export interface CentersProviderProps extends ParentProps {
  initialCenters?: PublicCenter[];
  fetchCenters?: () => Promise<PublicCenter[]>;
  initialSelectedCenterId?: string | null;
}

function readCenterIdFromSearch(search: string): string | null {
  const param = new URLSearchParams(search).get("centro");
  return param?.trim() ? param.trim() : null;
}

function readCenterIdFromWindowLocation(): string | null {
  if (isServer || typeof window === "undefined") return null;
  return readCenterIdFromSearch(window.location.search);
}

/** Provides SSR-compatible reactive beauty center data and shared center selection synced with URL query/hash. */
export function CentersProvider(props: CentersProviderProps) {
  const platform = useCustomerPlatform();
  const [selectedCenterId, setSelectedCenterId] = createSignal<string | null>(
    props.initialSelectedCenterId ?? readCenterIdFromWindowLocation(),
  );

  onMount(() => {
    if (isServer) return;
    const syncFromLocation = () => {
      const fromUrl = readCenterIdFromWindowLocation();
      if (fromUrl) {
        setSelectedCenterId(fromUrl);
      }
    };
    syncFromLocation();
    window.addEventListener("popstate", syncFromLocation);
    window.addEventListener("hashchange", syncFromLocation);
    onCleanup(() => {
      window.removeEventListener("popstate", syncFromLocation);
      window.removeEventListener("hashchange", syncFromLocation);
    });
  });

  const selectCenter = (centerId: string, options?: { syncUrl?: boolean }) => {
    setSelectedCenterId(centerId);
    if (options?.syncUrl && !isServer && typeof window !== "undefined") {
      const nextUrl = new URL(window.location.href);
      nextUrl.searchParams.set("centro", centerId);
      window.history.replaceState(
        window.history.state,
        "",
        `${nextUrl.pathname}${nextUrl.search}${nextUrl.hash}`,
      );
    }
  };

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
    selectedCenterId,
    selectCenter,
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
