import { createMemo, createSignal, For, Show } from "solid-js";

export interface DocumentsTabProps {
  apiBaseUrl: string;
  getBearerToken: () => string | null;
}

interface PageRef {
  fileIndex: number;
  fileName: string;
  pageNumber: number;
  excerpt: string;
}

interface WorkerOption {
  workerId: string;
  workerIndex: number;
  workerLabel: string;
  workerFullName: string;
  email: string | null;
}

interface PreviewMatch extends WorkerOption {
  pages: PageRef[];
  selected: boolean;
}

interface PreviewResponse {
  totalFiles: number;
  totalPages: number;
  workers: WorkerOption[];
  matches: PreviewMatch[];
  unmatchedPages: PageRef[];
}

interface SendResult {
  sent: Array<{ workerIndex: number; workerLabel: string; email: string; pageCount: number }>;
  failed: Array<{ workerIndex: number; workerLabel: string; reason: string }>;
}

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function DocumentsTab(props: DocumentsTabProps) {
  const [subject, setSubject] = createSignal("");
  const [files, setFiles] = createSignal<File[]>([]);
  const [isDragging, setIsDragging] = createSignal(false);
  const [loadingPreview, setLoadingPreview] = createSignal(false);
  const [sending, setSending] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);
  const [preview, setPreview] = createSignal<PreviewResponse | null>(null);
  const [sendResult, setSendResult] = createSignal<SendResult | null>(null);

  let fileInputRef: HTMLInputElement | undefined;

  const selectedMatches = createMemo(() =>
    (preview()?.matches ?? []).filter((m) => m.selected && Boolean(m.email) && m.pages.length > 0),
  );

  const addFiles = (incoming: FileList | File[]) => {
    setError(null);
    setSendResult(null);
    const pdfs = Array.from(incoming).filter(
      (f) => f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf"),
    );
    if (pdfs.length === 0) {
      setError("Selecciona únicamente archivos PDF.");
      return;
    }
    setFiles((prev) => [...prev, ...pdfs]);
    setPreview(null);
  };

  const removeFile = (idx: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== idx));
    setPreview(null);
    setSendResult(null);
  };

  const handleReset = () => {
    setFiles([]);
    setPreview(null);
    setSendResult(null);
    setError(null);
  };

  const handlePreview = async () => {
    setError(null);
    setSendResult(null);
    if (files().length === 0) {
      setError("Sube al menos un archivo PDF para ver el avance.");
      return;
    }

    setLoadingPreview(true);
    try {
      const formData = new FormData();
      for (const file of files()) {
        formData.append("files", file);
      }

      const token = props.getBearerToken();
      const base = props.apiBaseUrl.replace(/\/+$/, "");
      const res = await fetch(`${base}/api/admin/worker-documents/preview`, {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: formData,
      });

      const body = (await res.json().catch(() => null)) as
        | PreviewResponse
        | { error?: string }
        | null;

      if (!res.ok || !body || !("matches" in body)) {
        throw new Error(
          (body && "error" in body && body.error) || "No se pudo analizar los documentos PDF.",
        );
      }

      setPreview(body);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error analizando los PDF.");
    } finally {
      setLoadingPreview(false);
    }
  };

  const toggleWorkerSelected = (workerIndex: number) => {
    setPreview((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        matches: prev.matches.map((m) =>
          m.workerIndex === workerIndex && m.email ? { ...m, selected: !m.selected } : m,
        ),
      };
    });
  };

  const toggleAllSelected = () => {
    setPreview((prev) => {
      if (!prev) return prev;
      const selectable = prev.matches.filter((m) => Boolean(m.email));
      const allSelected = selectable.length > 0 && selectable.every((m) => m.selected);
      return {
        ...prev,
        matches: prev.matches.map((m) => (m.email ? { ...m, selected: !allSelected } : m)),
      };
    });
  };

  const assignUnmatchedPage = (unmatchedIdx: number, workerIndexStr: string) => {
    const workerIndex = Number(workerIndexStr);
    if (!Number.isInteger(workerIndex)) return;

    setPreview((prev) => {
      if (!prev) return prev;
      const page = prev.unmatchedPages[unmatchedIdx];
      const targetWorker = prev.workers.find((w) => w.workerIndex === workerIndex);
      if (!page || !targetWorker) return prev;

      const remainingUnmatched = prev.unmatchedPages.filter((_, i) => i !== unmatchedIdx);
      const existingMatch = prev.matches.find((m) => m.workerIndex === workerIndex);

      const nextMatches = existingMatch
        ? prev.matches.map((m) =>
            m.workerIndex === workerIndex ? { ...m, pages: [...m.pages, page] } : m,
          )
        : [
            ...prev.matches,
            {
              ...targetWorker,
              pages: [page],
              selected: Boolean(targetWorker.email),
            },
          ].sort((a, b) => a.workerIndex - b.workerIndex);

      return {
        ...prev,
        matches: nextMatches,
        unmatchedPages: remainingUnmatched,
      };
    });
  };

  const handleSend = async () => {
    setError(null);
    const trimmedSubject = subject().trim();
    if (!trimmedSubject) {
      setError("Introduce el título del correo antes de enviar.");
      return;
    }

    const targets = selectedMatches();
    if (targets.length === 0) {
      setError("Selecciona al menos una empleada con correo configurado.");
      return;
    }

    setSending(true);
    try {
      const formData = new FormData();
      formData.append("subject", trimmedSubject);
      formData.append(
        "assignments",
        JSON.stringify(
          targets.map((m) => ({
            workerIndex: m.workerIndex,
            pages: m.pages.map((p) => ({
              fileIndex: p.fileIndex,
              pageNumber: p.pageNumber,
            })),
          })),
        ),
      );
      for (const file of files()) {
        formData.append("files", file);
      }

      const token = props.getBearerToken();
      const base = props.apiBaseUrl.replace(/\/+$/, "");
      const res = await fetch(`${base}/api/admin/worker-documents/send`, {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: formData,
      });

      const body = (await res.json().catch(() => null)) as SendResult | { error?: string } | null;
      if (!res.ok || !body || !("sent" in body)) {
        throw new Error(
          (body && "error" in body && body.error) || "Error al enviar los correos.",
        );
      }

      setSendResult(body);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error enviando los documentos.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div class="flex h-full flex-col gap-5 lg:overflow-y-auto lg:pr-1">
      {/* Step 1: Subject & Multi-PDF Upload */}
      <div class="rounded-2xl border border-stone-200/90 bg-white p-5 shadow-xs">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 class="text-sm font-semibold text-stone-900">Envía Documentos (Nóminas / PDFs)</h2>
            <p class="mt-0.5 text-xs text-stone-500">
              Sube uno o varios PDFs. El sistema leerá cada página, la emparejará con su empleada y
              enviará cada documento por correo electrónico.
            </p>
          </div>
          <Show when={files().length > 0 || preview() !== null}>
            <button
              type="button"
              onClick={handleReset}
              class="cursor-pointer rounded-xl border border-stone-200 px-3 py-1.5 text-xs font-medium text-stone-600 hover:bg-stone-50"
            >
              Limpiar
            </button>
          </Show>
        </div>

        <div class="mt-4 space-y-4">
          <label class="block text-xs font-medium text-stone-700">
            Título del correo
            <input
              type="text"
              aria-label="Título del correo"
              maxLength={200}
              value={subject()}
              onInput={(e) => setSubject(e.currentTarget.value)}
              placeholder="Ej. Nómina Diciembre 2026"
              class="mt-1.5 w-full rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-xs text-stone-900 placeholder:text-stone-400"
            />
          </label>

          {/* Dropzone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              if (e.dataTransfer?.files) addFiles(e.dataTransfer.files);
            }}
            class={`flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-6 text-center transition ${
              isDragging()
                ? "border-[#56ab29] bg-emerald-50/60"
                : "border-stone-200 bg-stone-50/50 hover:border-stone-300"
            }`}
          >
            <p class="text-xs font-semibold text-stone-800">
              Arrastra aquí tus archivos PDF o selecciónalos desde tu ordenador
            </p>
            <p class="mt-1 text-[11px] text-stone-500">
              Admite múltiples PDFs (máx. 20 archivos · 20 MB por archivo)
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/pdf,.pdf"
              multiple
              aria-label="Seleccionar archivos PDF"
              onChange={(e) => {
                if (e.currentTarget.files) addFiles(e.currentTarget.files);
                e.currentTarget.value = "";
              }}
              class="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef?.click()}
              class="mt-3 cursor-pointer rounded-xl border border-stone-200 bg-white px-4 py-2 text-xs font-semibold text-stone-800 shadow-xs hover:bg-stone-50"
            >
              Seleccionar PDFs
            </button>
          </div>

          <Show when={files().length > 0}>
            <div class="space-y-1.5">
              <div class="text-[11px] font-semibold uppercase tracking-wide text-stone-500">
                Archivos cargados ({files().length})
              </div>
              <div class="divide-y divide-stone-100 rounded-xl border border-stone-200 bg-stone-50/40">
                <For each={files()}>
                  {(file, idx) => (
                    <div class="flex items-center justify-between gap-3 px-3.5 py-2 text-xs">
                      <div class="min-w-0">
                        <span class="truncate font-medium text-stone-900">{file.name}</span>
                        <span class="ml-2 text-[11px] text-stone-500">
                          {formatBytes(file.size)}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeFile(idx())}
                        class="cursor-pointer rounded-lg border border-stone-200 bg-white px-2 py-0.5 text-[11px] font-medium text-stone-600 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
                      >
                        Quitar
                      </button>
                    </div>
                  )}
                </For>
              </div>
            </div>
          </Show>

          <div class="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              disabled={loadingPreview() || files().length === 0}
              onClick={() => void handlePreview()}
              class="cursor-pointer rounded-xl bg-stone-900 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-stone-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loadingPreview() ? "Analizando PDFs…" : "Ver avance"}
            </button>
          </div>
        </div>
      </div>

      <Show when={error()}>
        {(msg) => (
          <div
            role="alert"
            class="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700"
          >
            {msg()}
          </div>
        )}
      </Show>

      {/* Send result summary */}
      <Show when={sendResult()}>
        {(res) => (
          <div
            role="status"
            class="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 shadow-xs"
          >
            <h3 class="text-xs font-bold uppercase tracking-wide text-emerald-900">
              Resultado del envío
            </h3>
            <p class="mt-1 text-xs text-emerald-800">
              Enviados correctamente: <strong>{res().sent.length}</strong> · Errores:{" "}
              <strong>{res().failed.length}</strong>
            </p>
            <Show when={res().sent.length > 0}>
              <div class="mt-2 flex flex-wrap gap-1.5">
                <For each={res().sent}>
                  {(item) => (
                    <span class="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-medium text-emerald-800 shadow-2xs">
                      ✓ {item.workerLabel} ({item.pageCount} pág.)
                    </span>
                  )}
                </For>
              </div>
            </Show>
            <Show when={res().failed.length > 0}>
              <div class="mt-2 space-y-1 text-xs text-rose-700">
                <For each={res().failed}>
                  {(item) => (
                    <div>
                      ✕ <strong>{item.workerLabel}</strong>: {item.reason}
                    </div>
                  )}
                </For>
              </div>
            </Show>
          </div>
        )}
      </Show>

      {/* Step 2: Preview & Confirmation */}
      <Show when={preview()}>
        {(data) => (
          <div class="space-y-4">
            {/* Unmatched pages warning + manual assignment */}
            <Show when={data().unmatchedPages.length > 0}>
              <div class="rounded-2xl border border-amber-200 bg-amber-50/80 p-4 shadow-xs">
                <h3 class="text-xs font-bold uppercase tracking-wide text-amber-900">
                  Páginas sin emparejar ({data().unmatchedPages.length})
                </h3>
                <p class="mt-0.5 text-[11px] text-amber-800">
                  Estas páginas no coincidieron automáticamente con ninguna empleada. Puedes
                  asignarlas manualmente:
                </p>
                <div class="mt-3 space-y-2">
                  <For each={data().unmatchedPages}>
                    {(page, idx) => (
                      <div class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-white p-3 text-xs">
                        <div class="min-w-0 flex-1">
                          <div class="font-semibold text-stone-900">
                            {page.fileName} · Página {page.pageNumber}
                          </div>
                          <p class="mt-0.5 truncate text-[11px] text-stone-500">
                            {page.excerpt || "(Sin texto legible)"}
                          </p>
                        </div>
                        <select
                          aria-label={`Asignar página ${page.pageNumber}`}
                          value=""
                          onChange={(e) => assignUnmatchedPage(idx(), e.currentTarget.value)}
                          class="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs text-stone-800"
                        >
                          <option value="">Asignar manualmente…</option>
                          <For each={data().workers}>
                            {(w) => (
                              <option value={String(w.workerIndex)}>
                                {w.workerLabel} ({w.workerFullName})
                              </option>
                            )}
                          </For>
                        </select>
                      </div>
                    )}
                  </For>
                </div>
              </div>
            </Show>

            {/* Matched workers table */}
            <div class="rounded-2xl border border-stone-200/90 bg-white shadow-xs">
              <div class="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 px-5 py-3.5">
                <div>
                  <h3 class="text-sm font-semibold text-stone-900">
                    Emparejamiento ({data().matches.length} empleadas · {data().totalPages} páginas
                    en {data().totalFiles} PDF)
                  </h3>
                  <p class="mt-0.5 text-xs text-stone-500">
                    Revisa las páginas asignadas antes de enviar los correos individuales.
                  </p>
                </div>

                <div class="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={toggleAllSelected}
                    class="cursor-pointer rounded-xl border border-stone-200 px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
                  >
                    Alternar selección
                  </button>
                  <button
                    type="button"
                    disabled={sending() || selectedMatches().length === 0 || !subject().trim()}
                    onClick={() => void handleSend()}
                    class="cursor-pointer rounded-xl bg-[#56ab29] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#499522] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {sending()
                      ? "Enviando correos…"
                      : `Enviar correos (${selectedMatches().length})`}
                  </button>
                </div>
              </div>

              <div class="overflow-x-auto">
                <Show
                  when={data().matches.length > 0}
                  fallback={
                    <p class="p-6 text-center text-xs text-stone-500">
                      No se emparejó automáticamente ninguna empleada. Usa la asignación manual
                      superior si corresponde.
                    </p>
                  }
                >
                  <table class="w-full text-left text-xs">
                    <thead>
                      <tr class="border-b border-stone-100 bg-stone-50/70 text-[11px] font-semibold uppercase tracking-wide text-stone-500">
                        <th class="w-10 px-4 py-2.5">Enviar</th>
                        <th class="px-3 py-2.5">Empleada</th>
                        <th class="px-3 py-2.5">Correo</th>
                        <th class="px-3 py-2.5">Páginas</th>
                        <th class="px-4 py-2.5">Extracto detectado</th>
                      </tr>
                    </thead>
                    <tbody class="divide-y divide-stone-100">
                      <For each={data().matches}>
                        {(match) => (
                          <tr class={match.email ? "hover:bg-stone-50/70" : "bg-stone-50/60 opacity-75"}>
                            <td class="px-4 py-3">
                              <input
                                type="checkbox"
                                aria-label={`Seleccionar a ${match.workerLabel}`}
                                checked={match.selected}
                                disabled={!match.email}
                                onChange={() => toggleWorkerSelected(match.workerIndex)}
                              />
                            </td>
                            <td class="px-3 py-3">
                              <div class="font-semibold text-stone-900">{match.workerLabel}</div>
                              <div class="text-[11px] text-stone-500">{match.workerFullName}</div>
                            </td>
                            <td class="px-3 py-3">
                              <Show
                                when={match.email}
                                fallback={
                                  <span class="rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700">
                                    Sin correo
                                  </span>
                                }
                              >
                                <span class="text-stone-700">{match.email}</span>
                              </Show>
                            </td>
                            <td class="px-3 py-3">
                              <div class="flex flex-wrap gap-1">
                                <For each={match.pages}>
                                  {(p) => (
                                    <span class="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800">
                                      Pág. {p.pageNumber}
                                    </span>
                                  )}
                                </For>
                              </div>
                            </td>
                            <td class="max-w-xs px-4 py-3 text-[11px] text-stone-500">
                              <div class="truncate">{match.pages[0]?.excerpt || "—"}</div>
                            </td>
                          </tr>
                        )}
                      </For>
                    </tbody>
                  </table>
                </Show>
              </div>
            </div>
          </div>
        )}
      </Show>
    </div>
  );
}
