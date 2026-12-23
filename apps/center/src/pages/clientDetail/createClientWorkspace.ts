import type { DesktopApiClient } from "@in-and-out/api-client";
import type {
  DesktopCatalogFinderItem,
  DesktopClientDetail,
  DesktopClientWorkspaceResponse,
} from "@in-and-out/domain";
import { createMemo, createSignal, type Accessor } from "solid-js";

export interface ClientWorkspaceParams {
  getDesktopClient: Accessor<DesktopApiClient>;
  getClientId: Accessor<string>;
}

export function createWorkspaceSections(
  workspace: Accessor<DesktopClientWorkspaceResponse | null>,
) {
  const futureBookings = createMemo(() =>
    (workspace()?.bookings ?? []).filter((b) => b.isFuture).sort((a, b) => a.start - b.start),
  );
  const pastBookings = createMemo(() =>
    (workspace()?.bookings ?? []).filter((b) => !b.isFuture).sort((a, b) => b.start - a.start),
  );
  const todayCash = createMemo(() => (workspace()?.cash ?? []).filter((c) => c.isToday));
  const activeOrders = createMemo(() =>
    (workspace()?.orders ?? []).filter((o) => o.hasUnusedItems),
  );
  const activeBonuses = createMemo(() =>
    (workspace()?.bonuses ?? []).filter((b) => !b.finished && !b.expired),
  );
  const finishedBonuses = createMemo(() =>
    (workspace()?.bonuses ?? []).filter((b) => b.finished || b.expired),
  );

  return {
    futureBookings,
    pastBookings,
    todayCash,
    activeOrders,
    activeBonuses,
    finishedBonuses,
  };
}

export function createClientWorkspace(params: ClientWorkspaceParams) {
  const [client, setClient] = createSignal<DesktopClientDetail | null>(null);
  const [workspace, setWorkspace] = createSignal<DesktopClientWorkspaceResponse | null>(null);
  const [catalogItems, setCatalogItems] = createSignal<DesktopCatalogFinderItem[]>([]);
  const [loading, setLoading] = createSignal(true);
  const [error, setError] = createSignal<string | null>(null);

  let requestSeq = 0;

  const loadClientAndWorkspace = async (id: string) => {
    const seq = ++requestSeq;
    setLoading(true);
    setError(null);
    try {
      const desktopClient = params.getDesktopClient();
      const [detail, ws, catalog] = await Promise.all([
        desktopClient.clients.byId.query({ id }),
        desktopClient.clients.workspace.query({ id }),
        desktopClient.clients.catalog.query(),
      ]);
      if (seq !== requestSeq) return;
      setClient(detail);
      setWorkspace(ws);
      setCatalogItems(catalog.items);
    } catch (err) {
      if (seq !== requestSeq) return;
      setClient(null);
      setWorkspace(null);
      setError(err instanceof Error ? err.message : "No se pudo cargar la ficha del cliente");
    } finally {
      if (seq === requestSeq) {
        setLoading(false);
      }
    }
  };

  const refreshWorkspace = async () => {
    try {
      const ws = await params
        .getDesktopClient()
        .clients.workspace.query({ id: params.getClientId() });
      setWorkspace(ws);
    } catch {
      // Keep existing workspace state if background refresh fails
    }
  };

  return {
    client,
    setClient,
    workspace,
    catalogItems,
    loading,
    error,
    loadClientAndWorkspace,
    refreshWorkspace,
    sections: createWorkspaceSections(workspace),
  };
}

export const deriveWorkspaceSections = createWorkspaceSections;
