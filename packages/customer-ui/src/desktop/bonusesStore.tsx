import type { PublicBonus } from "@in-and-out/domain";
import {
  createContext,
  createResource,
  useContext,
  type Accessor,
  type ParentProps,
} from "solid-js";
import { useCustomerPlatform } from "../CustomerHomePage";

export interface BonusesContextValue {
  bonuses: Accessor<PublicBonus[]>;
  loading: Accessor<boolean>;
  error: Accessor<unknown>;
  refetch: () => void;
}

const defaultBonusesContext: BonusesContextValue = {
  bonuses: () => [],
  loading: () => false,
  error: () => undefined,
  refetch: () => {},
};

const BonusesContext = createContext<BonusesContextValue>(defaultBonusesContext);

export interface BonusesProviderProps extends ParentProps {
  initialBonuses?: PublicBonus[];
  fetchBonuses?: () => Promise<PublicBonus[]>;
}

/** Provides SSR-compatible reactive bonus pack data fetched from the server tRPC API. */
export function BonusesProvider(props: BonusesProviderProps) {
  const platform = useCustomerPlatform();

  const shouldFetch = () => {
    if (props.initialBonuses !== undefined) return false;
    return Boolean(props.fetchBonuses ?? platform().apiClient);
  };

  const [resource, { refetch }] = createResource(shouldFetch, async () => {
    if (props.fetchBonuses) return props.fetchBonuses();
    const client = platform().apiClient;
    if (!client) return [];
    return client.bonuses.list.query();
  });

  const value: BonusesContextValue = {
    bonuses: () => {
      if (props.initialBonuses !== undefined) return props.initialBonuses;
      if (!shouldFetch()) return [];
      return resource.error ? [] : (resource() ?? []);
    },
    loading: () => {
      if (props.initialBonuses !== undefined || !shouldFetch()) return false;
      return resource.loading;
    },
    error: () => {
      if (props.initialBonuses !== undefined || !shouldFetch()) return undefined;
      return resource.error;
    },
    refetch: () => {
      if (shouldFetch()) {
        void refetch();
      }
    },
  };

  return <BonusesContext.Provider value={value}>{props.children}</BonusesContext.Provider>;
}

export function useBonuses(): BonusesContextValue {
  return useContext(BonusesContext);
}
