import type { DesktopApiClient } from "@in-and-out/api-client";
import type { DesktopClientCommunicationItem, DesktopCommunicationDraft } from "@in-and-out/domain";
import { createSignal } from "solid-js";

export interface CommunicationSenderParams {
  getDesktopClient: () => DesktopApiClient;
  clientId: () => string;
  currentDraft: () => DesktopCommunicationDraft | null;
  onSent: (item: DesktopClientCommunicationItem, draft: DesktopCommunicationDraft) => void;
}

export function createCommunicationSender(params: CommunicationSenderParams) {
  const [confirmSendOpen, setConfirmSendOpen] = createSignal(false);
  const [sending, setSending] = createSignal(false);
  const [sendError, setSendError] = createSignal<string | null>(null);
  const [sendSuccess, setSendSuccess] = createSignal<string | null>(null);

  const openConfirmSend = () => {
    setSendError(null);
    setConfirmSendOpen(true);
  };

  const closeConfirmSend = () => {
    if (sending()) return;
    setConfirmSendOpen(false);
    setSendError(null);
  };

  const clearSendSuccess = () => {
    setSendSuccess(null);
  };

  const confirmSend = async () => {
    const id = params.clientId();
    const draft = params.currentDraft();
    if (!id || !draft || sending()) return;

    setSending(true);
    setSendError(null);
    setSendSuccess(null);
    try {
      const res = await params.getDesktopClient().clients.sendCommunication.mutate({
        clientId: id,
        draft,
      });
      setConfirmSendOpen(false);
      setSendSuccess(`Correo "${res.item.subject}" enviado a ${res.item.email}.`);
      params.onSent(res.item, draft);
    } catch (err) {
      setSendError(err instanceof Error ? err.message : "No se pudo enviar la comunicación.");
    } finally {
      setSending(false);
    }
  };

  return {
    confirmSendOpen,
    sending,
    sendError,
    sendSuccess,
    openConfirmSend,
    closeConfirmSend,
    clearSendSuccess,
    confirmSend,
  };
}
