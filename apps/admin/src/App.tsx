import "@in-and-out/ui/styles.css";
import "./admin.css";
import { createAdminApiClient, type AdminApiClient } from "@in-and-out/api-client";
import { stripTrailingSlashes } from "@in-and-out/domain";
import { createMemoryHistory, MemoryRouter, Router, type RouteSectionProps } from "@solidjs/router";
import { createMemo, onMount, Show } from "solid-js";
import { AdminShellLayout } from "./shell/AdminShellLayout";
import { renderAdminRoutes } from "./shell/adminRoutes";
import { createAdminSessionState } from "./shell/createAdminSessionState";
import { createOtpLoginState } from "./shell/createOtpLoginState";

/** Router base derived from Vite `base` (e.g. "/admin/" -> "/admin"). */
const ROUTER_BASE = stripTrailingSlashes(import.meta.env.BASE_URL);

/**
 * API origin: explicit `VITE_API_URL` (dev against a separate API server), otherwise the
 * same origin that serves the app (unified server serving the admin build as static assets).
 */
function resolveDefaultApiBaseUrl(): string {
  const fromEnv = import.meta.env.VITE_API_URL as string | undefined;
  if (fromEnv) return fromEnv;
  if (typeof window !== "undefined") return window.location.origin;
  return "http://localhost:4000";
}

export interface AdminAppProps {
  apiBaseUrl?: string;
  adminClient?: AdminApiClient;
  initialUrl?: string;
}

export function AdminApp(props: AdminAppProps = {}) {
  const apiBaseUrl = () => props.apiBaseUrl ?? resolveDefaultApiBaseUrl();

  const adminClient = createMemo<AdminApiClient>(() => {
    if (props.adminClient) return props.adminClient;
    return createAdminApiClient({
      baseUrl: apiBaseUrl(),
      credentials: "include",
    });
  });

  const session = createAdminSessionState(adminClient);
  const otpLogin = createOtpLoginState({
    adminClient,
    accounts: session.accounts,
    onAuthenticated: session.refreshWorkspace,
  });

  onMount(() => {
    void session.refreshWorkspace();
  });

  const renderShell = (routeProps: RouteSectionProps) => (
    <AdminShellLayout
      authenticated={Boolean(session.authState()?.authenticated)}
      loadingWorkspace={session.loadingWorkspace()}
      loadError={session.loadError()}
      otpLogin={otpLogin}
      onRetryConnection={() => void session.refreshWorkspace()}
      onSignOut={() => void session.signOut(otpLogin.reset)}
    >
      {routeProps.children}
    </AdminShellLayout>
  );

  const renderRoutes = () =>
    renderAdminRoutes({
      adminClient,
      apiBaseUrl,
      user: () => session.authState()?.user ?? null,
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
