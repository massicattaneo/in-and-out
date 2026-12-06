import { createAuthApiClient, type AuthApiClient } from "@in-and-out/api-client";
import type { AuthMeResponse, AuthProviders, AuthSessionUser } from "@in-and-out/domain";
import {
  createContext,
  createMemo,
  createResource,
  createSignal,
  useContext,
  type Accessor,
  type ParentProps,
} from "solid-js";
import { isServer } from "solid-js/web";
import { useCustomerPlatform } from "../CustomerHomePage";

export interface AuthContextValue {
  user: Accessor<AuthSessionUser | null>;
  authenticated: Accessor<boolean>;
  providers: Accessor<AuthProviders>;
  loading: Accessor<boolean>;
  error: Accessor<unknown>;
  authClient: Accessor<AuthApiClient | null>;
  refetch: () => Promise<void>;
  setAuthenticatedUser: (user: AuthSessionUser | null) => void;
  signOut: () => Promise<void>;
}

const DEFAULT_PROVIDERS: AuthProviders = { google: false, apple: false };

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
  refetch: async () => {},
  setAuthenticatedUser: () => {},
  signOut: async () => {},
};

const AuthContext = createContext<AuthContextValue>(defaultAuthContext);

export interface AuthProviderProps extends ParentProps {
  initialAuth?: AuthMeResponse;
  fetchAuth?: () => Promise<AuthMeResponse>;
}

/** Provides SSR-compatible customer session state, OAuth availability, and Better Auth actions. */
export function AuthProvider(props: AuthProviderProps) {
  const platform = useCustomerPlatform();
  const [overrideAuth, setOverrideAuth] = createSignal<AuthMeResponse | undefined>(undefined);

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

  const authClient = createMemo<AuthApiClient | null>(() => {
    const injected = platform().authClient;
    if (injected) return injected;
    if (isServer) return null;
    const baseUrl = platform().apiBaseUrl;
    if (!baseUrl) return null;
    return createAuthApiClient({ baseUrl });
  });

  const handleRefetch = async () => {
    setOverrideAuth(undefined);
    if (shouldFetch()) {
      await refetch();
    }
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
    refetch: handleRefetch,
    setAuthenticatedUser: handleSetAuthenticatedUser,
    signOut: handleSignOut,
  };

  return <AuthContext.Provider value={value}>{props.children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  return useContext(AuthContext);
}
