import type { DesktopApiClient } from "@in-and-out/api-client";
import type {
  DesktopClientCommunicationItem,
  DesktopClientDetail,
  DesktopCommunicationCenterOption,
} from "@in-and-out/domain";
import { createSignal } from "solid-js";

export interface ClientCommunicationsLoaderParams {
  getDesktopClient: () => DesktopApiClient;
  onLoadStart: () => void;
  onLoaded: (centers: readonly DesktopCommunicationCenterOption[]) => void;
}

export function createClientCommunicationsLoader(params: ClientCommunicationsLoaderParams) {
  const [client, setClient] = createSignal<DesktopClientDetail | null>(null);
  const [items, setItems] = createSignal<DesktopClientCommunicationItem[]>([]);
  const [centers, setCenters] = createSignal<DesktopCommunicationCenterOption[]>([]);
  const [loading, setLoading] = createSignal(true);
  const [loadError, setLoadError] = createSignal<string | null>(null);

  let loadSeq = 0;

  const reload = async (id: string) => {
    if (!id) return;
    const seq = ++loadSeq;
    setLoading(true);
    setLoadError(null);
    params.onLoadStart();
    try {
      const desktopClient = params.getDesktopClient();
      const [detail, commsRes] = await Promise.all([
        desktopClient.clients.byId.query({ id }),
        desktopClient.clients.communications.query({ clientId: id }),
      ]);
      if (seq !== loadSeq) return;
      setClient(detail);
      setItems(commsRes.items);
      setCenters(commsRes.centers);
      params.onLoaded(commsRes.centers);
    } catch (err) {
      if (seq !== loadSeq) return;
      setClient(null);
      setItems([]);
      setLoadError(
        err instanceof Error ? err.message : "No se pudieron cargar las comunicaciones.",
      );
    } finally {
      if (seq === loadSeq) {
        setLoading(false);
      }
    }
  };

  return { client, setClient, items, setItems, centers, loading, loadError, reload };
}
