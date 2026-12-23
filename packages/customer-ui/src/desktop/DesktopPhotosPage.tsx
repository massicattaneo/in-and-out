import { createMemo, createSignal, For, Show, Suspense } from "solid-js";
import { useCustomerPlatform } from "../CustomerHomePage";
import {
  buildGalleryPhotoSrcSet,
  GALLERY_CATEGORIES,
  getGalleryCategoryLabel,
  resolveGalleryUrl,
  type GalleryCategoryId,
  type PublicGalleryPhoto,
} from "./galleryCatalog";
import { GalleryLightbox } from "./GalleryLightbox";
import { useGalleryPhotos } from "./galleryPhotosStore";
import { COPY, useLocale } from "./i18n";
import { SeoHead } from "./seo";
import { getBookingBasePath, getLocaleBasePath, getPhotosBasePath } from "./treatmentHelpers";

const PAGE_STEP = 24;

type FilterSelection = "all" | GalleryCategoryId;

interface PhotosHeroSectionProps {
  selectedCategory: FilterSelection;
  totalCount: number;
  categoryCounts: Record<GalleryCategoryId, number>;
  onSelectCategory: (category: FilterSelection) => void;
}

function PhotosHeroSection(props: PhotosHeroSectionProps) {
  const { locale, t } = useLocale();

  return (
    <section class="relative overflow-hidden bg-[#111111] py-16 text-white sm:py-20">
      <div
        class="pointer-events-none absolute -top-24 -right-24 h-96 w-96 rounded-full bg-[#56ab29]/20 blur-3xl"
        aria-hidden="true"
      />
      <div
        class="pointer-events-none absolute -bottom-24 left-1/4 h-72 w-72 rounded-full bg-[#d3ff00]/10 blur-3xl"
        aria-hidden="true"
      />

      <div class="relative mx-auto max-w-7xl px-2 sm:px-6 xl:px-8">
        <nav aria-label="Breadcrumb" class="flex items-center gap-2 text-xs text-stone-400">
          <a href={getLocaleBasePath(locale())} class="transition-colors hover:text-white">
            {t(COPY.gallery.breadcrumbHome)}
          </a>
          <span aria-hidden="true">/</span>
          <span class="text-stone-200">{t(COPY.gallery.pageTitle)}</span>
        </nav>

        <div class="mt-6 max-w-3xl">
          <span class="inline-block rounded-full border border-[#d3ff00]/30 bg-[#d3ff00]/10 px-3.5 py-1 text-xs font-semibold tracking-wider text-[#d3ff00] uppercase">
            {t(COPY.gallery.eyebrow)}
          </span>
          <h1 class="font-display mt-4 text-4xl leading-none font-bold tracking-tight uppercase sm:text-5xl md:text-6xl">
            {t(COPY.gallery.pageTitle)}
          </h1>
          <p class="mt-4 text-sm leading-relaxed text-stone-300 md:text-base">
            {t(COPY.gallery.pageSubtitle)}
          </p>
        </div>

        {/* Category filter pills */}
        <Suspense>
          <div
            class="mt-8 flex flex-wrap gap-2"
            role="tablist"
            aria-label={t(COPY.gallery.pageTitle)}
          >
            <button
              type="button"
              role="tab"
              aria-selected={props.selectedCategory === "all"}
              onClick={() => props.onSelectCategory("all")}
              class={`cursor-pointer rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
                props.selectedCategory === "all"
                  ? "bg-[#d3ff00] text-[#111111]"
                  : "border border-white/15 bg-white/8 text-stone-200 hover:border-white/35 hover:bg-white/15"
              }`}
            >
              {t(COPY.gallery.allFilter)} ({props.totalCount})
            </button>

            <For each={GALLERY_CATEGORIES}>
              {(cat) => (
                <button
                  type="button"
                  role="tab"
                  aria-selected={props.selectedCategory === cat.id}
                  onClick={() => props.onSelectCategory(cat.id)}
                  class={`cursor-pointer rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
                    props.selectedCategory === cat.id
                      ? "bg-[#d3ff00] text-[#111111]"
                      : "border border-white/15 bg-white/8 text-stone-200 hover:border-white/35 hover:bg-white/15"
                  }`}
                >
                  {t(cat.label)} ({props.categoryCounts[cat.id]})
                </button>
              )}
            </For>
          </div>
        </Suspense>
      </div>
    </section>
  );
}

interface PhotosMasonrySectionProps {
  filteredPhotos: PublicGalleryPhoto[];
  visiblePhotos: PublicGalleryPhoto[];
  hasMore: boolean;
  apiBaseUrl?: string;
  onOpenPhoto: (index: number) => void;
  onLoadMore: () => void;
}

function PhotosMasonrySection(props: PhotosMasonrySectionProps) {
  const { locale, t } = useLocale();

  return (
    <section class="mx-auto max-w-7xl px-2 py-12 sm:px-6 xl:px-8">
      <Suspense
        fallback={
          <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            <For each={[1, 2, 3, 4, 5, 6, 7, 8]}>
              {() => <div class="h-64 animate-pulse rounded-3xl bg-black/8" />}
            </For>
          </div>
        }
      >
        <Show
          when={props.filteredPhotos.length > 0}
          fallback={
            <div class="rounded-3xl border border-black/8 bg-white p-12 text-center text-sm text-[#666666]">
              {locale() === "en"
                ? "No photos available in this category yet."
                : "Todavía no hay fotos disponibles en esta categoría."}
            </div>
          }
        >
          <div class="mb-6 flex items-center justify-between text-xs text-[#666666]">
            <span>
              {t(COPY.gallery.showingLabel)}{" "}
              <strong class="text-[#111111]">{props.visiblePhotos.length}</strong>{" "}
              {t(COPY.gallery.ofLabel)}{" "}
              <strong class="text-[#111111]">{props.filteredPhotos.length}</strong>{" "}
              {t(COPY.gallery.photosCountSuffix)}
            </span>
          </div>

          <div class="columns-1 gap-4 space-y-4 sm:columns-2 lg:columns-3 xl:columns-4">
            <For each={props.visiblePhotos}>
              {(photo, index) => (
                <button
                  type="button"
                  onClick={() => props.onOpenPhoto(index())}
                  aria-label={`${t(COPY.gallery.openPhotoAria)}: ${t(photo.title)}`}
                  class="group relative block w-full cursor-pointer break-inside-avoid overflow-hidden rounded-3xl border border-black/8 bg-white text-left shadow-2xs transition-shadow hover:shadow-lg"
                >
                  <img
                    src={resolveGalleryUrl(photo.urlTablet, props.apiBaseUrl)}
                    srcset={buildGalleryPhotoSrcSet(photo, props.apiBaseUrl)}
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, (max-width: 1280px) 33vw, 25vw"
                    alt={t(photo.title)}
                    loading="lazy"
                    decoding="async"
                    class="card-photo-zoom block w-full object-cover"
                  />
                  <div
                    class="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100 group-focus-visible:opacity-100"
                    aria-hidden="true"
                  />
                  <div class="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col gap-1 p-4 opacity-0 transition-opacity duration-300 group-hover:opacity-100 group-focus-visible:opacity-100">
                    <span class="w-fit rounded-full bg-black/60 px-2.5 py-0.5 text-[10px] font-semibold tracking-wider text-[#d3ff00] uppercase backdrop-blur-sm">
                      {getGalleryCategoryLabel(photo.category, locale())}
                    </span>
                    <span class="text-xs font-semibold text-white">{t(photo.title)}</span>
                  </div>
                </button>
              )}
            </For>
          </div>

          <Show when={props.hasMore}>
            <div class="mt-10 flex justify-center">
              <button
                type="button"
                onClick={() => props.onLoadMore()}
                class="inline-flex cursor-pointer items-center justify-center rounded-xl bg-[#111111] px-7 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#56ab29]"
              >
                {t(COPY.gallery.loadMore)} (
                {props.filteredPhotos.length - props.visiblePhotos.length})
              </button>
            </div>
          </Show>
        </Show>
      </Suspense>
    </section>
  );
}

/** Dedicated localized photo gallery page (`/es/fotos` and `/en/photos`) backed by MongoDB. */
export function DesktopPhotosPage() {
  const { locale, t } = useLocale();
  const platform = useCustomerPlatform();
  const galleryStore = useGalleryPhotos();

  const [selectedCategory, setSelectedCategory] = createSignal<FilterSelection>("all");
  const [visibleCount, setVisibleCount] = createSignal(PAGE_STEP);
  const [lightboxIndex, setLightboxIndex] = createSignal<number | null>(null);

  const apiBaseUrl = () => platform().apiBaseUrl;
  const allPhotos = () => galleryStore.photos();

  const categoryCounts = createMemo(() => {
    const counts: Record<GalleryCategoryId, number> = {
      brows: 0,
      centers: 0,
      facials: 0,
      nails: 0,
      parties: 0,
    };
    for (const photo of allPhotos()) {
      counts[photo.category] += 1;
    }
    return counts;
  });

  const filteredPhotos = createMemo(() => {
    const active = selectedCategory();
    if (active === "all") return allPhotos();
    return allPhotos().filter((photo) => photo.category === active);
  });

  const visiblePhotos = createMemo(() => filteredPhotos().slice(0, visibleCount()));
  const hasMore = () => visibleCount() < filteredPhotos().length;

  const selectCategory = (category: FilterSelection) => {
    setSelectedCategory(category);
    setVisibleCount(PAGE_STEP);
    setLightboxIndex(null);
  };

  const jsonLd = createMemo(() => ({
    "@context": "https://schema.org",
    "@type": "ImageGallery",
    name: t(COPY.gallery.pageTitle),
    description: t(COPY.gallery.seoDesc),
    numberOfItems: allPhotos().length,
    image: allPhotos()
      .slice(0, 12)
      .map((photo) => ({
        "@type": "ImageObject",
        contentUrl: resolveGalleryUrl(photo.urlDesktop, apiBaseUrl()),
        name: t(photo.title),
      })),
  }));

  const firstPhotoDesktop = () => {
    const first = allPhotos()[0];
    return first
      ? resolveGalleryUrl(first.urlDesktop, apiBaseUrl())
      : "/assets/images/hero-beauty.jpg";
  };

  return (
    <div class="bg-[#eeeeee] text-[#111111]">
      <SeoHead
        title={t(COPY.gallery.seoTitle)}
        description={t(COPY.gallery.seoDesc)}
        canonicalPath={getPhotosBasePath(locale())}
        alternates={{ es: "/es/fotos", en: "/en/photos" }}
        image={firstPhotoDesktop()}
        jsonLd={jsonLd()}
      />

      {/* Editorial dark hero */}
      <PhotosHeroSection
        selectedCategory={selectedCategory()}
        totalCount={allPhotos().length}
        categoryCounts={categoryCounts()}
        onSelectCategory={selectCategory}
      />

      {/* Responsive Masonry gallery */}
      <PhotosMasonrySection
        filteredPhotos={filteredPhotos()}
        visiblePhotos={visiblePhotos()}
        hasMore={hasMore()}
        apiBaseUrl={apiBaseUrl()}
        onOpenPhoto={(index) => setLightboxIndex(index)}
        onLoadMore={() => setVisibleCount((prev) => prev + PAGE_STEP)}
      />

      {/* Bottom booking CTA */}
      <section class="border-t border-black/8 bg-white py-14">
        <div class="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 px-2 sm:px-6 md:flex-row md:items-center xl:px-8">
          <div>
            <h2 class="font-display text-2xl font-bold tracking-tight uppercase md:text-3xl">
              {t(COPY.gallery.bookBannerTitle)}
            </h2>
            <p class="mt-2 max-w-xl text-sm text-[#666666]">{t(COPY.gallery.bookBannerSubtitle)}</p>
          </div>
          <a
            href={getBookingBasePath(locale())}
            class="inline-flex shrink-0 items-center justify-center rounded-xl bg-[#56ab29] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#36671b]"
          >
            {t(COPY.gallery.bookCta)} →
          </a>
        </div>
      </section>

      <GalleryLightbox
        photos={filteredPhotos()}
        activeIndex={lightboxIndex()}
        apiBaseUrl={apiBaseUrl()}
        onClose={() => setLightboxIndex(null)}
        onSelectIndex={(next) => setLightboxIndex(next)}
      />
    </div>
  );
}
