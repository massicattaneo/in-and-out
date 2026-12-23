import { createSignal, For, Show } from "solid-js";
import { formatFileSize } from "./workerDocumentBatch";

export interface DocumentUploadCardProps {
  subject: string;
  files: File[];
  hasPreview: boolean;
  loadingPreview: boolean;
  onSubjectChange: (value: string) => void;
  onAddFiles: (incoming: FileList | File[]) => void;
  onRemoveFile: (index: number) => void;
  onReset: () => void;
  onPreview: () => void;
}

interface UploadedFilesListProps {
  files: File[];
  onRemoveFile: (index: number) => void;
}

function UploadedFilesList(props: UploadedFilesListProps) {
  return (
    <Show when={props.files.length > 0}>
      <div class="space-y-1.5">
        <div class="text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
          Archivos cargados ({props.files.length})
        </div>
        <div class="divide-y divide-stone-100 rounded-xl border border-stone-200 bg-stone-50/40">
          <For each={props.files}>
            {(file, idx) => (
              <div class="flex items-center justify-between gap-3 px-3.5 py-2 text-xs">
                <div class="min-w-0">
                  <span class="truncate font-medium text-stone-900">{file.name}</span>
                  <span class="ml-2 text-[11px] text-stone-500">{formatFileSize(file.size)}</span>
                </div>
                <button
                  type="button"
                  onClick={() => props.onRemoveFile(idx())}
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
  );
}

export function DocumentUploadCard(props: DocumentUploadCardProps) {
  const [isDragging, setIsDragging] = createSignal(false);
  let fileInputRef: HTMLInputElement | undefined;

  return (
    <div class="rounded-2xl border border-stone-200/90 bg-white p-5 shadow-xs">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 class="text-sm font-semibold text-stone-900">Envía Documentos (Nóminas / PDFs)</h2>
          <p class="mt-0.5 text-xs text-stone-500">
            Sube uno o varios PDFs. El sistema leerá cada página, la emparejará con su empleada y
            enviará cada documento por correo electrónico.
          </p>
        </div>
        <Show when={props.files.length > 0 || props.hasPreview}>
          <button
            type="button"
            onClick={() => props.onReset()}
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
            value={props.subject}
            onInput={(e) => props.onSubjectChange(e.currentTarget.value)}
            placeholder="Ej. Nómina Diciembre 2026"
            class="mt-1.5 w-full rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-xs text-stone-900 placeholder:text-stone-400"
          />
        </label>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            if (e.dataTransfer?.files) props.onAddFiles(e.dataTransfer.files);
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
              if (e.currentTarget.files) props.onAddFiles(e.currentTarget.files);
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

        <UploadedFilesList files={props.files} onRemoveFile={(idx) => props.onRemoveFile(idx)} />

        <div class="flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            disabled={props.loadingPreview || props.files.length === 0}
            onClick={() => props.onPreview()}
            class="cursor-pointer rounded-xl bg-stone-900 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-stone-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {props.loadingPreview ? "Analizando PDFs…" : "Ver avance"}
          </button>
        </div>
      </div>
    </div>
  );
}
