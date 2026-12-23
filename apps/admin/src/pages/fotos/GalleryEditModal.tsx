import type { GalleryCategoryId } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import type { GalleryEditState } from "./createFotosState";
import { GALLERY_CATEGORY_OPTIONS, resolvePreviewUrl } from "./galleryFormatting";

export interface GalleryEditModalProps {
  edit: GalleryEditState;
  apiBaseUrl: string;
}

export function GalleryEditModal(props: GalleryEditModalProps) {
  return (
    <Show when={props.edit.editing()}>
      {(photo) => (
        <div
          role="dialog"
          aria-modal="true"
          class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          onClick={(event) => {
            if (event.target === event.currentTarget) props.edit.close();
          }}
        >
          <form
            onSubmit={(event) => void props.edit.handleSave(event)}
            class="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl"
          >
            <div class="flex items-center justify-between">
              <h2 class="text-lg font-bold text-[#111111]">Editar foto</h2>
              <button
                type="button"
                onClick={() => props.edit.close()}
                class="cursor-pointer rounded-full px-2.5 py-1 text-sm text-[#666666] hover:bg-black/5"
              >
                ✕
              </button>
            </div>

            <div class="mt-4 overflow-hidden rounded-2xl bg-[#f2f2f0]">
              <img
                src={resolvePreviewUrl(photo().urlTablet, props.apiBaseUrl)}
                alt={photo().title.es}
                class="max-h-48 w-full object-cover"
              />
            </div>

            <div class="mt-4 space-y-3.5">
              <div class="grid grid-cols-2 gap-3">
                <div>
                  <label
                    for="fotos-edit-category"
                    class="block text-xs font-semibold text-[#444444]"
                  >
                    Categoría
                  </label>
                  <select
                    id="fotos-edit-category"
                    value={props.edit.category()}
                    onChange={(event) =>
                      props.edit.setCategory(event.currentTarget.value as GalleryCategoryId)
                    }
                    class="mt-1 w-full rounded-xl border border-black/12 bg-white px-3 py-2 text-sm focus:border-[#56ab29] focus:outline-none"
                  >
                    <For each={GALLERY_CATEGORY_OPTIONS}>
                      {(option) => <option value={option.id}>{option.label}</option>}
                    </For>
                  </select>
                </div>

                <div>
                  <label for="fotos-edit-order" class="block text-xs font-semibold text-[#444444]">
                    Orden
                  </label>
                  <input
                    id="fotos-edit-order"
                    type="number"
                    min={0}
                    max={100000}
                    value={props.edit.order()}
                    onInput={(event) => props.edit.setOrder(Number(event.currentTarget.value))}
                    class="mt-1 w-full rounded-xl border border-black/12 bg-white px-3 py-2 text-sm tabular-nums focus:border-[#56ab29] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label for="fotos-edit-title-es" class="block text-xs font-semibold text-[#444444]">
                  Título (ES) *
                </label>
                <input
                  id="fotos-edit-title-es"
                  type="text"
                  required
                  maxLength={200}
                  value={props.edit.titleEs()}
                  onInput={(event) => props.edit.setTitleEs(event.currentTarget.value)}
                  class="mt-1 w-full rounded-xl border border-black/12 bg-white px-3 py-2 text-sm focus:border-[#56ab29] focus:outline-none"
                />
              </div>

              <div>
                <label for="fotos-edit-title-en" class="block text-xs font-semibold text-[#444444]">
                  Título (EN)
                </label>
                <input
                  id="fotos-edit-title-en"
                  type="text"
                  maxLength={200}
                  value={props.edit.titleEn()}
                  onInput={(event) => props.edit.setTitleEn(event.currentTarget.value)}
                  class="mt-1 w-full rounded-xl border border-black/12 bg-white px-3 py-2 text-sm focus:border-[#56ab29] focus:outline-none"
                />
              </div>

              <label class="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-[#111111]">
                <input
                  type="checkbox"
                  checked={props.edit.featured()}
                  onChange={(event) => props.edit.setFeatured(event.currentTarget.checked)}
                  class="h-4 w-4 rounded accent-[#56ab29]"
                />
                <span>★ Destacada en portada (Home)</span>
              </label>

              <Show when={props.edit.error()}>
                {(err) => <p class="text-xs font-semibold text-rose-600">{err()}</p>}
              </Show>

              <div class="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => props.edit.close()}
                  class="cursor-pointer rounded-xl border border-black/12 px-4 py-2 text-sm font-medium text-[#444444] hover:bg-black/5"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={props.edit.saving()}
                  class="cursor-pointer rounded-xl bg-[#56ab29] px-5 py-2 text-sm font-semibold text-white hover:bg-[#36671b] disabled:opacity-60"
                >
                  {props.edit.saving() ? "Guardando..." : "Guardar cambios"}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </Show>
  );
}
