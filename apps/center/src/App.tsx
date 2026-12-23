import "@in-and-out/ui/styles.css";
import "./processColors.css";
import { createDesktopApiClient, type DesktopApiClient } from "@in-and-out/api-client";
import { stripTrailingSlashes } from "@in-and-out/domain";
import { createMemoryHistory, MemoryRouter, Router, type RouteSectionProps } from "@solidjs/router";
import { createMemo, Show } from "solid-js";
import { CenterOtpLogin } from "./shell/CenterOtpLogin";
import { createWorkspaceSession } from "./shell/createWorkspaceSession";
import { DesktopHeader } from "./shell/DesktopHeader";
import { renderDesktopRoutes } from "./shell/desktopRoutes";

/** Router base derived from Vite `base` (e.g. "/center/" -> "/center"). */
const ROUTER_BASE = stripTrailingSlashes(import.meta.env.BASE_URL);

/**
 * API origin: explicit `VITE_API_URL` (dev against a separate API server), otherwise the
 * same origin that serves the app (unified server serving the center build as static assets).
 */
function resolveDefaultApiBaseUrl(): string {
  const fromEnv = import.meta.env.VITE_API_URL as string | undefined;
  if (fromEnv) return fromEnv;
  if (typeof window !== "undefined") return window.location.origin;
  return "http://localhost:4000";
}

export interface DesktopAppProps {
  apiBaseUrl?: string;
  desktopClient?: DesktopApiClient;
  initialUrl?: string;
}

export function DesktopApp(props: DesktopAppProps = {}) {
  const apiBaseUrl = () => props.apiBaseUrl ?? resolveDefaultApiBaseUrl();

  const desktopClient = createMemo<DesktopApiClient>(() => {
    if (props.desktopClient) return props.desktopClient;
    return createDesktopApiClient({
      baseUrl: apiBaseUrl(),
      credentials: "include",
    });
  });

  const session = createWorkspaceSession(desktopClient);

  const renderShell = (routeProps: RouteSectionProps) => (
    <div class="flex h-screen flex-col overflow-hidden bg-[#eeeeee] text-[#111111]">
      <DesktopHeader
        authenticated={Boolean(session.authState()?.authenticated)}
        isWorker={session.authState()?.user?.kind === "worker"}
        pendingOrdersCount={session.pendingOrdersCount()}
        desktopClient={desktopClient()}
        onSignOut={() => void session.signOut()}
      />

      <main class="min-h-0 flex-1 overflow-hidden">
        <Show when={session.loadError()}>
          {(err) => (
            <div class="m-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              <div class="font-semibold">Error de conexión con el servidor</div>
              <div class="mt-1">{err()}</div>
              <button
                type="button"
                onClick={() => void session.refreshWorkspace()}
                class="mt-3 rounded-lg bg-rose-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-800"
              >
                Reintentar
              </button>
            </div>
          )}
        </Show>

        <Show
          when={!session.loadingWorkspace()}
          fallback={<p class="p-4 text-sm text-stone-500">Conectando con el servidor...</p>}
        >
          <Show
            when={session.authState()?.authenticated}
            fallback={
              <CenterOtpLogin
                accounts={session.accounts()}
                desktopClient={desktopClient()}
                onAuthenticated={session.refreshWorkspace}
              />
            }
          >
            {routeProps.children}
          </Show>
        </Show>
      </main>
    </div>
  );

  const renderRoutes = () =>
    renderDesktopRoutes({
      desktopClient,
      apiBaseUrl,
      authState: session.authState,
      onPendingCountChange: (count) => session.setPendingOrdersCount(count),
    });

  const renderMemoryRouter = () => {
    const history = createMemoryHistory();
    history.set({ value: props.initialUrl ?? "/" });
    return (
      <MemoryRouter history={history} root={renderShell}>
        {renderRoutes()}
      </MemoryRouter>
    );
  };

  return (
    <Show
      when={props.initialUrl !== undefined}
      fallback={
        <Router base={ROUTER_BASE} root={renderShell}>
          {renderRoutes()}
        </Router>
      }
    >
      {renderMemoryRouter()}
    </Show>
  );
}
