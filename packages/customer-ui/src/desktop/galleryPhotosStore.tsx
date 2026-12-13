import type { PublicGalleryPhoto } from "@in-and-out/domain";
import {
  createContext,
  createResource,
  useContext,
  type Accessor,
  type ParentProps,
} from "solid-js";
import { useCustomerPlatform } from "../CustomerHomePage";

export interface GalleryPhotosContextValue {
  photos: Accessor<PublicGalleryPhoto[]>;
  loading: Accessor<boolean>;
  error: Accessor<unknown>;
  refetch: () => void;
}

const defaultGalleryPhotosContext: GalleryPhotosContextValue = {
  photos: () => [],
  loading: () => false,
  error: () => undefined,
  refetch: () => {},
};

const GalleryPhotosContext = createContext<GalleryPhotosContextValue>(defaultGalleryPhotosContext);

export interface GalleryPhotosProviderProps extends ParentProps {
  initialGalleryPhotos?: PublicGalleryPhoto[];
  fetchGalleryPhotos?: () => Promise<PublicGalleryPhoto[]>;
}

/** Provides SSR-compatible reactive photo gallery data fetched from the server tRPC API. */
export function GalleryPhotosProvider(props: GalleryPhotosProviderProps) {
  const platform = useCustomerPlatform();

  const shouldFetch = () => {
    if (props.initialGalleryPhotos !== undefined) return false;
    return Boolean(props.fetchGalleryPhotos ?? platform().apiClient);
  };

  const [resource, { refetch }] = createResource(shouldFetch, async () => {
    if (props.fetchGalleryPhotos) return props.fetchGalleryPhotos();
    const client = platform().apiClient;
    if (!client) return [];
    return client.gallery.list.query();
  });

  const value: GalleryPhotosContextValue = {
    photos: () => {
      if (props.initialGalleryPhotos !== undefined) return props.initialGalleryPhotos;
      if (!shouldFetch()) return [];
      return resource.error ? [] : (resource() ?? []);
    },
    loading: () => {
      if (props.initialGalleryPhotos !== undefined || !shouldFetch()) return false;
      return resource.loading;
    },
    error: () => {
      if (props.initialGalleryPhotos !== undefined || !shouldFetch()) return undefined;
      return resource.error;
    },
    refetch: () => {
      if (shouldFetch()) {
        void refetch();
      }
    },
  };

  return (
    <GalleryPhotosContext.Provider value={value}>
      {props.children}
    </GalleryPhotosContext.Provider>
  );
}

export function useGalleryPhotos(): GalleryPhotosContextValue {
  return useContext(GalleryPhotosContext);
}
