import type { DesktopApiClient } from "@in-and-out/api-client";
import type { DesktopClientDetail, DesktopCommunicationDraft } from "@in-and-out/domain";
import { createEffect, createSignal, onCleanup } from "solid-js";

type PreviewMode =
  | { kind: "history"; communicationId: string }
  | { kind: "draft"; draft: DesktopCommunicationDraft };

export interface CommunicationPreviewParams {
  getDesktopClient: () => DesktopApiClient;
  clientId: () => string;
  loading: () => boolean;
  client: () => DesktopClientDetail | null;
  selectedHistoryId: () => string | null;
  currentDraft: () => DesktopCommunicationDraft | null;
}

function queryCommunicationPreview(
  desktopClient: DesktopApiClient,
  clientId: string,
  mode: PreviewMode,
) {
  if (mode.kind === "history") {
    return desktopClient.clients.previewCommunication.query({
      clientId,
      mode: "history",
      communicationId: mode.communicationId,
    });
  }
  return desktopClient.clients.previewCommunication.query({
    clientId,
    mode: "draft",
    draft: mode.draft,
  });
}

export function createCommunicationPreview(params: CommunicationPreviewParams) {
  const [previewSubject, setPreviewSubject] = createSignal("");
  const [previewHtml, setPreviewHtml] = createSignal("");
  const [previewLoading, setPreviewLoading] = createSignal(false);
  const [previewError, setPreviewError] = createSignal<string | null>(null);
  let previewSeq = 0;

  const fetchPreview = async (id: string, mode: PreviewMode) => {
    const seq = ++previewSeq;
    setPreviewLoading(true);
    setPreviewError(null);
    try {
      const res = await queryCommunicationPreview(params.getDesktopClient(), id, mode);
      if (seq !== previewSeq) return;
      setPreviewSubject(res.subject);
      setPreviewHtml(res.html);
    } catch (err) {
      if (seq !== previewSeq) return;
      setPreviewSubject("");
      setPreviewHtml("");
      setPreviewError(
        err instanceof Error ? err.message : "No se pudo generar la vista previa del correo.",
      );
    } finally {
      if (seq === previewSeq) setPreviewLoading(false);
    }
  };

  createEffect(() => {
    const id = params.clientId();
    if (!id || params.loading() || !params.client()) return;

    const historyId = params.selectedHistoryId();
    if (historyId) {
      void fetchPreview(id, { kind: "history", communicationId: historyId });
      return;
    }

    const draft = params.currentDraft();
    if (!draft) {
      setPreviewSubject("");
      setPreviewHtml("");
      setPreviewError(null);
      return;
    }

    if (draft.action !== "customEmail") {
      void fetchPreview(id, { kind: "draft", draft });
      return;
    }

    const timer = setTimeout(() => {
      void fetchPreview(id, { kind: "draft", draft });
    }, 180);
    onCleanup(() => clearTimeout(timer));
  });

  return { previewSubject, previewHtml, previewLoading, previewError };
}
