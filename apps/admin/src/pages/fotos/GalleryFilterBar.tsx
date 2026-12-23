import type { AdminGalleryPhoto } from "@in-and-out/domain";
import { For } from "solid-js";
import type { GalleryFiltersState } from "./createFotosState";
import { GALLERY_CATEGORY_OPTIONS } from "./galleryFormatting";

export interface GalleryFilterBarProps {
  photos: AdminGalleryPhoto[];
  filters: GalleryFiltersState;
}

export function GalleryFilterBar(props: GalleryFilterBarProps) {
  return (
    <div class="flex flex-col gap-3 rounded-3xl border border-black/8 bg-white p-4 shadow-2xs md:flex-row md:items-center md:justify-between">
      <div class="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => props.filters.setCategoryFilter("all")}
          class={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
            props.filters.categoryFilter() === "all"
              ? "bg-[#111111] text-white"
              : "bg-[#f2f2f0] text-[#444444] hover:bg-[#e5e5e2]"
          }`}
        >
          Todas ({props.photos.length})
        </button>
        <For each={GALLERY_CATEGORY_OPTIONS}>
          {(option) => {
            const count = () => props.photos.filter((photo) => photo.category === option.id).length;
            return (
              <button
                type="button"
                onClick={() => props.filters.setCategoryFilter(option.id)}
                class={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  props.filters.categoryFilter() === option.id
                    ? "bg-[#111111] text-white"
                    : "bg-[#f2f2f0] text-[#444444] hover:bg-[#e5e5e2]"
                }`}
              >
                {option.label} ({count()})
              </button>
            );
          }}
        </For>
      </div>

      <div class="flex flex-wrap items-center gap-3">
        <label class="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-[#444444]">
          <input
            type="checkbox"
            checked={props.filters.onlyFeatured()}
            onChange={(event) => props.filters.setOnlyFeatured(event.currentTarget.checked)}
            class="h-3.5 w-3.5 rounded accent-[#56ab29]"
          />
          <span>Solo portada (★)</span>
        </label>

        <input
          type="search"
          value={props.filters.search()}
          onInput={(event) => props.filters.setSearch(event.currentTarget.value)}
          placeholder="Buscar título o ID..."
          class="w-full rounded-xl border border-black/12 bg-[#f8f8f7] px-3.5 py-2 text-xs text-[#111111] focus:border-[#56ab29] focus:bg-white focus:outline-none sm:w-56"
        />
      </div>
    </div>
  );
}
