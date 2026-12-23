import type { GalleryCategoryId } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import type { GalleryUploadState } from "./createGalleryUploadState";
import { GALLERY_CATEGORY_OPTIONS } from "./galleryFormatting";

export interface GalleryUploadPanelProps {
  upload: GalleryUploadState;
}

export function GalleryUploadPanel(props: GalleryUploadPanelProps) {
  return (
    <form
      onSubmit={(event) => void props.upload.handleSubmit(event)}
      class="rounded-3xl border border-black/10 bg-white p-6 shadow-sm"
    >
      <h2 class="text-base font-bold text-[#111111]">Subir nueva foto a la galería</h2>
      <div class="mt-4 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div class="lg:col-span-4">
          <label class="flex h-52 cursor-pointer flex-col items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-black/15 bg-[#f8f8f7] p-4 text-center transition-colors hover:border-[#56ab29]">
            <Show
              when={props.upload.previewUrl()}
              fallback={
                <div class="space-y-1">
                  <div class="text-sm font-semibold text-[#111111]">
                    Haz clic para elegir una imagen
                  </div>
                  <div class="text-xs text-[#777777]">JPEG, PNG o WebP · Máx. 10 MB</div>
                </div>
              }
            >
              {(preview) => (
                <img
                  src={preview()}
                  alt="Vista previa"
                  class="h-full w-full rounded-xl object-contain"
                />
              )}
            </Show>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              class="sr-only"
              onChange={(event) =>
                props.upload.handleFileChange(event.currentTarget.files?.[0] ?? null)
              }
            />
          </label>
          <Show when={props.upload.file()}>
            {(selectedFile) => (
              <div class="mt-2 flex items-center justify-between text-xs text-[#666666]">
                <span class="truncate">{selectedFile().name}</span>
                <button
                  type="button"
                  onClick={() => props.upload.handleFileChange(null)}
                  class="ml-2 shrink-0 cursor-pointer font-semibold text-rose-600 hover:underline"
                >
                  Quitar
                </button>
              </div>
            )}
          </Show>
        </div>

        <div class="space-y-4 lg:col-span-8">
          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label for="fotos-upload-category" class="block text-xs font-semibold text-[#444444]">
                Categoría *
              </label>
              <select
                id="fotos-upload-category"
                value={props.upload.category()}
                onChange={(event) =>
                  props.upload.setCategory(event.currentTarget.value as GalleryCategoryId)
                }
                class="mt-1.5 w-full rounded-xl border border-black/12 bg-white px-3.5 py-2.5 text-sm text-[#111111] focus:border-[#56ab29] focus:outline-none"
              >
                <For each={GALLERY_CATEGORY_OPTIONS}>
                  {(option) => <option value={option.id}>{option.label}</option>}
                </For>
              </select>
            </div>

            <div class="flex items-end pb-2">
              <label class="inline-flex cursor-pointer items-center gap-2.5 text-sm font-medium text-[#111111]">
                <input
                  type="checkbox"
                  checked={props.upload.featured()}
                  onChange={(event) => props.upload.setFeatured(event.currentTarget.checked)}
                  class="h-4 w-4 rounded accent-[#56ab29]"
                />
                <span>★ Destacada en portada (Home)</span>
              </label>
            </div>
          </div>

          <div>
            <label for="fotos-upload-title-es" class="block text-xs font-semibold text-[#444444]">
              Título / pie de foto (Español) *
            </label>
            <input
              id="fotos-upload-title-es"
              type="text"
              required
              maxLength={200}
              value={props.upload.titleEs()}
              onInput={(event) => props.upload.setTitleEs(event.currentTarget.value)}
              placeholder="Ej. Diseño de cejas Nanobrows y depilación con hilo"
              class="mt-1.5 w-full rounded-xl border border-black/12 bg-white px-3.5 py-2.5 text-sm text-[#111111] focus:border-[#56ab29] focus:outline-none"
            />
          </div>

          <div>
            <label for="fotos-upload-title-en" class="block text-xs font-semibold text-[#444444]">
              Título / pie de foto (Inglés — opcional)
            </label>
            <input
              id="fotos-upload-title-en"
              type="text"
              maxLength={200}
              value={props.upload.titleEn()}
              onInput={(event) => props.upload.setTitleEn(event.currentTarget.value)}
              placeholder="Si se deja vacío, se usará el título en español"
              class="mt-1.5 w-full rounded-xl border border-black/12 bg-white px-3.5 py-2.5 text-sm text-[#111111] focus:border-[#56ab29] focus:outline-none"
            />
          </div>

          <Show when={props.upload.error()}>
            {(err) => <p class="text-xs font-semibold text-rose-600">{err()}</p>}
          </Show>

          <div class="flex items-center justify-end gap-3 pt-1">
            <button
              type="button"
              onClick={() => props.upload.cancel()}
              class="cursor-pointer rounded-xl border border-black/12 px-4 py-2 text-sm font-medium text-[#444444] hover:bg-black/5"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={props.upload.uploading()}
              class="cursor-pointer rounded-xl bg-[#56ab29] px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#36671b] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {props.upload.uploading() ? "Generando resoluciones..." : "Subir y publicar"}
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}
