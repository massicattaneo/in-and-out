import type { AdminApiClient } from "@in-and-out/api-client";
import type { DesktopAuthMeResponse, DesktopUser } from "@in-and-out/domain";
import { createSignal, type Accessor, type Setter } from "solid-js";

const DEFAULT_CONNECTION_ERROR = "No se pudo conectar con el servidor de admin";

export interface AdminSessionState {
  authState: Accessor<DesktopAuthMeResponse | null>;
  accounts: Accessor<DesktopUser[]>;
  loadingWorkspace: Accessor<boolean>;
  loadError: Accessor<string | null>;
  refreshWorkspace: () => Promise<void>;
  signOut: (onSessionCleared: () => void) => Promise<void>;
}

interface SessionMutators {
  adminClient: Accessor<AdminApiClient>;
  authState: Accessor<DesktopAuthMeResponse | null>;
  setAuthState: Setter<DesktopAuthMeResponse | null>;
  setAccounts: Setter<DesktopUser[]>;
  setLoadingWorkspace: Setter<boolean>;
  setLoadError: Setter<string | null>;
}

function formatConnectionError(error: unknown): string {
  return error instanceof Error ? error.message : DEFAULT_CONNECTION_ERROR;
}

async function loadWorkspaceSession(mutators: SessionMutators): Promise<void> {
  mutators.setLoadingWorkspace(true);
  mutators.setLoadError(null);
  const client = mutators.adminClient();
  try {
    const [, me] = await Promise.all([client.health.query(), client.auth.me.query()]);
    mutators.setAuthState(me);
    if (!me.authenticated) {
      const availableAccounts = await client.auth.accounts.query();
      mutators.setAccounts(availableAccounts);
    }
  } catch (error) {
    mutators.setLoadError(formatConnectionError(error));
  } finally {
    mutators.setLoadingWorkspace(false);
  }
}

async function performAdminSignOut(
  mutators: SessionMutators,
  onSessionCleared: () => void,
): Promise<void> {
  if (mutators.authState()?.authenticated) {
    try {
      await mutators.adminClient().auth.logout.mutate();
    } catch {
      // Ignore network/expired errors when revoking session on logout.
    }
  }
  mutators.setAuthState({ authenticated: false, user: null });
  onSessionCleared();
  try {
    const availableAccounts = await mutators.adminClient().auth.accounts.query();
    mutators.setAccounts(availableAccounts);
  } catch (error) {
    mutators.setLoadError(formatConnectionError(error));
  }
}

export function createAdminSessionState(adminClient: Accessor<AdminApiClient>): AdminSessionState {
  const [authState, setAuthState] = createSignal<DesktopAuthMeResponse | null>(null);
  const [accounts, setAccounts] = createSignal<DesktopUser[]>([]);
  const [loadingWorkspace, setLoadingWorkspace] = createSignal(true);
  const [loadError, setLoadError] = createSignal<string | null>(null);

  const mutators: SessionMutators = {
    adminClient,
    authState,
    setAuthState,
    setAccounts,
    setLoadingWorkspace,
    setLoadError,
  };

  return {
    authState,
    accounts,
    loadingWorkspace,
    loadError,
    refreshWorkspace: () => loadWorkspaceSession(mutators),
    signOut: (onSessionCleared) => performAdminSignOut(mutators, onSessionCleared),
  };
}
