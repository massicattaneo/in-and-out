import type { DesktopApiClient } from "@in-and-out/api-client";
import type {
  DesktopClientCommunicationItem,
  DesktopClientDetail,
  DesktopCommunicationAction,
  DesktopCommunicationCenterOption,
  DesktopCommunicationDraft,
  LegacyCenterId,
} from "@in-and-out/domain";
import { A, useParams, useSearchParams } from "@solidjs/router";
import { createEffect, createMemo, createSignal, For, onCleanup, Show } from "solid-js";
import { ConfirmActionDialog } from "./ClientActionDialogs";
import { ClientFormModal } from "./ClientFormModal";
import { formatShortSpanishDate, getMadridDateTimeParts } from "./cashDateUtils";

export interface ClientCommunicationsPageProps {
  desktopClient: DesktopApiClient;
}

type TemplateSelection =
  | { kind: "googleReview"; centerId: LegacyCenterId; centerLabel: string }
  | { kind: "privacyEmail" }
  | { kind: "customEmail" };

function formatCommunicationDate(timestampMs: number): string {
  if (!Number.isFinite(timestampMs) || timestampMs <= 0) return "—";
  const parts = getMadridDateTimeParts(timestampMs);
  return `${formatShortSpanishDate(parts.dateStr)} · ${parts.timeStr}`;
}

function getActionBadgeLabel(action: DesktopCommunicationAction): string {
  switch (action) {
    case "googleReview":
      return "Valoración";
    case "privacyEmail":
      return "Privacidad";
    case "customEmail":
      return "Personalizado";
    case "dayBill":
      return "Factura";
  }
}

function getActionBadgeClass(action: DesktopCommunicationAction): string {
  switch (action) {
    case "googleReview":
      return "bg-[#d3edc4] text-[#36671b]";
    case "privacyEmail":
      return "bg-sky-100 text-sky-800";
    case "dayBill":
      return "bg-amber-100 text-amber-900";
    case "customEmail":
      return "bg-stone-200 text-stone-800";
  }
}

/** Client email communications history & composer (`/clientes/:id/comunicaciones`). */
export function ClientCommunicationsPage(props: ClientCommunicationsPageProps) {
  const params = useParams<{ id?: string }>();
  const [searchParams] = useSearchParams<{ q?: string }>();
  const clientId = () => decodeURIComponent(params.id ?? "").trim();
  const querySuffix = () => {
    const q = typeof searchParams.q === "string" ? searchParams.q : "";
    return q ? `?q=${encodeURIComponent(q)}` : "";
  };

  const [client, setClient] = createSignal<DesktopClientDetail | null>(null);
  const [items, setItems] = createSignal<DesktopClientCommunicationItem[]>([]);
  const [centers, setCenters] = createSignal<DesktopCommunicationCenterOption[]>([]);

  const [loading, setLoading] = createSignal(true);
  const [loadError, setLoadError] = createSignal<string | null>(null);
  const [editClientOpen, setEditClientOpen] = createSignal(false);

  const [selectedHistoryId, setSelectedHistoryId] = createSignal<string | null>(null);
  const [templateKey, setTemplateKey] = createSignal<string>("privacyEmail");
  const [customSubject, setCustomSubject] = createSignal("");
  const [customHtml, setCustomHtml] = createSignal("");

  const [previewSubject, setPreviewSubject] = createSignal("");
  const [previewHtml, setPreviewHtml] = createSignal("");
  const [previewLoading, setPreviewLoading] = createSignal(false);
  const [previewError, setPreviewError] = createSignal<string | null>(null);

  const [confirmSendOpen, setConfirmSendOpen] = createSignal(false);
  const [sending, setSending] = createSignal(false);
  const [sendError, setSendError] = createSignal<string | null>(null);
  const [sendSuccess, setSendSuccess] = createSignal<string | null>(null);

  let loadSeq = 0;
  let previewSeq = 0;

  const selectedTemplate = createMemo<TemplateSelection>(() => {
    const key = templateKey();
    if (key.startsWith("googleReview:")) {
      const centerId = key.slice("googleReview:".length) as LegacyCenterId;
      const center = centers().find((c) => c.id === centerId);
      if (center) {
        return { kind: "googleReview", centerId: center.id, centerLabel: center.label };
      }
    }
    if (key === "customEmail") {
      return { kind: "customEmail" };
    }
    return { kind: "privacyEmail" };
  });

  const currentDraft = createMemo<DesktopCommunicationDraft | null>(() => {
    const tpl = selectedTemplate();
    if (tpl.kind === "googleReview") {
      return { action: "googleReview", centerId: tpl.centerId };
    }
    if (tpl.kind === "privacyEmail") {
      return { action: "privacyEmail" };
    }
    const subject = customSubject().trim();
    const html = customHtml().trim();
    if (!subject || !html) return null;
    return { action: "customEmail", subject, html };
  });

  const canSend = createMemo(() => {
    const detail = client();
    return Boolean(detail?.email?.trim() && currentDraft() !== null && !sending());
  });

  const fetchPreview = async (
    id: string,
    mode:
      | { kind: "history"; communicationId: string }
      | { kind: "draft"; draft: DesktopCommunicationDraft },
  ) => {
    const seq = ++previewSeq;
    setPreviewLoading(true);
    setPreviewError(null);
    try {
      const res =
        mode.kind === "history"
          ? await props.desktopClient.clients.previewCommunication.query({
              clientId: id,
              mode: "history",
              communicationId: mode.communicationId,
            })
          : await props.desktopClient.clients.previewCommunication.query({
              clientId: id,
              mode: "draft",
              draft: mode.draft,
            });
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
      if (seq === previewSeq) {
        setPreviewLoading(false);
      }
    }
  };

  const loadData = async (id: string) => {
    if (!id) return;
    const seq = ++loadSeq;
    setLoading(true);
    setLoadError(null);
    setSendSuccess(null);
    try {
      const [detail, commsRes] = await Promise.all([
        props.desktopClient.clients.byId.query({ id }),
        props.desktopClient.clients.communications.query({ clientId: id }),
      ]);
      if (seq !== loadSeq) return;
      setClient(detail);
      setItems(commsRes.items);
      setCenters(commsRes.centers);
      setSelectedHistoryId(null);

      if (commsRes.centers.length > 0 && templateKey() === "privacyEmail") {
        setTemplateKey(`googleReview:${commsRes.centers[0]!.id}`);
      }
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

  createEffect(() => {
    const id = clientId();
    void loadData(id);
  });

  // Automatically refresh HTML preview when history item or draft changes
  createEffect(() => {
    const id = clientId();
    if (!id || loading() || !client()) return;

    const historyId = selectedHistoryId();
    if (historyId) {
      void fetchPreview(id, { kind: "history", communicationId: historyId });
      return;
    }

    const draft = currentDraft();
    if (!draft) {
      setPreviewSubject("");
      setPreviewHtml("");
      setPreviewError(null);
      return;
    }

    const isCustom = draft.action === "customEmail";
    if (!isCustom) {
      void fetchPreview(id, { kind: "draft", draft });
      return;
    }

    const timer = setTimeout(() => {
      void fetchPreview(id, { kind: "draft", draft });
    }, 180);
    onCleanup(() => clearTimeout(timer));
  });

  const selectedHistoryItem = createMemo(() => {
    const id = selectedHistoryId();
    if (!id) return null;
    return items().find((item) => item.id === id) ?? null;
  });

  const templateDisplayName = createMemo(() => {
    const tpl = selectedTemplate();
    if (tpl.kind === "googleReview") return `Valoración centro "${tpl.centerLabel}"`;
    if (tpl.kind === "privacyEmail") return "Informativa privacidad";
    return `Comunicación personalizada ("${customSubject().trim()}")`;
  });

  const handleConfirmSend = async () => {
    const id = clientId();
    const draft = currentDraft();
    if (!id || !draft || sending()) return;

    setSending(true);
    setSendError(null);
    setSendSuccess(null);
    try {
      const res = await props.desktopClient.clients.sendCommunication.mutate({
        clientId: id,
        draft,
      });
      setConfirmSendOpen(false);
      setSendSuccess(`Correo "${res.item.subject}" enviado a ${res.item.email}.`);
      setItems((prev) => [res.item, ...prev]);
      setSelectedHistoryId(res.item.id);
      if (draft.action === "customEmail") {
        setCustomSubject("");
        setCustomHtml("");
      }
    } catch (err) {
      setSendError(err instanceof Error ? err.message : "No se pudo enviar la comunicación.");
    } finally {
      setSending(false);
    }
  };

  return (
    <section
      aria-label="Comunicaciones del cliente"
      class="flex h-full min-h-0 flex-col gap-3 overflow-hidden p-3.5"
    >
      {/* Top navigation bar */}
      <div class="flex shrink-0 items-center justify-between gap-2">
        <div class="flex items-center gap-2.5">
          <A
            href={`/clientes/${encodeURIComponent(clientId())}${querySuffix()}`}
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
          disabled={loading()}
          onClick={() => void loadData(clientId())}
          class="cursor-pointer rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-medium text-stone-700 transition hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading() ? "Cargando..." : "Actualizar"}
        </button>
      </div>

      <Show when={loadError()}>
        {(err) => (
          <div class="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
            <div class="flex items-center justify-between gap-3">
              <span>{err()}</span>
              <button
                type="button"
                onClick={() => void loadData(clientId())}
                class="cursor-pointer rounded bg-rose-900 px-2.5 py-1 font-medium text-white hover:bg-rose-800"
              >
                Reintentar
              </button>
            </div>
          </div>
        )}
      </Show>

      <Show
        when={!loading()}
        fallback={
          <div class="rounded-xl border border-stone-200/80 bg-white px-4 py-4 text-xs text-stone-500 shadow-xs">
            Cargando comunicaciones del cliente...
          </div>
        }
      >
        <Show when={client()}>
          {(detail) => (
            <div class="grid min-h-0 flex-1 grid-cols-1 gap-3 lg:grid-cols-12">
              {/* Left column: Client summary + history list */}
              <div class="flex min-h-0 flex-col gap-2.5 lg:col-span-4 xl:col-span-3">
                {/* Client summary card */}
                <div class="shrink-0 rounded-xl border border-stone-200/80 bg-white p-3 shadow-xs">
                  <div class="flex items-start justify-between gap-2">
                    <div class="min-w-0">
                      <div class="truncate text-sm font-semibold text-stone-900 capitalize">
                        {detail().name.toLowerCase()} {detail().surname.toLowerCase()}
                      </div>
                      <div class="mt-0.5 text-xs text-stone-600">
                        {detail().tel || "Sin teléfono"}
                      </div>
                      <div class="mt-0.5 truncate text-xs">
                        <Show
                          when={detail().email}
                          fallback={
                            <span class="font-medium text-amber-700">Sin email registrado</span>
                          }
                        >
                          <span class="text-[#36671b]">{detail().email}</span>
                        </Show>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditClientOpen(true)}
                      class="shrink-0 cursor-pointer rounded-md border border-stone-200 bg-white px-2 py-1 text-[11px] font-medium text-stone-700 transition hover:bg-stone-50"
                    >
                      Editar
                    </button>
                  </div>
                </div>

                {/* Sent communications list */}
                <div class="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-stone-200/80 bg-white shadow-xs">
                  <div class="flex shrink-0 items-center justify-between border-b border-stone-200 px-3 py-2">
                    <span class="text-xs font-semibold tracking-wide text-stone-700 uppercase">
                      Historial enviado
                    </span>
                    <span class="rounded-full bg-[#f2f9ee] px-2 py-0.5 text-[11px] font-semibold text-[#36671b]">
                      {items().length}
                    </span>
                  </div>

                  <div class="min-h-0 flex-1 divide-y divide-stone-100 overflow-y-auto">
                    <Show
                      when={items().length > 0}
                      fallback={
                        <div class="p-4 text-center text-xs text-stone-500">
                          No hay comunicaciones enviadas a este cliente.
                        </div>
                      }
                    >
                      <For each={items()}>
                        {(item) => {
                          const isSelected = () => selectedHistoryId() === item.id;
                          return (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedHistoryId(item.id);
                                setSendSuccess(null);
                              }}
                              class={`flex w-full cursor-pointer flex-col gap-1 px-3 py-2.5 text-left transition ${
                                isSelected()
                                  ? "bg-[#f2f9ee] ring-1 ring-[#56ab29]/30 ring-inset"
                                  : "hover:bg-stone-50"
                              }`}
                            >
                              <div class="flex items-center justify-between gap-2">
                                <span
                                  class={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${getActionBadgeClass(
                                    item.action,
                                  )}`}
                                >
                                  {getActionBadgeLabel(item.action)}
                                </span>
                                <span class="text-[10px] text-stone-500">
                                  {formatCommunicationDate(item.date)}
                                </span>
                              </div>
                              <div class="truncate text-xs font-medium text-stone-900">
                                {item.subject}
                              </div>
                              <div class="flex items-center justify-between gap-2 text-[11px] text-stone-500">
                                <span class="truncate">{item.email || "—"}</span>
                                <span class="shrink-0 font-medium text-[#36671b]">
                                  {item.sent ? "Enviado" : "Pendiente"}
                                </span>
                              </div>
                            </button>
                          );
                        }}
                      </For>
                    </Show>
                  </div>
                </div>
              </div>

              {/* Middle column: New communication composer */}
              <div class="flex min-h-0 flex-col overflow-y-auto rounded-xl border border-stone-200/80 bg-white p-4 shadow-xs lg:col-span-4 xl:col-span-4">
                <div class="border-b border-stone-200 pb-2.5">
                  <h2 class="text-sm font-semibold text-stone-900">Nueva comunicación</h2>
                  <p class="mt-0.5 text-xs text-stone-500">
                    Selecciona una plantilla o redacta un correo personalizado.
                  </p>
                </div>

                <div class="mt-3 flex flex-col gap-3">
                  <div>
                    <label
                      for="communication-template-select"
                      class="block text-[11px] font-semibold text-stone-600 uppercase"
                    >
                      Plantilla de correo
                    </label>
                    <select
                      id="communication-template-select"
                      value={templateKey()}
                      onChange={(e) => {
                        setTemplateKey(e.currentTarget.value);
                        setSelectedHistoryId(null);
                        setSendSuccess(null);
                      }}
                      class="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-xs text-stone-900 focus:border-[#56ab29] focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none"
                    >
                      <For each={centers()}>
                        {(center) => (
                          <option value={`googleReview:${center.id}`}>
                            Valoración centro &quot;{center.label}&quot;
                          </option>
                        )}
                      </For>
                      <option value="privacyEmail">Informativa privacidad</option>
                      <option value="customEmail">Comunicación personalizada</option>
                    </select>
                  </div>

                  <Show when={selectedTemplate().kind === "customEmail"}>
                    <div class="space-y-2.5">
                      <div>
                        <label
                          for="communication-custom-subject"
                          class="block text-[11px] font-semibold text-stone-600 uppercase"
                        >
                          Asunto *
                        </label>
                        <input
                          id="communication-custom-subject"
                          type="text"
                          value={customSubject()}
                          onInput={(e) => {
                            setCustomSubject(e.currentTarget.value);
                            setSelectedHistoryId(null);
                          }}
                          placeholder="Ej. Confirmación de tu tratamiento"
                          class="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-900 focus:border-[#56ab29] focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none"
                        />
                      </div>

                      <div>
                        <label
                          for="communication-custom-body"
                          class="block text-[11px] font-semibold text-stone-600 uppercase"
                        >
                          Mensaje (texto o HTML básico) *
                        </label>
                        <textarea
                          id="communication-custom-body"
                          rows={8}
                          value={customHtml()}
                          onInput={(e) => {
                            setCustomHtml(e.currentTarget.value);
                            setSelectedHistoryId(null);
                          }}
                          placeholder="Escribe el contenido del correo..."
                          class="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-xs text-stone-900 focus:border-[#56ab29] focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none"
                        />
                      </div>
                    </div>
                  </Show>

                  <Show when={sendSuccess()}>
                    {(msg) => (
                      <p class="rounded-lg border border-[#56ab29]/30 bg-[#f2f9ee] px-3 py-2 text-xs font-medium text-[#36671b]">
                        {msg()}
                      </p>
                    )}
                  </Show>

                  <Show when={!detail().email?.trim()}>
                    <p class="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                      El cliente no tiene email registrado. Pulsa «Editar» para añadir una dirección
                      de correo antes de enviar.
                    </p>
                  </Show>

                  <div class="flex flex-col gap-2 pt-1">
                    <button
                      type="button"
                      disabled={!canSend()}
                      onClick={() => {
                        setSendError(null);
                        setConfirmSendOpen(true);
                      }}
                      class="w-full cursor-pointer rounded-lg bg-[#56ab29] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#499322] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {sending() ? "Enviando..." : "Enviar"}
                    </button>

                    <Show when={selectedHistoryId()}>
                      <button
                        type="button"
                        onClick={() => setSelectedHistoryId(null)}
                        class="w-full cursor-pointer rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 transition hover:bg-stone-50"
                      >
                        Ver vista previa del borrador
                      </button>
                    </Show>
                  </div>
                </div>
              </div>

              {/* Right column: Sandboxed HTML preview */}
              <div class="flex min-h-0 flex-col overflow-hidden rounded-xl border border-stone-200/80 bg-white shadow-xs lg:col-span-4 xl:col-span-5">
                <div class="flex shrink-0 items-center justify-between gap-2 border-b border-stone-200 px-3 py-2">
                  <div class="min-w-0">
                    <div class="text-xs font-semibold tracking-wide text-stone-700 uppercase">
                      <Show when={selectedHistoryItem()} fallback="Vista previa del borrador">
                        Correo enviado
                      </Show>
                    </div>
                    <Show when={previewSubject()}>
                      <div class="truncate text-[11px] text-stone-500">
                        Asunto:{" "}
                        <strong class="font-medium text-stone-800">{previewSubject()}</strong>
                      </div>
                    </Show>
                  </div>
                  <Show when={previewLoading()}>
                    <span class="shrink-0 text-[11px] text-stone-400">Actualizando...</span>
                  </Show>
                </div>

                <div class="min-h-0 flex-1 bg-stone-100 p-3">
                  <Show when={previewError()}>
                    {(err) => (
                      <div class="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                        {err()}
                      </div>
                    )}
                  </Show>

                  <Show
                    when={previewHtml()}
                    fallback={
                      <div class="flex h-full min-h-[260px] flex-col items-center justify-center rounded-lg border border-dashed border-stone-300 bg-white/70 p-6 text-center text-xs text-stone-500">
                        <p class="font-medium text-stone-700">Sin vista previa disponible</p>
                        <p class="mt-1 max-w-xs">
                          Selecciona una plantilla, completa el asunto y el mensaje, o elige una
                          comunicación del historial.
                        </p>
                      </div>
                    }
                  >
                    {(html) => (
                      <iframe
                        title="Vista previa del correo"
                        srcdoc={html()}
                        sandbox=""
                        class="h-full min-h-[360px] w-full rounded-lg border border-stone-200 bg-white"
                      />
                    )}
                  </Show>
                </div>
              </div>
            </div>
          )}
        </Show>
      </Show>

      {/* Quick edit client modal */}
      <ClientFormModal
        open={editClientOpen()}
        mode="edit"
        client={client()}
        desktopClient={props.desktopClient}
        onClose={() => setEditClientOpen(false)}
        onSaved={(updated) => {
          setClient(updated);
          setEditClientOpen(false);
        }}
      />

      {/* Confirm send communication dialog */}
      <ConfirmActionDialog
        open={confirmSendOpen()}
        title="Confirmar envío de correo"
        message={`¿Enviar "${templateDisplayName()}" a ${client()?.email ?? ""}?`}
        confirmLabel="Sí, enviar correo"
        busy={sending()}
        error={sendError()}
        onClose={() => {
          if (!sending()) {
            setConfirmSendOpen(false);
            setSendError(null);
          }
        }}
        onConfirm={() => void handleConfirmSend()}
      />
    </section>
  );
}
