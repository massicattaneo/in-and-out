import type { DesktopApiClient } from "@in-and-out/api-client";
import type { DesktopClientSummary, DesktopPendingOnlineGift } from "@in-and-out/domain";
import { createEffect, createSignal, Show } from "solid-js";
import { DesktopModal } from "./DesktopModal";
import {
  convertGiftForClient,
  createEmptyNewClientDraft,
  fetchRecipientClients,
  formatConversionError,
  validateNewClientDraft,
  type GiftConversionTab,
  type NewClientDraft,
} from "./giftConversion/giftConversionDraft";
import {
  ExistingClientConversionTab,
  GiftConversionSummary,
  GiftConversionTabSwitcher,
  NewClientConversionTab,
} from "./giftConversion/GiftConversionSections";

export interface ConvertGiftToClientModalProps {
  open: boolean;
  gift: DesktopPendingOnlineGift | null;
  desktopClient: DesktopApiClient;
  onClose: () => void;
  onConverted: (targetClientId: string) => void;
}

/**
 * Modal for converting an online gift into active bonus(es) for either an existing client
 * or a newly created client.
 */
export function ConvertGiftToClientModal(props: ConvertGiftToClientModalProps) {
  const [tab, setTab] = createSignal<GiftConversionTab>("existing");
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);
  const [search, setSearch] = createSignal("");
  const [results, setResults] = createSignal<DesktopClientSummary[]>([]);
  const [selected, setSelected] = createSignal<DesktopClientSummary | null>(null);
  const [loadingClients, setLoadingClients] = createSignal(false);
  const [newClientDraft, setNewClientDraft] = createSignal<NewClientDraft>(
    createEmptyNewClientDraft(),
  );

  const loadClients = async (query: string) => {
    setLoadingClients(true);
    try {
      setResults(await fetchRecipientClients(props.desktopClient, query));
    } catch (err) {
      setError(formatConversionError(err, "No se pudieron cargar los clientes."));
    } finally {
      setLoadingClients(false);
    }
  };

  createEffect(() => {
    if (!props.open) return;
    setTab("existing");
    setError(null);
    setBusy(false);
    setSearch("");
    setSelected(null);
    setNewClientDraft(createEmptyNewClientDraft(props.gift?.recipientName));
    void loadClients("");
  });

  const convertForClientId = async (targetClientId: string) => {
    const gift = props.gift;
    if (!gift) return;
    await convertGiftForClient({
      desktopClient: props.desktopClient,
      gift,
      targetClientId,
    });
    props.onConverted(targetClientId);
  };

  const handleConfirmExisting = async () => {
    const client = selected();
    if (!client || busy()) return;
    setBusy(true);
    setError(null);
    try {
      await convertForClientId(client.id);
    } catch (err) {
      setError(formatConversionError(err, "No se pudo convertir el regalo en bono."));
    } finally {
      setBusy(false);
    }
  };

  const handleCreateAndConvert = async (event: SubmitEvent) => {
    event.preventDefault();
    if (busy()) return;
    const validation = validateNewClientDraft(newClientDraft());
    if (!validation.ok) {
      setError(validation.errorMessage);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const created = await props.desktopClient.clients.create.mutate(validation.clientInput);
      await convertForClientId(created.id);
    } catch (err) {
      setError(formatConversionError(err, "No se pudo crear el cliente o convertir el regalo."));
    } finally {
      setBusy(false);
    }
  };

  const handleSelectTab = (nextTab: GiftConversionTab) => {
    setTab(nextTab);
    setError(null);
  };

  const handleSearchInput = (query: string) => {
    setSearch(query);
    void loadClients(query);
  };

  const handleDraftFieldChange = <K extends keyof NewClientDraft>(field: K, value: string) => {
    setNewClientDraft((prev) => ({ ...prev, [field]: value }));
  };

  return (
    <DesktopModal
      open={props.open}
      titleId="convert-gift-client-title"
      title="Convertir en bono para cliente"
      subtitle={props.gift ? `Para: ${props.gift.recipientName}` : undefined}
      busy={busy()}
      maxWidthClass="max-w-lg"
      onClose={() => props.onClose()}
    >
      <div class="space-y-4 p-5">
        <Show when={props.gift}>{(gift) => <GiftConversionSummary gift={gift()} />}</Show>
        <GiftConversionTabSwitcher activeTab={tab()} onSelectTab={handleSelectTab} />
        <Show when={error()}>
          {(err) => (
            <p
              role="alert"
              class="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
            >
              {err()}
            </p>
          )}
        </Show>
        <Show when={tab() === "existing"}>
          <ExistingClientConversionTab
            search={search()}
            results={results()}
            selected={selected()}
            loadingClients={loadingClients()}
            busy={busy()}
            onSearchInput={handleSearchInput}
            onSelectClient={setSelected}
            onClose={() => props.onClose()}
            onConfirm={() => void handleConfirmExisting()}
          />
        </Show>
        <Show when={tab() === "new"}>
          <NewClientConversionTab
            draft={newClientDraft()}
            busy={busy()}
            onFieldChange={handleDraftFieldChange}
            onClose={() => props.onClose()}
            onSubmit={(event) => void handleCreateAndConvert(event)}
          />
        </Show>
      </div>
    </DesktopModal>
  );
}
