import type { AdminMediaFolder } from "@in-and-out/domain";
import { createSignal, Show } from "solid-js";

const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export interface MediaImageUploaderProps {
  value: string;
  folder: AdminMediaFolder;
  apiBaseUrl: string;
  getBearerToken: () => string | null;
  onChange: (nextPath: string) => void;
  label?: string;
  helperText?: string;
}

function resolvePreviewUrl(value: string, apiBaseUrl: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith("data:")) {
    return trimmed;
  }
  const base = apiBaseUrl.replace(/\/+$/, "");
  const path = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  return `${base}${path}`;
}

export function MediaImageUploader(props: MediaImageUploaderProps) {
  const [uploading, setUploading] = createSignal(false);
  const [dragOver, setDragOver] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);
  let inputRef: HTMLInputElement | undefined;

  const uploadFile = async (file: File) => {
    setError(null);
    if (!ALLOWED_TYPES.has(file.type)) {
      setError("Formato no soportado. Usa JPEG, PNG o WebP.");
      return;
    }
    if (file.size <= 0 || file.size > MAX_BYTES) {
      setError("La imagen debe pesar menos de 5 MB.");
      return;
    }

    const token = props.getBearerToken();
    const formData = new FormData();
    formData.append("folder", props.folder);
    formData.append("file", file);

    setUploading(true);
    try {
      const response = await fetch(
        `${props.apiBaseUrl.replace(/\/+$/, "")}/api/admin/media/upload`,
        {
          method: "POST",
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          body: formData,
        },
      );

      const data = (await response.json().catch(() => null)) as
        | { path?: string; error?: string }
        | null;

      if (!response.ok || !data?.path) {
        setError(data?.error ?? "No se pudo subir la imagen.");
        return;
      }

      props.onChange(data.path);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error de red al subir la imagen.");
    } finally {
      setUploading(false);
    }
  };

  const handleFileChange = (event: Event & { currentTarget: HTMLInputElement }) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (file) {
      void uploadFile(file);
    }
  };

  const handleDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragOver(false);
    const file = event.dataTransfer?.files?.[0];
    if (file) {
      void uploadFile(file);
    }
  };

  return (
    <div class="space-y-2">
      <Show when={props.label}>
        <label class="block text-xs font-semibold tracking-wide text-stone-600 uppercase">
          {props.label}
        </label>
      </Show>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
        class={`flex flex-col gap-3 rounded-2xl border-2 border-dashed p-3 transition sm:flex-row sm:items-center ${
          dragOver()
            ? "border-[#56ab29] bg-[#f2f9ee]"
            : "border-stone-200 bg-stone-50/60 hover:border-stone-300"
        }`}
      >
        <div class="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-stone-200 bg-white">
          <Show
            when={props.value.trim()}
            fallback={
              <span class="px-2 text-center text-[11px] text-stone-400">Sin imagen</span>
            }
          >
            <img
              src={resolvePreviewUrl(props.value, props.apiBaseUrl)}
              alt={props.label ?? "Vista previa"}
              class="h-full w-full object-cover"
            />
          </Show>
        </div>

        <div class="min-w-0 flex-1 space-y-2">
          <div class="flex flex-wrap items-center gap-2">
            <input
              ref={inputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              class="hidden"
              onChange={handleFileChange}
            />
            <button
              type="button"
              disabled={uploading()}
              onClick={() => inputRef?.click()}
              class="cursor-pointer rounded-xl bg-[#111111] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-stone-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {uploading() ? "Subiendo..." : props.value ? "Cambiar imagen" : "Subir imagen"}
            </button>
            <Show when={props.value.trim()}>
              <button
                type="button"
                disabled={uploading()}
                onClick={() => props.onChange("")}
                class="cursor-pointer rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 transition hover:bg-stone-100 disabled:opacity-50"
              >
                Quitar
              </button>
            </Show>
          </div>

          <p class="truncate text-[11px] text-stone-500">
            {props.value.trim()
              ? props.value
              : props.helperText ?? "Arrastra una imagen JPEG, PNG o WebP (máx. 5 MB)."}
          </p>

          <Show when={error()}>
            {(msg) => (
              <p role="alert" class="text-xs font-medium text-rose-700">
                {msg()}
              </p>
            )}
          </Show>
        </div>
      </div>
    </div>
  );
}
