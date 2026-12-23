import type { AdminGalleryPhoto } from "@in-and-out/domain";
import { Show } from "solid-js";
import { getCategoryLabel, resolvePreviewUrl } from "./galleryFormatting";

export interface GalleryPhotoCardProps {
  photo: AdminGalleryPhoto;
  apiBaseUrl: string;
  isBusy: boolean;
  isConfirmingDelete: boolean;
  onToggleFeatured: (photo: AdminGalleryPhoto) => void;
  onEdit: (photo: AdminGalleryPhoto) => void;
  onRequestDelete: (photoId: string) => void;
  onCancelDelete: () => void;
  onConfirmDelete: (photo: AdminGalleryPhoto) => void;
}

export function GalleryPhotoCard(props: GalleryPhotoCardProps) {
  return (
    <article class="flex flex-col overflow-hidden rounded-3xl border border-black/8 bg-white shadow-2xs transition-shadow hover:shadow-md">
      <div class="relative aspect-[4/3] overflow-hidden bg-[#f2f2f0]">
        <img
          src={resolvePreviewUrl(props.photo.urlTablet, props.apiBaseUrl)}
          alt={props.photo.title.es}
          loading="lazy"
          class="h-full w-full object-cover"
        />
        <div class="absolute top-2.5 left-2.5 flex items-center gap-1.5">
          <span class="rounded-full bg-black/70 px-2.5 py-0.5 text-[10px] font-semibold text-white backdrop-blur-sm">
            {getCategoryLabel(props.photo.category)}
          </span>
          <span class="rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-bold text-[#333333] tabular-nums">
            #{props.photo.order}
          </span>
        </div>
        <button
          type="button"
          disabled={props.isBusy}
          onClick={() => props.onToggleFeatured(props.photo)}
          title={props.photo.featured ? "Quitar de portada" : "Destacar en portada"}
          class={`absolute top-2.5 right-2.5 inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-sm transition-colors ${
            props.photo.featured
              ? "bg-amber-400 text-[#111111] shadow-sm"
              : "bg-black/55 text-white/80 hover:bg-black/80 hover:text-amber-300"
          }`}
        >
          ★
        </button>
      </div>

      <div class="flex flex-1 flex-col justify-between p-4">
        <div>
          <h3 class="line-clamp-2 text-sm font-semibold text-[#111111]">{props.photo.title.es}</h3>
          <p class="mt-1 line-clamp-1 text-xs text-[#777777]">{props.photo.title.en}</p>
          <div class="mt-2 flex items-center gap-2 text-[10px] font-medium text-[#888888]">
            <span class="rounded bg-[#f2f2f0] px-1.5 py-0.5 uppercase">
              {props.photo.storage === "legacy_ftp" ? "FTP" : "DB"}
            </span>
            <span class="truncate font-mono">{props.photo.id}</span>
          </div>
        </div>

        <div class="mt-4 flex items-center justify-between gap-2 border-t border-black/6 pt-3">
          <button
            type="button"
            onClick={() => props.onEdit(props.photo)}
            class="cursor-pointer rounded-lg border border-black/12 px-3 py-1.5 text-xs font-semibold text-[#111111] transition-colors hover:bg-black/5"
          >
            Editar
          </button>

          <Show
            when={props.isConfirmingDelete}
            fallback={
              <button
                type="button"
                onClick={() => props.onRequestDelete(props.photo.id)}
                class="cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold text-rose-600 transition-colors hover:bg-rose-50"
              >
                Eliminar
              </button>
            }
          >
            <div class="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => props.onCancelDelete()}
                class="cursor-pointer rounded-lg px-2 py-1 text-xs text-[#666666] hover:bg-black/5"
              >
                No
              </button>
              <button
                type="button"
                disabled={props.isBusy}
                onClick={() => props.onConfirmDelete(props.photo)}
                class="cursor-pointer rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {props.isBusy ? "..." : "Confirmar"}
              </button>
            </div>
          </Show>
        </div>
      </div>
    </article>
  );
}
