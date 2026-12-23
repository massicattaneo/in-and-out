import type { AdminApiClient } from "@in-and-out/api-client";
import { For, Show } from "solid-js";
import { createFotosState } from "./fotos/createFotosState";
import { GalleryEditModal } from "./fotos/GalleryEditModal";
import { GalleryFilterBar } from "./fotos/GalleryFilterBar";
import { GalleryPhotoCard } from "./fotos/GalleryPhotoCard";
import { GalleryUploadPanel } from "./fotos/GalleryUploadPanel";

export interface FotosPageProps {
  adminClient: AdminApiClient;
  apiBaseUrl: string;
}

export function FotosPage(props: FotosPageProps) {
  const state = createFotosState({
    getAdminClient: () => props.adminClient,
    getApiBaseUrl: () => props.apiBaseUrl,
  });

  return (
    <section aria-label="Galería de fotos" class="h-full overflow-y-auto bg-[#eeeeee] p-4 md:p-6">
      <div class="mx-auto max-w-7xl space-y-6 pb-8">
        <div class="flex flex-col justify-between gap-4 rounded-3xl border border-black/8 bg-white p-6 shadow-2xs sm:flex-row sm:items-center">
          <div>
            <div class="flex items-center gap-2.5">
              <h1 class="text-2xl font-bold tracking-tight text-[#111111]">Galería de fotos</h1>
              <span class="rounded-full bg-[#e6f4dd] px-2.5 py-0.5 text-xs font-semibold text-[#36671b] tabular-nums">
                {state.photos().length} fotos
              </span>
              <span class="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800 tabular-nums">
                ★ {state.featuredCount()} en portada
              </span>
            </div>
            <p class="mt-1 text-sm text-[#666666]">
              Al subir una foto se generan automáticamente 3 resoluciones optimizadas (480px móvil,
              960px tablet y 1600px escritorio). Las fotos marcadas con ★ aparecen en el mosaico de
              la portada web.
            </p>
          </div>

          <button
            type="button"
            onClick={() => state.upload.toggleOpen()}
            class="inline-flex shrink-0 cursor-pointer items-center justify-center rounded-xl bg-[#111111] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#56ab29]"
          >
            {state.upload.open() ? "Cerrar subida" : "+ Subir foto"}
          </button>
        </div>

        <Show when={state.bannerSuccess()}>
          {(msg) => (
            <div class="flex items-center justify-between gap-3 rounded-2xl border border-[#56ab29]/30 bg-[#e6f4dd] px-4 py-3 text-sm font-medium text-[#2c5716]">
              <span>{msg()}</span>
              <button
                type="button"
                onClick={() => state.setBannerSuccess(null)}
                class="cursor-pointer text-xs font-semibold underline"
              >
                Cerrar
              </button>
            </div>
          )}
        </Show>

        <Show when={state.loadError()}>
          {(err) => (
            <div class="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
              {err()}
            </div>
          )}
        </Show>

        <Show when={state.upload.open()}>
          <GalleryUploadPanel upload={state.upload} />
        </Show>

        <GalleryFilterBar photos={state.photos()} filters={state.filters} />

        <Show
          when={!state.loading()}
          fallback={
            <div class="rounded-3xl border border-black/8 bg-white p-12 text-center text-sm text-[#777777]">
              Cargando galería de fotos...
            </div>
          }
        >
          <Show
            when={state.filters.filteredPhotos().length > 0}
            fallback={
              <div class="rounded-3xl border border-black/8 bg-white p-12 text-center text-sm text-[#777777]">
                No hay fotos que coincidan con los filtros seleccionados.
              </div>
            }
          >
            <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              <For each={state.filters.filteredPhotos()}>
                {(photo) => (
                  <GalleryPhotoCard
                    photo={photo}
                    apiBaseUrl={props.apiBaseUrl}
                    isBusy={state.actions.busyId() === photo.id}
                    isConfirmingDelete={state.actions.confirmDeleteId() === photo.id}
                    onToggleFeatured={(item) => void state.actions.handleToggleFeatured(item)}
                    onEdit={state.edit.open}
                    onRequestDelete={state.actions.setConfirmDeleteId}
                    onCancelDelete={() => state.actions.setConfirmDeleteId(null)}
                    onConfirmDelete={(item) => void state.actions.handleDelete(item)}
                  />
                )}
              </For>
            </div>
          </Show>
        </Show>

        <GalleryEditModal edit={state.edit} apiBaseUrl={props.apiBaseUrl} />
      </div>
    </section>
  );
}
