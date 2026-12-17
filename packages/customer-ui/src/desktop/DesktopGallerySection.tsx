import { createMemo, createSignal, For, Show, Suspense } from "solid-js";
import { useCustomerPlatform } from "../CustomerHomePage";
import {
  buildGalleryPhotoSrcSet,
  getGalleryCategoryLabel,
  resolveGalleryUrl,
  selectFeaturedGalleryPhotos,
} from "./galleryCatalog";
import { GalleryLightbox } from "./GalleryLightbox";
import { useGalleryPhotos } from "./galleryPhotosStore";
import { COPY, useLocale } from "./i18n";
import { getPhotosBasePath } from "./treatmentHelpers";

function getBentoTileClass(index: number, total: number): string {
  if (total === 1) return "col-span-2 lg:col-span-12 h-72 sm:h-80 lg:h-96";
  if (total === 2) return "col-span-2 sm:col-span-1 lg:col-span-6 h-72 sm:h-72 lg:h-80";
  if (total === 3) {
    const spans = ["lg:col-span-5", "lg:col-span-4", "lg:col-span-3"];
    return `h-72 sm:h-64 lg:h-72 ${spans[index] ?? "lg:col-span-4"}`;
  }
  if (total === 4) {
    const spans = ["lg:col-span-7", "lg:col-span-5", "lg:col-span-5", "lg:col-span-7"];
    return `h-72 sm:h-64 lg:h-72 ${spans[index] ?? "lg:col-span-6"}`;
  }
  if (total === 5) {
    if (index === 0) return "col-span-2 lg:col-span-6 lg:row-span-2 h-72 sm:h-72 lg:h-full";
    return "lg:col-span-3 h-72 sm:h-64 lg:h-72";
  }
  const spans = [
    "lg:col-span-5",
    "lg:col-span-4",
    "lg:col-span-3",
    "lg:col-span-3",
    "lg:col-span-5",
    "lg:col-span-4",
  ];
  return `h-72 sm:h-64 lg:h-72 ${spans[index % spans.length] ?? "lg:col-span-4"}`;
}

/** Editorial dark Bento photo gallery showcase for the desktop home page, backed by MongoDB. */
export function DesktopGallerySection() {
  const { locale, t } = useLocale();
  const platform = useCustomerPlatform();
  const galleryStore = useGalleryPhotos();
  const [lightboxIndex, setLightboxIndex] = createSignal<number | null>(null);

  const allPhotos = () => galleryStore.photos();
  const featuredPhotos = createMemo(() => selectFeaturedGalleryPhotos(allPhotos()));
  const apiBaseUrl = () => platform().apiBaseUrl;

  return (
    <Suspense>
      <Show when={featuredPhotos().length > 0}>
        <section
          id="gallery"
          class="relative overflow-hidden bg-[#111111] py-20 text-[#eeeeee]"
          aria-labelledby="home-gallery-heading"
        >
          <div
            class="pointer-events-none absolute -top-24 left-1/3 h-80 w-80 rounded-full bg-[#56ab29]/15 blur-3xl"
            aria-hidden="true"
          />
          <div
            class="pointer-events-none absolute -right-24 -bottom-24 h-80 w-80 rounded-full bg-[#d3ff00]/10 blur-3xl"
            aria-hidden="true"
          />

          <div class="relative mx-auto max-w-7xl px-2 sm:px-6 xl:px-8">
            <div class="flex flex-col justify-between gap-6 md:flex-row md:items-end">
              <div class="max-w-2xl">
                <span class="inline-block rounded-full border border-[#d3ff00]/30 bg-[#d3ff00]/10 px-3.5 py-1 text-xs font-semibold tracking-wider text-[#d3ff00] uppercase">
                  {t(COPY.gallery.eyebrow)}
                </span>
                <h2
                  id="home-gallery-heading"
                  class="font-display mt-4 text-3xl leading-none font-bold tracking-tight text-white uppercase md:text-5xl"
                >
                  {t(COPY.gallery.homeTitle)}
                </h2>
                <p class="mt-4 text-sm leading-relaxed text-stone-300 md:text-base">
                  {t(COPY.gallery.homeSubtitle)}
                </p>
              </div>

              <a
                href={getPhotosBasePath(locale())}
                class="inline-flex shrink-0 items-center justify-center gap-2 self-start rounded-xl bg-[#56ab29] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#36671b] md:self-end"
              >
                <span>
                  {t(COPY.gallery.homeCta)} ({allPhotos().length}{" "}
                  {t(COPY.gallery.photosCountSuffix)})
                </span>
                <span aria-hidden="true">→</span>
              </a>
            </div>

            {/* 6-photo editorial Bento grid: horizontal snap carousel on mobile, Bento grid on tablet/desktop */}
            <div class="-mx-2 mt-8 flex snap-x snap-mandatory scroll-px-2 [scrollbar-width:none] gap-3 overflow-x-auto overscroll-x-contain px-2 pb-2 sm:mx-0 sm:mt-10 sm:grid sm:grid-cols-2 sm:gap-4 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-12 [&::-webkit-scrollbar]:hidden">
              <For each={featuredPhotos()}>
                {(photo, index) => (
                  <button
                    type="button"
                    onClick={() => setLightboxIndex(index())}
                    aria-label={`${t(COPY.gallery.openPhotoAria)}: ${t(photo.title)}`}
                    class={`group relative w-[78vw] max-w-[310px] shrink-0 cursor-pointer snap-start overflow-hidden rounded-3xl border border-white/10 bg-stone-900 text-left sm:w-auto sm:max-w-none sm:shrink ${getBentoTileClass(
                      index(),
                      featuredPhotos().length,
                    )}`}
                  >
                    <img
                      src={resolveGalleryUrl(photo.urlTablet, apiBaseUrl())}
                      srcset={buildGalleryPhotoSrcSet(photo, apiBaseUrl())}
                      sizes="(max-width: 640px) 78vw, (max-width: 1024px) 50vw, 33vw"
                      alt={t(photo.title)}
                      loading="lazy"
                      decoding="async"
                      class="card-photo-zoom h-full w-full object-cover"
                    />
                    <div
                      class="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent opacity-80 transition-opacity duration-300 group-hover:opacity-95"
                      aria-hidden="true"
                    />
                    <div class="absolute inset-x-0 bottom-0 flex flex-col gap-1 p-4 sm:p-5">
                      <span class="w-fit rounded-full bg-black/55 px-2.5 py-0.5 text-[10px] font-semibold tracking-wider text-[#d3ff00] uppercase backdrop-blur-sm">
                        {getGalleryCategoryLabel(photo.category, locale())}
                      </span>
                      <span class="line-clamp-2 text-xs font-semibold text-white sm:text-sm">
                        {t(photo.title)}
                      </span>
                    </div>
                  </button>
                )}
              </For>
            </div>
          </div>

          <GalleryLightbox
            photos={featuredPhotos()}
            activeIndex={lightboxIndex()}
            apiBaseUrl={apiBaseUrl()}
            onClose={() => setLightboxIndex(null)}
            onSelectIndex={(next) => setLightboxIndex(next)}
          />
        </section>
      </Show>
    </Suspense>
  );
}
