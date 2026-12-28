import type { DesktopApiClient } from "@in-and-out/api-client";
import type {
  DesktopClientCommunicationItem,
  DesktopClientDetail,
  DesktopCommunicationCenterOption,
} from "@in-and-out/domain";
import { A, useParams, useSearchParams } from "@solidjs/router";
import { createEffect, createMemo, createSignal, Show } from "solid-js";
import { ConfirmActionDialog } from "./ClientActionDialogs";
import { ClientFormModal } from "./ClientFormModal";
import { ClientCommunicationsSidebar } from "./clientCommunications/ClientCommunicationsSidebar";
import { CommunicationComposerPanel } from "./clientCommunications/CommunicationComposerPanel";
import { CommunicationPreviewPanel } from "./clientCommunications/CommunicationPreviewPanel";
import {
  buildCommunicationDraft,
  formatTemplateDisplayName,
  resolveTemplateSelection,
} from "./clientCommunications/communicationTemplates";
import { createClientCommunicationsLoader } from "./clientCommunications/createClientCommunicationsLoader";
import { createCommunicationPreview } from "./clientCommunications/createCommunicationPreview";
import { createCommunicationSender } from "./clientCommunications/createCommunicationSender";

export interface ClientCommunicationsPageProps {
  desktopClient: DesktopApiClient;
}

interface ClientCommunicationsHeaderProps {
  backHref: string;
  loading: boolean;
  loadError: string | null;
  onReload: () => void;
}

function ClientCommunicationsHeader(props: ClientCommunicationsHeaderProps) {
  return (
    <>
      <div class="flex shrink-0 items-center justify-between gap-2">
        <div class="flex items-center gap-2.5">
          <A
            href={props.backHref}
            class="inline-flex items-center gap-1 rounded-md border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 transition hover:bg-stone-50 hover:text-stone-900"
          >
            <span aria-hidden="true">←</span>
            <span>Volver a la ficha</span>
          </A>
          <h1 class="text-sm font-semibold tracking-tight text-stone-900">
            Comunicaciones del cliente
          </h1>
        </div>

        <button
          type="button"
          disabled={props.loading}
          onClick={() => props.onReload()}
          class="cursor-pointer rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 transition hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {props.loading ? "Cargando..." : "Actualizar"}
        </button>
      </div>

      <Show when={props.loadError}>
        {(err) => (
          <div class="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
            <div class="flex items-center justify-between gap-3">
              <span>{err()}</span>
              <button
                type="button"
                onClick={() => props.onReload()}
                class="cursor-pointer rounded bg-rose-900 px-2.5 py-1 font-medium text-white hover:bg-rose-800"
              >
                Reintentar
              </button>
            </div>
          </div>
        )}
      </Show>
    </>
  );
}

interface ClientCommunicationsDialogsProps {
  desktopClient: DesktopApiClient;
  client: DesktopClientDetail | null;
  editClientOpen: boolean;
  confirmSendOpen: boolean;
  templateDisplayName: string;
  sending: boolean;
  sendError: string | null;
  onCloseEditClient: () => void;
  onClientSaved: (updated: DesktopClientDetail) => void;
  onCloseConfirmSend: () => void;
  onConfirmSend: () => void;
}

function ClientCommunicationsDialogs(props: ClientCommunicationsDialogsProps) {
  return (
    <>
      <ClientFormModal
        open={props.editClientOpen}
        mode="edit"
        client={props.client}
        desktopClient={props.desktopClient}
        onClose={() => props.onCloseEditClient()}
        onSaved={(updated) => props.onClientSaved(updated)}
      />

      <ConfirmActionDialog
        open={props.confirmSendOpen}
        title="Confirmar envío de correo"
        message={`¿Enviar "${props.templateDisplayName}" a ${props.client?.email ?? ""}?`}
        confirmLabel="Sí, enviar correo"
        busy={props.sending}
        error={props.sendError}
        onClose={() => props.onCloseConfirmSend()}
        onConfirm={() => props.onConfirmSend()}
      />
    </>
  );
}

interface ClientCommunicationsWorkspaceProps {
  client: DesktopClientDetail;
  items: readonly DesktopClientCommunicationItem[];
  centers: readonly DesktopCommunicationCenterOption[];
  selectedHistoryId: string | null;
  isViewingHistory: boolean;
  templateKey: string;
  isCustomEmail: boolean;
  customSubject: string;
  customHtml: string;
  sendSuccess: string | null;
  canSend: boolean;
  sending: boolean;
  previewSubject: string;
  previewHtml: string;
  previewLoading: boolean;
  previewError: string | null;
  onEditClient: () => void;
  onSelectHistoryItem: (communicationId: string) => void;
  onTemplateChange: (nextKey: string) => void;
  onCustomSubjectInput: (value: string) => void;
  onCustomHtmlInput: (value: string) => void;
  onRequestSend: () => void;
  onShowDraftPreview: () => void;
}

function ClientCommunicationsWorkspace(props: ClientCommunicationsWorkspaceProps) {
  return (
    <div class="grid min-h-0 flex-1 grid-cols-1 gap-3 lg:grid-cols-12">
      <ClientCommunicationsSidebar
        client={props.client}
        items={props.items}
        selectedHistoryId={props.selectedHistoryId}
        onEditClient={() => props.onEditClient()}
        onSelectHistoryItem={(communicationId) => props.onSelectHistoryItem(communicationId)}
      />

      <CommunicationComposerPanel
        centers={props.centers}
        templateKey={props.templateKey}
        isCustomEmail={props.isCustomEmail}
        customSubject={props.customSubject}
        customHtml={props.customHtml}
        sendSuccess={props.sendSuccess}
        hasClientEmail={Boolean(props.client.email?.trim())}
        canSend={props.canSend}
        sending={props.sending}
        hasSelectedHistory={Boolean(props.selectedHistoryId)}
        onTemplateChange={(nextKey) => props.onTemplateChange(nextKey)}
        onCustomSubjectInput={(value) => props.onCustomSubjectInput(value)}
        onCustomHtmlInput={(value) => props.onCustomHtmlInput(value)}
        onRequestSend={() => props.onRequestSend()}
        onShowDraftPreview={() => props.onShowDraftPreview()}
      />

      <CommunicationPreviewPanel
        isViewingHistory={props.isViewingHistory}
        previewSubject={props.previewSubject}
        previewHtml={props.previewHtml}
        previewLoading={props.previewLoading}
        previewError={props.previewError}
      />
    </div>
  );
}

function resolveLoadedTemplateKey(
  requestedTemplate: string,
  currentKey: string,
  loadedCenters: readonly DesktopCommunicationCenterOption[],
): string {
  if (requestedTemplate === "googleReview") {
    const firstCenter = loadedCenters[0];
    return firstCenter ? `googleReview:${firstCenter.id}` : currentKey;
  }
  if (requestedTemplate) return requestedTemplate;
  const firstCenter = loadedCenters[0];
  if (firstCenter && currentKey === "privacyEmail") return `googleReview:${firstCenter.id}`;
  return currentKey;
}

/** Client email communications history & composer (`/clientes/:id/comunicaciones`). */
export function ClientCommunicationsPage(props: ClientCommunicationsPageProps) {
  const params = useParams<{ id?: string }>();
  const [searchParams] = useSearchParams<{ q?: string; template?: string }>();
  const clientId = () => decodeURIComponent(params.id ?? "").trim();
  const requestedTemplate = () =>
    typeof searchParams.template === "string" ? searchParams.template.trim() : "";
  const querySuffix = () => {
    const q = typeof searchParams.q === "string" ? searchParams.q : "";
    return q ? `?q=${encodeURIComponent(q)}` : "";
  };

  const [editClientOpen, setEditClientOpen] = createSignal(false);
  const [selectedHistoryId, setSelectedHistoryId] = createSignal<string | null>(null);
  const [templateKey, setTemplateKey] = createSignal<string>(requestedTemplate() || "privacyEmail");
  const [customSubject, setCustomSubject] = createSignal("");
  const [customHtml, setCustomHtml] = createSignal("");

  const loader = createClientCommunicationsLoader({
    getDesktopClient: () => props.desktopClient,
    onLoadStart: () => sender.clearSendSuccess(),
    onLoaded: (loadedCenters) => {
      setSelectedHistoryId(null);
      setTemplateKey(resolveLoadedTemplateKey(requestedTemplate(), templateKey(), loadedCenters));
    },
  });

  const selectedTemplate = createMemo(() =>
    resolveTemplateSelection(templateKey(), loader.centers()),
  );
  const currentDraft = createMemo(() =>
    buildCommunicationDraft(selectedTemplate(), customSubject(), customHtml()),
  );
  const selectedHistoryItem = createMemo(() => {
    const id = selectedHistoryId();
    return id ? (loader.items().find((item) => item.id === id) ?? null) : null;
  });
  const templateDisplayName = createMemo(() =>
    formatTemplateDisplayName(selectedTemplate(), customSubject()),
  );

  const sender = createCommunicationSender({
    getDesktopClient: () => props.desktopClient,
    clientId,
    currentDraft,
    onSent: (sentItem, draft) => {
      loader.setItems((prev) => [sentItem, ...prev]);
      setSelectedHistoryId(sentItem.id);
      if (draft.action === "customEmail") {
        setCustomSubject("");
        setCustomHtml("");
      }
    },
  });

  const canSend = createMemo(() =>
    Boolean(loader.client()?.email?.trim() && currentDraft() !== null && !sender.sending()),
  );

  const preview = createCommunicationPreview({
    getDesktopClient: () => props.desktopClient,
    clientId,
    loading: loader.loading,
    client: loader.client,
    selectedHistoryId,
    currentDraft,
  });

  createEffect(() => {
    void loader.reload(clientId());
  });

  return (
    <section
      aria-label="Comunicaciones del cliente"
      class="flex h-full min-h-0 flex-col gap-3 overflow-hidden p-3.5"
    >
      <ClientCommunicationsHeader
        backHref={`/clientes/${encodeURIComponent(clientId())}${querySuffix()}`}
        loading={loader.loading()}
        loadError={loader.loadError()}
        onReload={() => void loader.reload(clientId())}
      />

      <Show
        when={!loader.loading()}
        fallback={
          <div class="rounded-xl border border-stone-200/80 bg-white px-4 py-4 text-xs text-stone-500 shadow-xs">
            Cargando comunicaciones del cliente...
          </div>
        }
      >
        <Show when={loader.client()}>
          {(detail) => (
            <ClientCommunicationsWorkspace
              client={detail()}
              items={loader.items()}
              centers={loader.centers()}
              selectedHistoryId={selectedHistoryId()}
              isViewingHistory={Boolean(selectedHistoryItem())}
              templateKey={templateKey()}
              isCustomEmail={selectedTemplate().kind === "customEmail"}
              customSubject={customSubject()}
              customHtml={customHtml()}
              sendSuccess={sender.sendSuccess()}
              canSend={canSend()}
              sending={sender.sending()}
              previewSubject={preview.previewSubject()}
              previewHtml={preview.previewHtml()}
              previewLoading={preview.previewLoading()}
              previewError={preview.previewError()}
              onEditClient={() => setEditClientOpen(true)}
              onSelectHistoryItem={(communicationId) => {
                setSelectedHistoryId(communicationId);
                sender.clearSendSuccess();
              }}
              onTemplateChange={(nextKey) => {
                setTemplateKey(nextKey);
                setSelectedHistoryId(null);
                sender.clearSendSuccess();
              }}
              onCustomSubjectInput={(value) => {
                setCustomSubject(value);
                setSelectedHistoryId(null);
              }}
              onCustomHtmlInput={(value) => {
                setCustomHtml(value);
                setSelectedHistoryId(null);
              }}
              onRequestSend={() => sender.openConfirmSend()}
              onShowDraftPreview={() => setSelectedHistoryId(null)}
            />
          )}
        </Show>
      </Show>

      <ClientCommunicationsDialogs
        desktopClient={props.desktopClient}
        client={loader.client()}
        editClientOpen={editClientOpen()}
        confirmSendOpen={sender.confirmSendOpen()}
        templateDisplayName={templateDisplayName()}
        sending={sender.sending()}
        sendError={sender.sendError()}
        onCloseEditClient={() => setEditClientOpen(false)}
        onClientSaved={(updated) => {
          loader.setClient(updated);
          setEditClientOpen(false);
        }}
        onCloseConfirmSend={() => sender.closeConfirmSend()}
        onConfirmSend={() => void sender.confirmSend()}
      />
    </section>
  );
}
