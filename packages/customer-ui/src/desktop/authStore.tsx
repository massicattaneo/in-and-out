import { createAuthApiClient, type AuthApiClient } from "@in-and-out/api-client";
import type {
  AuthMeResponse,
  AuthProviders,
  AuthSessionUser,
  CustomerAccountOverview,
  CustomerBookingSummary,
} from "@in-and-out/domain";
import {
  createContext,
  createEffect,
  createMemo,
  createResource,
  createSignal,
  useContext,
  type Accessor,
  type ParentProps,
} from "solid-js";
import { isServer } from "solid-js/web";
import { useCustomerPlatform } from "../CustomerHomePage";

export const UPCOMING_BOOKING_REMINDER_WINDOW_MS = 72 * 60 * 60 * 1000;

/** Picks the earliest upcoming appointment starting within the next 72 hours. */
export function pickUpcomingBookingWithinReminderWindow(
  bookings: readonly CustomerBookingSummary[],
  nowMs: number = Date.now(),
): CustomerBookingSummary | null {
  const cutoff = nowMs + UPCOMING_BOOKING_REMINDER_WINDOW_MS;
  const upcoming = bookings
    .filter((booking) => booking.start > nowMs && booking.start <= cutoff)
    .sort((a, b) => a.start - b.start);
  return upcoming[0] ?? null;
}

export interface AuthContextValue {
  user: Accessor<AuthSessionUser | null>;
  authenticated: Accessor<boolean>;
  providers: Accessor<AuthProviders>;
  loading: Accessor<boolean>;
  error: Accessor<unknown>;
  authClient: Accessor<AuthApiClient | null>;
  nextBooking: Accessor<CustomerBookingSummary | null>;
  accountOverview: Accessor<CustomerAccountOverview | null>;
  setAccountOverview: (overview: CustomerAccountOverview | null) => void;
  accountTab: Accessor<string>;
  setAccountTab: (tab: string) => void;
  refreshNextBooking: () => Promise<void>;
  refetch: () => Promise<void>;
  setAuthenticatedUser: (user: AuthSessionUser | null) => void;
  signOut: () => Promise<void>;
}

const DEFAULT_PROVIDERS: AuthProviders = { google: false, apple: false, facebook: false };

const DEFAULT_AUTH_RESPONSE: AuthMeResponse = {
  authenticated: false,
  user: null,
  providers: DEFAULT_PROVIDERS,
};

const defaultAuthContext: AuthContextValue = {
  user: () => null,
  authenticated: () => false,
  providers: () => DEFAULT_PROVIDERS,
  loading: () => false,
  error: () => undefined,
  authClient: () => null,
  nextBooking: () => null,
  accountOverview: () => null,
  setAccountOverview: () => {},
  accountTab: () => "bookings",
  setAccountTab: () => {},
  refreshNextBooking: async () => {},
  refetch: async () => {},
  setAuthenticatedUser: () => {},
  signOut: async () => {},
};

const AuthContext = createContext<AuthContextValue>(defaultAuthContext);

export interface AuthProviderProps extends ParentProps {
  initialAuth?: AuthMeResponse;
  fetchAuth?: () => Promise<AuthMeResponse>;
  initialNextBooking?: CustomerBookingSummary | null;
  fetchNextBooking?: () => Promise<CustomerBookingSummary | null>;
}

function resolveAuthClient(
  injected: AuthApiClient | undefined,
  apiBaseUrl: string | undefined,
): AuthApiClient | null {
  if (injected) return injected;
  if (isServer || !apiBaseUrl) return null;
  return createAuthApiClient({ baseUrl: apiBaseUrl });
}

async function fetchUpcomingReminderBooking(params: {
  fetchNextBooking?: () => Promise<CustomerBookingSummary | null>;
  overviewQuery?: () => Promise<CustomerAccountOverview>;
}): Promise<{
  booking: CustomerBookingSummary | null;
  overview?: CustomerAccountOverview;
  skipped?: boolean;
}> {
  if (params.fetchNextBooking) {
    const next = await params.fetchNextBooking();
    return { booking: next ? pickUpcomingBookingWithinReminderWindow([next]) : null };
  }
  if (!params.overviewQuery) {
    return { booking: null, skipped: true };
  }
  const overview = await params.overviewQuery();
  return {
    booking: pickUpcomingBookingWithinReminderWindow(overview.bookings),
    overview,
  };
}

/** Provides SSR-compatible customer session state, OAuth availability, and Better Auth actions. */
export function AuthProvider(props: AuthProviderProps) {
  const platform = useCustomerPlatform();
  const [overrideAuth, setOverrideAuth] = createSignal<AuthMeResponse | undefined>(undefined);
  const [fetchedNextBooking, setFetchedNextBooking] = createSignal<CustomerBookingSummary | null>(
    null,
  );
  const [cachedAccountOverview, setCachedAccountOverview] =
    createSignal<CustomerAccountOverview | null>(null);
  const [accountTab, setAccountTab] = createSignal<string>("bookings");
  const [hasExplicitRefresh, setHasExplicitRefresh] = createSignal(false);
  let nextBookingRequestId = 0;

  const shouldFetch = () => {
    if (props.initialAuth !== undefined) return false;
    return Boolean(props.fetchAuth ?? platform().apiClient);
  };

  const [resource, { refetch }] = createResource(shouldFetch, async () => {
    if (props.fetchAuth) return props.fetchAuth();
    const client = platform().apiClient;
    if (!client) return DEFAULT_AUTH_RESPONSE;
    return client.auth.me.query();
  });

  // Plain accessor (not createMemo) so SSR <Suspense> re-evaluates after resource resolves.
  const resolvedAuth = (): AuthMeResponse => {
    const manual = overrideAuth();
    if (manual !== undefined) return manual;
    if (props.initialAuth !== undefined) return props.initialAuth;
    if (!shouldFetch()) return DEFAULT_AUTH_RESPONSE;
    return resource.error ? DEFAULT_AUTH_RESPONSE : (resource() ?? DEFAULT_AUTH_RESPONSE);
  };

  const authClient = createMemo<AuthApiClient | null>(() =>
    resolveAuthClient(platform().authClient, platform().apiBaseUrl),
  );

  const loadNextBooking = async () => {
    const reqId = ++nextBookingRequestId;
    const current = resolvedAuth();
    if (!current.authenticated || !current.user?.emailVerified) {
      setFetchedNextBooking(null);
      return;
    }

    try {
      const result = await fetchUpcomingReminderBooking({
        fetchNextBooking: props.fetchNextBooking,
        overviewQuery: platform().apiClient?.account?.overview?.query,
      });
      if (result.skipped || reqId !== nextBookingRequestId) return;
      if (result.overview !== undefined) {
        setCachedAccountOverview(result.overview);
      }
      setHasExplicitRefresh(true);
      setFetchedNextBooking(result.booking);
    } catch {
      if (reqId === nextBookingRequestId) {
        setFetchedNextBooking(null);
      }
    }
  };

  createEffect(() => {
    const current = resolvedAuth();
    if (!current.authenticated || !current.user?.emailVerified) {
      nextBookingRequestId += 1;
      setFetchedNextBooking(null);
      if (!current.authenticated) {
        setCachedAccountOverview(null);
        setAccountTab("bookings");
      }
      return;
    }
    if (isServer) return;
    if (props.initialNextBooking !== undefined && !hasExplicitRefresh()) return;
    void loadNextBooking();
  });

  const handleRefetch = async () => {
    setOverrideAuth(undefined);
    if (shouldFetch()) {
      await refetch();
    }
    await loadNextBooking();
  };

  const handleSetAuthenticatedUser = (nextUser: AuthSessionUser | null) => {
    const currentProviders = resolvedAuth().providers;
    setOverrideAuth({
      authenticated: Boolean(nextUser),
      user: nextUser,
      providers: currentProviders,
    });
  };

  const handleSignOut = async () => {
    const client = authClient();
    if (client) {
      await client.signOut();
    }
    nextBookingRequestId += 1;
    setHasExplicitRefresh(true);
    setFetchedNextBooking(null);
    setCachedAccountOverview(null);
    setAccountTab("bookings");
    const currentProviders = resolvedAuth().providers;
    setOverrideAuth({
      authenticated: false,
      user: null,
      providers: currentProviders,
    });
    if (shouldFetch()) {
      await refetch();
      setOverrideAuth(undefined);
    }
  };

  const resolvedNextBooking = (): CustomerBookingSummary | null => {
    const current = resolvedAuth();
    if (!current.authenticated || !current.user) return null;
    if (props.initialNextBooking !== undefined && !hasExplicitRefresh()) {
      return props.initialNextBooking
        ? pickUpcomingBookingWithinReminderWindow([props.initialNextBooking])
        : null;
    }
    return fetchedNextBooking();
  };

  const value: AuthContextValue = {
    user: () => resolvedAuth().user,
    authenticated: () => resolvedAuth().authenticated && Boolean(resolvedAuth().user),
    providers: () => resolvedAuth().providers,
    loading: () => {
      if (overrideAuth() !== undefined || props.initialAuth !== undefined || !shouldFetch()) {
        return false;
      }
      return resource.loading;
    },
    error: () => {
      if (props.initialAuth !== undefined || !shouldFetch()) return undefined;
      return resource.error;
    },
    authClient,
    nextBooking: resolvedNextBooking,
    accountOverview: () => (resolvedAuth().authenticated ? cachedAccountOverview() : null),
    setAccountOverview: setCachedAccountOverview,
    accountTab,
    setAccountTab,
    refreshNextBooking: loadNextBooking,
    refetch: handleRefetch,
    setAuthenticatedUser: handleSetAuthenticatedUser,
    signOut: handleSignOut,
  };

  return <AuthContext.Provider value={value}>{props.children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  return useContext(AuthContext);
}
