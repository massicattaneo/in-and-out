import type { AdminBbvaUploadResponse } from "@in-and-out/domain";
import { createSignal, For, Show } from "solid-js";

export interface BbvaUploadTabProps {
  apiBaseUrl: string;
  getBearerToken: () => string | null;
  onUploaded: () => void;
}

export function BbvaUploadTab(props: BbvaUploadTabProps) {
  const [files, setFiles] = createSignal<File[]>([]);
  const [dragging, setDragging] = createSignal(false);
  const [uploading, setUploading] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);
  const [lastResult, setLastResult] = createSignal<AdminBbvaUploadResponse | null>(null);

  let fileInputRef: HTMLInputElement | undefined;

  const appendFiles = (incoming: FileList | null) => {
    if (!incoming || incoming.length === 0) return;
    setError(null);
    const csvFiles = Array.from(incoming).filter((file) =>
      file.name.toLowerCase().endsWith(".csv"),
    );
    if (csvFiles.length === 0) {
      setError("Solo se admiten archivos CSV exportados desde BBVA.");
      return;
    }
    setFiles((prev) => [...prev, ...csvFiles]);
  };

  const removeFileAt = (index: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const handleUpload = async () => {
    const queued = files();
    if (queued.length === 0 || uploading()) return;

    setUploading(true);
    setError(null);
    try {
      const formData = new FormData();
      for (const file of queued) {
        formData.append("files", file, file.name);
      }

      const token = props.getBearerToken();
      const response = await fetch(`${props.apiBaseUrl}/api/admin/finance/bbva-upload`, {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: formData,
      });

      const payload = (await response.json().catch(() => null)) as
        | (AdminBbvaUploadResponse & { error?: string })
        | null;

      if (!response.ok || !payload) {
        throw new Error(payload?.error ?? "No se pudieron importar los extractos BBVA.");
      }

      setLastResult({
        total: payload.total,
        inserted: payload.inserted,
        skipped: payload.skipped,
      });
      setFiles([]);
      props.onUploaded();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al subir los extractos.");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div class="space-y-4">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          appendFiles(e.dataTransfer?.files ?? null);
        }}
        class={`flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-4 py-8 text-center transition ${
          dragging()
            ? "border-[#56ab29] bg-[#56ab29]/10"
            : "border-stone-300 bg-stone-50/70 hover:border-[#56ab29]/70"
        }`}
      >
        <p class="text-sm font-medium text-stone-800">Carga o suelta los extractos CSV de BBVA</p>
        <p class="mt-1 text-xs text-stone-500">
          Se detectan automáticamente los duplicados y se clasifican las tipologías.
        </p>
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,text/csv"
          multiple
          aria-label="Seleccionar archivos CSV de BBVA"
          class="hidden"
          onChange={(e) => {
            appendFiles(e.currentTarget.files);
            e.currentTarget.value = "";
          }}
        />
        <button
          type="button"
          onClick={() => fileInputRef?.click()}
          class="mt-3 cursor-pointer rounded-xl border border-stone-300 bg-white px-4 py-2 text-xs font-semibold text-stone-700 transition hover:bg-stone-100"
        >
          Seleccionar archivos CSV
        </button>
      </div>

      <Show when={error()}>
        {(msg) => (
          <p
            role="alert"
            class="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
          >
            {msg()}
          </p>
        )}
      </Show>

      <Show when={files().length > 0}>
        <div class="space-y-2 rounded-xl border border-stone-200 bg-stone-50/70 p-3">
          <p class="text-xs font-semibold text-stone-700">
            Archivos listos para importar ({files().length})
          </p>
          <ul class="space-y-1.5">
            <For each={files()}>
              {(file, idx) => (
                <li class="flex items-center justify-between gap-2 rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs">
                  <span class="truncate font-medium text-stone-800">{file.name}</span>
                  <button
                    type="button"
                    onClick={() => removeFileAt(idx())}
                    class="cursor-pointer rounded-md px-2 py-0.5 text-[11px] font-medium text-rose-600 transition hover:bg-rose-50"
                  >
                    Quitar
                  </button>
                </li>
              )}
            </For>
          </ul>
          <button
            type="button"
            disabled={uploading()}
            onClick={() => void handleUpload()}
            class="w-full cursor-pointer rounded-xl bg-[#56ab29] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#499322] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {uploading() ? "Importando extractos..." : "Confirmar carga"}
          </button>
        </div>
      </Show>

      <Show when={lastResult()}>
        {(res) => (
          <div
            role="status"
            class="grid grid-cols-3 gap-2 rounded-xl border border-[#56ab29]/30 bg-[#56ab29]/10 p-3 text-center"
          >
            <div>
              <p class="text-[11px] font-medium text-stone-600">Detectados</p>
              <p class="text-base font-bold text-stone-900">{res().total}</p>
            </div>
            <div>
              <p class="text-[11px] font-medium text-stone-600">Insertados</p>
              <p class="text-base font-bold text-[#3d7c1c]">{res().inserted}</p>
            </div>
            <div>
              <p class="text-[11px] font-medium text-stone-600">Omitidos</p>
              <p class="text-base font-bold text-stone-700">{res().skipped}</p>
            </div>
          </div>
        )}
      </Show>
    </div>
  );
}
