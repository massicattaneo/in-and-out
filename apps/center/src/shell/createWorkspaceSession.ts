import type { DesktopApiClient } from "@in-and-out/api-client";
import type { DesktopAuthMeResponse, DesktopUser } from "@in-and-out/domain";
import { createSignal, onCleanup, onMount, type Accessor, type Setter } from "solid-js";

const SERVER_CONNECTION_ERROR = "No se pudo conectar con el servidor desktop";

export interface WorkspaceSession {
  authState: Accessor<DesktopAuthMeResponse | null>;
  accounts: Accessor<DesktopUser[]>;
  pendingOrdersCount: Accessor<number>;
  setPendingOrdersCount: Setter<number>;
  loadingWorkspace: Accessor<boolean>;
  loadError: Accessor<string | null>;
  refreshWorkspace: () => Promise<void>;
  signOut: () => Promise<void>;
}

interface WorkspaceStateSetters {
  setAuthState: Setter<DesktopAuthMeResponse | null>;
  setAccounts: Setter<DesktopUser[]>;
  setPendingOrdersCount: Setter<number>;
  setLoadingWorkspace: Setter<boolean>;
  setLoadError: Setter<string | null>;
}

function formatConnectionError(error: unknown): string {
  return error instanceof Error ? error.message : SERVER_CONNECTION_ERROR;
}

async function fetchPendingOrdersCount(
  client: DesktopApiClient,
  setPendingOrdersCount: Setter<number>,
): Promise<void> {
  try {
    const pending = await client.orders.pendingProducts.query();
    setPendingOrdersCount(pending.length);
  } catch {
    // Non-blocking badge refresh: ignore transient errors.
  }
}

async function loadWorkspaceSnapshot(
  client: DesktopApiClient,
  setters: WorkspaceStateSetters,
): Promise<void> {
  setters.setLoadingWorkspace(true);
  setters.setLoadError(null);
  try {
    const [, me] = await Promise.all([client.health.query(), client.auth.me.query()]);
    setters.setAuthState(me);

    if (!me.authenticated) {
      setters.setPendingOrdersCount(0);
      const availableAccounts = await client.auth.accounts.query();
      setters.setAccounts(availableAccounts);
    } else if (me.user?.kind !== "worker") {
      void fetchPendingOrdersCount(client, setters.setPendingOrdersCount);
    } else {
      setters.setPendingOrdersCount(0);
    }
  } catch (error) {
    setters.setLoadError(formatConnectionError(error));
  } finally {
    setters.setLoadingWorkspace(false);
  }
}

async function revokeSessionAndReloadAccounts(
  client: DesktopApiClient,
  wasAuthenticated: boolean,
  setters: Omit<WorkspaceStateSetters, "setLoadingWorkspace">,
): Promise<void> {
  if (wasAuthenticated) {
    try {
      await client.auth.logout.mutate();
    } catch {
      // Ignore network/expired errors when revoking session on logout.
    }
  }
  setters.setAuthState({ authenticated: false, user: null });
  setters.setPendingOrdersCount(0);
  try {
    const availableAccounts = await client.auth.accounts.query();
    setters.setAccounts(availableAccounts);
  } catch (error) {
    setters.setLoadError(formatConnectionError(error));
  }
}

export function createWorkspaceSession(
  desktopClient: Accessor<DesktopApiClient>,
): WorkspaceSession {
  const [authState, setAuthState] = createSignal<DesktopAuthMeResponse | null>(null);
  const [accounts, setAccounts] = createSignal<DesktopUser[]>([]);
  const [pendingOrdersCount, setPendingOrdersCount] = createSignal(0);
  const [loadingWorkspace, setLoadingWorkspace] = createSignal(true);
  const [loadError, setLoadError] = createSignal<string | null>(null);

  const setters: WorkspaceStateSetters = {
    setAuthState,
    setAccounts,
    setPendingOrdersCount,
    setLoadingWorkspace,
    setLoadError,
  };

  const refreshWorkspace = () => loadWorkspaceSnapshot(desktopClient(), setters);

  const signOut = () =>
    revokeSessionAndReloadAccounts(desktopClient(), Boolean(authState()?.authenticated), setters);

  onMount(() => {
    void refreshWorkspace();
    const handleWindowFocus = () => {
      const state = authState();
      if (state?.authenticated && state.user?.kind !== "worker") {
        void fetchPendingOrdersCount(desktopClient(), setPendingOrdersCount);
      }
    };
    window.addEventListener("focus", handleWindowFocus);
    onCleanup(() => {
      window.removeEventListener("focus", handleWindowFocus);
    });
  });

  return {
    authState,
    accounts,
    pendingOrdersCount,
    setPendingOrdersCount,
    loadingWorkspace,
    loadError,
    refreshWorkspace,
    signOut,
  };
}
