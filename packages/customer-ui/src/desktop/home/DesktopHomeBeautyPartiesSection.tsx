import { createEffect, createSignal, For, Show, Suspense } from "solid-js";
import { useCustomerPlatform } from "../../CustomerHomePage";
import { useBeautyParties } from "../beautyPartiesStore";
import {
  getBeautyPartiesBasePath,
  getBeautyPartyHref,
  getLocalizedBeautyPartyTitle,
} from "../beautyPartyHelpers";
import { COPY, useLocale } from "../i18n";
import { formatEuroPrice } from "../treatmentHelpers";
import { useTreatments } from "../treatmentsStore";
import {
  buildBeautyMosaicSlots,
  MOSAIC_FALLBACK_IMAGES,
  type MosaicTileItem,
} from "./beautyPartiesMosaic";

function MosaicTile(props: { item: MosaicTileItem; containerClass: string; aspectClass: string }) {
  const [errored, setErrored] = createSignal(false);

  createEffect(() => {
    void props.item.src;
    setErrored(false);
  });

  const img = () => (
    <img
      src={errored() ? props.item.fallback : props.item.src}
      alt={props.item.alt}
      loading="lazy"
      decoding="async"
      onError={() => {
        if (!errored() && props.item.src !== props.item.fallback) {
          setErrored(true);
        }
      }}
      class={`card-photo-zoom w-full object-cover ${props.aspectClass}`}
    />
  );

  return (
    <Show
      when={props.item.href}
      fallback={
        <div class={`group overflow-hidden rounded-3xl ${props.containerClass}`}>{img()}</div>
      }
    >
      {(href) => (
        <a href={href()} class={`group block overflow-hidden rounded-3xl ${props.containerClass}`}>
          {img()}
        </a>
      )}
    </Show>
  );
}

function FallbackBeautyMosaicTiles() {
  return (
    <>
      <MosaicTile
        item={{
          src: MOSAIC_FALLBACK_IMAGES[0].fallback,
          fallback: MOSAIC_FALLBACK_IMAGES[0].fallback,
          alt: MOSAIC_FALLBACK_IMAGES[0].alt,
        }}
        containerClass="col-span-2"
        aspectClass="aspect-[16/9]"
      />
      <MosaicTile
        item={{
          src: MOSAIC_FALLBACK_IMAGES[1].fallback,
          fallback: MOSAIC_FALLBACK_IMAGES[1].fallback,
          alt: MOSAIC_FALLBACK_IMAGES[1].alt,
        }}
        containerClass=""
        aspectClass="aspect-[4/3]"
      />
      <MosaicTile
        item={{
          src: MOSAIC_FALLBACK_IMAGES[2].fallback,
          fallback: MOSAIC_FALLBACK_IMAGES[2].fallback,
          alt: MOSAIC_FALLBACK_IMAGES[2].alt,
        }}
        containerClass=""
        aspectClass="aspect-[4/3]"
      />
    </>
  );
}

function LiveBeautyMosaicTiles() {
  const { locale } = useLocale();
  const platform = useCustomerPlatform();
  const beautyPartiesStore = useBeautyParties();
  const treatmentsStore = useTreatments();

  const slots = () =>
    buildBeautyMosaicSlots({
      beautyParties: beautyPartiesStore.beautyParties(),
      getTreatments: () => treatmentsStore.treatments(),
      locale: locale(),
      apiBaseUrl: platform().apiBaseUrl,
    });

  return (
    <>
      <MosaicTile item={slots()[0]} containerClass="col-span-2" aspectClass="aspect-[16/9]" />
      <MosaicTile item={slots()[1]} containerClass="" aspectClass="aspect-[4/3]" />
      <MosaicTile item={slots()[2]} containerClass="" aspectClass="aspect-[4/3]" />
    </>
  );
}

/** Beauty parties editorial mosaic and pack links on the desktop home page. */
export function DesktopHomeBeautyPartiesSection() {
  const { locale, t } = useLocale();
  const beautyPartiesStore = useBeautyParties();

  return (
    <section id="beauty-parties" class="bg-white py-20">
      <div class="mx-auto grid max-w-7xl grid-cols-1 items-center gap-12 px-2 sm:px-6 lg:grid-cols-12 xl:px-8">
        <div class="grid grid-cols-2 gap-4 lg:col-span-7">
          <Suspense fallback={<FallbackBeautyMosaicTiles />}>
            <LiveBeautyMosaicTiles />
          </Suspense>
        </div>

        <div class="lg:col-span-5">
          <span class="inline-block rounded-full bg-[#feaeff]/35 px-3.5 py-1 text-xs font-semibold tracking-wider text-[#111111] uppercase">
            {t(COPY.parties.eyebrow)}
          </span>
          <h2 class="font-display mt-4 text-3xl leading-tight font-bold tracking-tight uppercase md:text-4xl">
            {t(COPY.parties.title)}
          </h2>
          <p class="mt-4 text-sm leading-relaxed text-[#7d7d7d] md:text-base">
            {t(COPY.parties.subtitle)}
          </p>
          <p class="mt-4 text-xs font-medium tracking-wider text-[#36671b] uppercase">
            {t(COPY.parties.galleryCaption)}
          </p>
          <Suspense>
            <Show when={beautyPartiesStore.beautyParties().length > 0}>
              <div class="mt-4 flex flex-wrap gap-2">
                <For each={beautyPartiesStore.beautyParties()}>
                  {(party) => (
                    <a
                      href={getBeautyPartyHref(party, beautyPartiesStore.beautyParties(), locale())}
                      class="inline-flex items-center gap-1.5 rounded-full border border-black/10 bg-[#f7f7f6] px-3 py-1.5 text-xs font-semibold text-[#111111] transition-colors hover:border-[#56ab29] hover:bg-[#d3edc4]/45 hover:text-[#36671b]"
                    >
                      <span>{getLocalizedBeautyPartyTitle(party, locale())}</span>
                      <span class="text-[#36671b] tabular-nums">
                        · {formatEuroPrice(party.price)}
                      </span>
                    </a>
                  )}
                </For>
              </div>
            </Show>
          </Suspense>
          <div class="mt-7">
            <a
              href={getBeautyPartiesBasePath(locale())}
              class="inline-flex items-center justify-center rounded-xl bg-[#111111] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#56ab29]"
            >
              {t(COPY.parties.cta)} →
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
