import type { DesktopApiClient } from "@in-and-out/api-client";
import type { DesktopAuthMeResponse } from "@in-and-out/domain";
import { Navigate, Route } from "@solidjs/router";
import { Show, type Accessor } from "solid-js";
import { AppointmentDetailPage } from "../pages/AppointmentDetailPage";
import { AppointmentsPage } from "../pages/AppointmentsPage";
import { CashPage } from "../pages/CashPage";
import { ClientBillsPage } from "../pages/ClientBillsPage";
import { ClientCommunicationsPage } from "../pages/ClientCommunicationsPage";
import { ClientsPage } from "../pages/ClientsPage";
import { HomePage } from "../pages/HomePage";
import { OnlineGiftsPage } from "../pages/OnlineGiftsPage";
import { OnlineOrdersPage } from "../pages/OnlineOrdersPage";

export interface DesktopRoutesParams {
  desktopClient: Accessor<DesktopApiClient>;
  apiBaseUrl: Accessor<string>;
  authState: Accessor<DesktopAuthMeResponse | null>;
  onPendingCountChange: (count: number) => void;
}

const EmptyChildRoute = () => null;
const FallbackRedirect = () => <Navigate href="/" />;

export function renderDesktopRoutes(params: DesktopRoutesParams) {
  const isWorker = () => params.authState()?.user?.kind === "worker";

  const HomeShell = () => (
    <HomePage
      desktopClient={params.desktopClient()}
      user={params.authState()?.user ?? null}
      onPendingCountChange={params.onPendingCountChange}
    />
  );
  const AppointmentsShell = () => (
    <AppointmentsPage desktopClient={params.desktopClient()} isWorker={isWorker()} />
  );
  const AppointmentDetailShell = () => (
    <Show when={!isWorker()} fallback={<Navigate href="/citas" />}>
      <AppointmentDetailPage desktopClient={params.desktopClient()} />
    </Show>
  );
  const ClientsShell = () => (
    <ClientsPage desktopClient={params.desktopClient()} isWorker={isWorker()} />
  );
  const ClientBillsShell = () => (
    <Show when={!isWorker()} fallback={<Navigate href="/" />}>
      <ClientBillsPage desktopClient={params.desktopClient()} apiBaseUrl={params.apiBaseUrl()} />
    </Show>
  );
  const ClientCommunicationsShell = () => (
    <Show when={!isWorker()} fallback={<Navigate href="/" />}>
      <ClientCommunicationsPage desktopClient={params.desktopClient()} />
    </Show>
  );
  const CashShell = () => (
    <Show when={!isWorker()} fallback={<Navigate href="/" />}>
      <CashPage desktopClient={params.desktopClient()} />
    </Show>
  );
  const OnlineOrdersShell = () => (
    <Show when={!isWorker()} fallback={<Navigate href="/" />}>
      <OnlineOrdersPage
        desktopClient={params.desktopClient()}
        onPendingCountChange={params.onPendingCountChange}
      />
    </Show>
  );
  const OnlineGiftsShell = () => (
    <Show when={!isWorker()} fallback={<Navigate href="/" />}>
      <OnlineGiftsPage desktopClient={params.desktopClient()} apiBaseUrl={params.apiBaseUrl()} />
    </Show>
  );

  return (
    <>
      <Route path="/" component={HomeShell} />
      <Route path="/citas" component={AppointmentsShell} />
      <Route path="/citas/:workerId/:eventId" component={AppointmentDetailShell} />
      <Route path="/clientes" component={ClientsShell}>
        <Route path="/" component={EmptyChildRoute} />
        <Route path="/:id" component={EmptyChildRoute} />
      </Route>
      <Route path="/clientes/:id/facturas" component={ClientBillsShell} />
      <Route path="/clientes/:id/comunicaciones" component={ClientCommunicationsShell} />
      <Route path="/caja" component={CashShell} />
      <Route path="/pedidos" component={OnlineOrdersShell} />
      <Route path="/regalos" component={OnlineGiftsShell}>
        <Route path="/" component={EmptyChildRoute} />
        <Route path="/:giftId" component={EmptyChildRoute} />
      </Route>
      <Route path="*" component={FallbackRedirect} />
    </>
  );
}
