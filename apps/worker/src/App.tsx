import "@in-and-out/ui/styles.css";
import "./worker.css";
import {
  createDesktopApiClient,
  createWorkerApiClient,
  type DesktopApiClient,
  type WorkerApiClient,
} from "@in-and-out/api-client";
import { stripTrailingSlashes } from "@in-and-out/domain";
import {
  createMemoryHistory,
  MemoryRouter,
  Navigate,
  Route,
  Router,
  type RouteSectionProps,
} from "@solidjs/router";
import { createMemo, Show } from "solid-js";
import { createWorkerSession } from "./auth/createWorkerSession";
import { AgendaPage } from "./pages/AgendaPage";
import { HolidaysPage } from "./pages/HolidaysPage";
import { HomePage } from "./pages/HomePage";
import { WorkerAppShell } from "./shell/WorkerAppShell";

/** Router base derived from Vite `base` (e.g. "/worker/" -> "/worker"). */
const ROUTER_BASE = stripTrailingSlashes(import.meta.env.BASE_URL);

/**
 * API origin: explicit `VITE_API_URL` (dev against a separate API server), otherwise the
 * same origin that serves the app (unified server serving the worker build as static assets).
 */
function resolveDefaultApiBaseUrl(): string {
  const fromEnv = import.meta.env.VITE_API_URL as string | undefined;
  if (fromEnv) return fromEnv;
  if (typeof window !== "undefined") return window.location.origin;
  return "http://localhost:4000";
}

export interface WorkerAppProps {
  apiBaseUrl?: string;
  desktopClient?: DesktopApiClient;
  workerClient?: WorkerApiClient;
  initialUrl?: string;
}

export function WorkerApp(props: WorkerAppProps = {}) {
  const apiBaseUrl = () => props.apiBaseUrl ?? resolveDefaultApiBaseUrl();

  const desktopClient = createMemo<DesktopApiClient>(() => {
    if (props.desktopClient) return props.desktopClient;
    return createDesktopApiClient({
      baseUrl: apiBaseUrl(),
      credentials: "include",
      getHeaders: () => ({ "X-Inout-App": "worker" }),
    });
  });

  const workerClient = createMemo<WorkerApiClient>(() => {
    if (props.workerClient) return props.workerClient;
    return createWorkerApiClient({
      baseUrl: apiBaseUrl(),
      credentials: "include",
    });
  });

  const session = createWorkerSession(desktopClient);

  const renderShell = (routeProps: RouteSectionProps) => (
    <WorkerAppShell
      authenticated={Boolean(session.authState()?.authenticated)}
      loadingWorkspace={session.loadingWorkspace()}
      loadError={session.loadError()}
      pendingWorktimeCount={session.pendingWorktimeCount()}
      accounts={session.accounts()}
      desktopClient={desktopClient()}
      onRetryConnection={() => void session.refreshWorkspace()}
      onSignOut={() => void session.signOut()}
      onAuthenticated={session.refreshWorkspace}
    >
      {routeProps.children}
    </WorkerAppShell>
  );

  const HomeShell = () => (
    <HomePage
      user={session.authState()?.user ?? null}
      workerClient={workerClient()}
      apiBaseUrl={apiBaseUrl()}
      onPendingCountChange={session.setPendingWorktimeCount}
    />
  );

  const AgendaShell = () => <AgendaPage workerClient={workerClient()} />;

  const HolidaysShell = () => <HolidaysPage workerClient={workerClient()} />;

  const renderRoutes = () => (
    <>
      <Route path="/" component={HomeShell} />
      <Route path="/citas" component={AgendaShell} />
      <Route path="/vacaciones" component={HolidaysShell} />
      <Route path="*" component={() => <Navigate href="/" />} />
    </>
  );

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
