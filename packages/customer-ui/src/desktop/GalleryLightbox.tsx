import { createEffect, onCleanup, Show } from "solid-js";
import { isServer } from "solid-js/web";
import {
  getGalleryCategoryLabel,
  resolveGalleryUrl,
  type PublicGalleryPhoto,
} from "./galleryCatalog";
import { COPY, useLocale } from "./i18n";
import { getBookingBasePath } from "./treatmentHelpers";

export interface GalleryLightboxProps {
  photos: readonly PublicGalleryPhoto[];
  activeIndex: number | null;
  apiBaseUrl?: string;
  onClose: () => void;
  onSelectIndex: (index: number) => void;
}

/** Full-screen accessible photo lightbox with keyboard navigation, swipe gestures, and booking CTA. */
export function GalleryLightbox(props: GalleryLightboxProps) {
  const { locale, t } = useLocale();
  let touchStartX: number | null = null;

  const currentPhoto = () => {
    const idx = props.activeIndex;
    if (idx === null || idx < 0 || idx >= props.photos.length) return null;
    return props.photos[idx] ?? null;
  };

  const goPrev = () => {
    const idx = props.activeIndex;
    if (idx === null || props.photos.length <= 1) return;
    props.onSelectIndex((idx - 1 + props.photos.length) % props.photos.length);
  };

  const goNext = () => {
    const idx = props.activeIndex;
    if (idx === null || props.photos.length <= 1) return;
    props.onSelectIndex((idx + 1) % props.photos.length);
  };

  createEffect(() => {
    if (isServer || props.activeIndex === null) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        props.onClose();
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        goPrev();
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        goNext();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    onCleanup(() => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    });
  });

  return (
    <Show when={currentPhoto()}>
      {(photo) => (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t(photo().title)}
          class="fixed inset-0 z-50 flex flex-col justify-between bg-black/92 p-4 text-white backdrop-blur-md sm:p-6"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              props.onClose();
            }
          }}
          onTouchStart={(event) => {
            touchStartX = event.touches[0]?.clientX ?? null;
          }}
          onTouchEnd={(event) => {
            if (touchStartX === null) return;
            const endX = event.changedTouches[0]?.clientX ?? touchStartX;
            const deltaX = endX - touchStartX;
            touchStartX = null;
            if (Math.abs(deltaX) < 40) return;
            if (deltaX > 0) {
              goPrev();
            } else {
              goNext();
            }
          }}
        >
          {/* Top bar */}
          <div class="mx-auto flex w-full max-w-6xl items-center justify-between gap-4">
            <div class="flex items-center gap-3">
              <span class="rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-semibold tracking-wider text-[#d3ff00] uppercase">
                {getGalleryCategoryLabel(photo().category, locale())}
              </span>
              <span class="text-xs font-medium text-stone-300 tabular-nums">
                {(props.activeIndex ?? 0) + 1} / {props.photos.length}
              </span>
            </div>

            <button
              type="button"
              onClick={props.onClose}
              aria-label={t(COPY.gallery.closeLightbox)}
              class="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-white/10 text-lg text-white transition-colors hover:border-white/40 hover:bg-white/20"
            >
              ✕
            </button>
          </div>

          {/* Main image stage */}
          <div class="relative mx-auto my-4 flex w-full max-w-6xl flex-1 items-center justify-center overflow-hidden">
            <Show when={props.photos.length > 1}>
              <button
                type="button"
                onClick={goPrev}
                aria-label={t(COPY.gallery.prevPhoto)}
                class="absolute left-0 z-10 inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-white/20 bg-black/60 text-xl text-white backdrop-blur-sm transition-colors hover:border-[#d3ff00]/60 hover:bg-black/80 sm:left-2"
              >
                ‹
              </button>
            </Show>

            <img
              src={resolveGalleryUrl(photo().urlDesktop, props.apiBaseUrl)}
              alt={t(photo().title)}
              class="max-h-[72dvh] max-w-full rounded-2xl object-contain shadow-2xl select-none"
            />

            <Show when={props.photos.length > 1}>
              <button
                type="button"
                onClick={goNext}
                aria-label={t(COPY.gallery.nextPhoto)}
                class="absolute right-0 z-10 inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-white/20 bg-black/60 text-xl text-white backdrop-blur-sm transition-colors hover:border-[#d3ff00]/60 hover:bg-black/80 sm:right-2"
              >
                ›
              </button>
            </Show>
          </div>

          {/* Caption + booking CTA */}
          <div class="mx-auto flex w-full max-w-6xl flex-col items-start justify-between gap-3 border-t border-white/10 pt-4 sm:flex-row sm:items-center">
            <p class="text-sm font-medium text-stone-100 sm:text-base">{t(photo().title)}</p>
            <a
              href={getBookingBasePath(locale())}
              onClick={props.onClose}
              class="inline-flex shrink-0 items-center justify-center rounded-xl bg-[#56ab29] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#36671b]"
            >
              {t(COPY.gallery.bookCta)} →
            </a>
          </div>
        </div>
      )}
    </Show>
  );
}
