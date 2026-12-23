import type { DesktopApiClient } from "@in-and-out/api-client";
import type { DesktopAuthMeResponse, DesktopUser } from "@in-and-out/domain";
import { createSignal, onMount, type Accessor, type Setter } from "solid-js";

export interface WorkerSession {
  authState: Accessor<DesktopAuthMeResponse | null>;
  accounts: Accessor<DesktopUser[]>;
  loadingWorkspace: Accessor<boolean>;
  loadError: Accessor<string | null>;
  pendingWorktimeCount: Accessor<number>;
  setPendingWorktimeCount: Setter<number>;
  refreshWorkspace: () => Promise<void>;
  signOut: () => Promise<void>;
}

const CONNECTION_ERROR_MESSAGE = "No se pudo conectar con el servidor";

function toConnectionErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : CONNECTION_ERROR_MESSAGE;
}

async function revokeSessionSilently(client: DesktopApiClient): Promise<void> {
  try {
    await client.auth.logout.mutate();
  } catch {
    // Ignore network/expired errors when revoking session on logout.
  }
}

export function createWorkerSession(desktopClient: Accessor<DesktopApiClient>): WorkerSession {
  const [authState, setAuthState] = createSignal<DesktopAuthMeResponse | null>(null);
  const [accounts, setAccounts] = createSignal<DesktopUser[]>([]);
  const [loadingWorkspace, setLoadingWorkspace] = createSignal(true);
  const [loadError, setLoadError] = createSignal<string | null>(null);
  const [pendingWorktimeCount, setPendingWorktimeCount] = createSignal(0);

  const refreshWorkspace = async () => {
    setLoadingWorkspace(true);
    setLoadError(null);
    const client = desktopClient();
    try {
      const [, me] = await Promise.all([client.health.query(), client.auth.me.query()]);
      setAuthState(me);

      if (!me.authenticated) {
        setPendingWorktimeCount(0);
        setAccounts(await client.auth.accounts.query());
      }
    } catch (error) {
      setLoadError(toConnectionErrorMessage(error));
    } finally {
      setLoadingWorkspace(false);
    }
  };

  const signOut = async () => {
    const client = desktopClient();
    if (authState()?.authenticated) {
      await revokeSessionSilently(client);
    }
    setPendingWorktimeCount(0);
    setAuthState({ authenticated: false, user: null });
    try {
      setAccounts(await client.auth.accounts.query());
    } catch (error) {
      setLoadError(toConnectionErrorMessage(error));
    }
  };

  onMount(() => {
    void refreshWorkspace();
  });

  return {
    authState,
    accounts,
    loadingWorkspace,
    loadError,
    pendingWorktimeCount,
    setPendingWorktimeCount,
    refreshWorkspace,
    signOut,
  };
}
