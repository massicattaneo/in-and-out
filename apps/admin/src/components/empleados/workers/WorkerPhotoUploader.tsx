import { createSignal, Show } from "solid-js";
import { resolveWorkerPhotoUrl, uploadWorkerPhoto, validateWorkerPhotoFile } from "./workerForm";

export interface WorkerPhotoUploaderProps {
  photo: string;
  label: string;
  fullName: string;
  apiBaseUrl: string;
  error: string | null;
  onErrorChange: (error: string | null) => void;
  onPhotoUploaded: (path: string) => void;
  onRemove: () => void;
}

export function WorkerPhotoUploader(props: WorkerPhotoUploaderProps) {
  const [uploading, setUploading] = createSignal(false);
  const [dragActive, setDragActive] = createSignal(false);
  let fileInputRef: HTMLInputElement | undefined;

  const handleFileSelected = async (file: File) => {
    props.onErrorChange(null);
    const validationError = validateWorkerPhotoFile(file);
    if (validationError) {
      props.onErrorChange(validationError);
      return;
    }

    setUploading(true);
    try {
      props.onPhotoUploaded(await uploadWorkerPhoto(props.apiBaseUrl, file));
    } catch (err) {
      props.onErrorChange(err instanceof Error ? err.message : "Error subiendo la imagen");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div class="flex flex-col gap-4 sm:flex-row sm:items-center">
      <div class="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-stone-200 bg-stone-100">
        <Show
          when={props.photo}
          fallback={
            <span class="text-lg font-bold text-stone-400">
              {(props.label || props.fullName || "?").slice(0, 2).toUpperCase()}
            </span>
          }
        >
          <img
            src={resolveWorkerPhotoUrl(props.photo, props.apiBaseUrl)}
            alt={`Foto de ${props.label || "empleado"}`}
            class="h-full w-full object-cover"
          />
        </Show>
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragActive(false);
          const dropped = e.dataTransfer?.files?.[0];
          if (dropped) void handleFileSelected(dropped);
        }}
        class={
          dragActive()
            ? "flex-1 rounded-2xl border-2 border-dashed border-[#56ab29] bg-[#f5faf2] p-3.5 transition"
            : "flex-1 rounded-2xl border border-dashed border-stone-300 bg-stone-50/50 p-3.5 transition"
        }
      >
        <input
          ref={fileInputRef}
          type="file"
          aria-label="Foto de perfil"
          accept="image/jpeg,image/png,image/webp"
          class="hidden"
          onChange={(e) => {
            const selected = e.currentTarget.files?.[0];
            if (selected) void handleFileSelected(selected);
            e.currentTarget.value = "";
          }}
        />
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p class="text-xs font-semibold text-stone-800">Foto de perfil</p>
            <p class="text-[11px] text-stone-500">
              Arrastra una imagen o selecciona archivo (JPEG, PNG, WebP · máx. 5 MB)
            </p>
          </div>
          <div class="flex items-center gap-2">
            <button
              type="button"
              disabled={uploading()}
              onClick={() => fileInputRef?.click()}
              class="cursor-pointer rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-800 transition hover:bg-stone-50 disabled:opacity-50"
            >
              {uploading() ? "Subiendo..." : props.photo ? "Cambiar foto" : "Subir foto"}
            </button>
            <Show when={props.photo}>
              <button
                type="button"
                onClick={() => props.onRemove()}
                class="cursor-pointer rounded-xl border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50"
              >
                Quitar
              </button>
            </Show>
          </div>
        </div>
        <Show when={props.error}>
          {(msg) => <p class="mt-2 text-xs font-medium text-rose-700">{msg()}</p>}
        </Show>
      </div>
    </div>
  );
}
