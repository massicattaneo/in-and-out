import type { CustomerAccountOverview } from "@in-and-out/domain";
import { createEffect, createResource, type Accessor } from "solid-js";
import { isServer } from "solid-js/web";
import { useCustomerPlatform } from "../../CustomerHomePage";
import { useAuth } from "../authStore";
import { EMPTY_OVERVIEW } from "./accountFormatting";

export interface AccountOverviewStateOptions {
  initialOverview: Accessor<CustomerAccountOverview | undefined>;
  fetchOverview: Accessor<(() => Promise<CustomerAccountOverview>) | undefined>;
}

export interface AccountOverviewState {
  overview: Accessor<CustomerAccountOverview>;
  overviewLoading: Accessor<boolean>;
  refetchOverview: () =>
    CustomerAccountOverview | Promise<CustomerAccountOverview | undefined> | null | undefined;
}

export function createAccountOverviewState(
  options: AccountOverviewStateOptions,
): AccountOverviewState {
  const auth = useAuth();
  const platform = useCustomerPlatform();

  const cachedOverview = () =>
    options.initialOverview() !== undefined ? options.initialOverview() : auth.accountOverview();

  const shouldFetchOverview = () => {
    if (options.initialOverview() !== undefined) return false;
    return Boolean(options.fetchOverview() ?? platform().apiClient);
  };

  const [overviewResource, { refetch: refetchOverview }] = createResource(
    shouldFetchOverview,
    async (enabled) => {
      if (!enabled) return EMPTY_OVERVIEW;
      const customFetch = options.fetchOverview();
      if (customFetch) return customFetch();
      const client = platform().apiClient;
      if (!client) return EMPTY_OVERVIEW;
      return client.account.overview.query();
    },
    {
      initialValue: cachedOverview() ?? undefined,
    },
  );

  // Sync resolved overview into AuthProvider so route/locale changes reuse it without flashing.
  createEffect(() => {
    if (isServer || options.initialOverview() !== undefined || overviewResource.error) return;
    const latest = overviewResource.latest;
    if (latest) {
      auth.setAccountOverview(latest);
    }
  });

  // Read overviewResource() on SSR so renderToStringAsync waits, and .latest on client so Suspense never blanks the portal.
  const overview = (): CustomerAccountOverview => {
    const initial = options.initialOverview();
    if (initial !== undefined) return initial;
    const fallback = auth.accountOverview() ?? EMPTY_OVERVIEW;
    if (!shouldFetchOverview() || overviewResource.error) return fallback;
    if (isServer) return overviewResource() ?? EMPTY_OVERVIEW;
    return overviewResource.latest ?? fallback;
  };

  const overviewLoading = () => {
    if (options.initialOverview() !== undefined) return false;
    if (auth.accountOverview() !== null || overviewResource.latest !== undefined) return false;
    return overviewResource.loading;
  };

  return { overview, overviewLoading, refetchOverview };
}
