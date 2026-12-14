import type { NewsDetail } from "@in-and-out/domain";
import { useParams } from "@solidjs/router";
import {
  createEffect,
  createMemo,
  createResource,
  createSignal,
  For,
  Show,
  Suspense,
} from "solid-js";
import { isServer } from "solid-js/web";
import { useCustomerPlatform } from "../CustomerHomePage";
import {
  extractHighlightBody,
  formatHighlightDate,
  formatHighlightExcerpt,
  getHighlightFallbackImage,
  getLocalizedNewsDescription,
  getLocalizedNewsTitle,
  getNewsHref,
  getNewsItemSlug,
  resolveHighlightImage,
} from "./highlightHelpers";
import { useHomeHighlights } from "./homeHighlightsStore";
import { COPY, useLocale } from "./i18n";
import { SeoHead } from "./seo";
import { getLocaleBasePath, getNewsBasePath, getTreatmentsBasePath } from "./treatmentHelpers";

export interface DesktopNewsDetailPageProps {
  newsSlug?: string;
  initialNewsDetail?: NewsDetail;
  fetchNewsBySlug?: (slug: string) => Promise<NewsDetail | null>;
  onBookClick?: (context?: string) => void;
}

function DesktopNewsDetailPageContent(props: DesktopNewsDetailPageProps) {
  const { locale, t } = useLocale();
  const platform = useCustomerPlatform();
  const highlightsStore = useHomeHighlights();

  const newsSlug = () => props.newsSlug ?? "";
  const cachedDetail = () =>
    props.initialNewsDetail !== undefined
      ? props.initialNewsDetail
      : !isServer && newsSlug()
        ? highlightsStore.getCachedNewsDetail(newsSlug())
        : null;

  const shouldFetch = () => {
    if (props.initialNewsDetail !== undefined) return false;
    if (!newsSlug()) return false;
    if (!isServer && cachedDetail() !== null) return false;
    return Boolean(props.fetchNewsBySlug ?? platform().apiClient);
  };

  const [resource, { refetch }] = createResource(
    () => (shouldFetch() ? newsSlug() : false),
    async (slug) => {
      if (!slug) return null;
      if (props.fetchNewsBySlug) return props.fetchNewsBySlug(slug);
      const client = platform().apiClient;
      if (!client) return null;
      try {
        return await client.news.bySlug.query({ slug });
      } catch (err) {
        if (err && typeof err === "object" && "data" in err) {
          const code = (err as { data?: { code?: string } }).data?.code;
          if (code === "NOT_FOUND") return null;
        }
        throw err;
      }
    },
  );

  // Sync resolved detail under ES and EN slugs so locale switches render immediately without flashing.
  createEffect(() => {
    if (isServer || props.initialNewsDetail !== undefined) return;
    if (resource.error) return;
    const resolved = resource.latest;
    if (!resolved) return;
    const allItems = [resolved.item, ...resolved.related];
    const slugKeys = [
      newsSlug(),
      resolved.slug,
      resolved.slugs?.es ?? "",
      resolved.slugs?.en ?? "",
      getNewsItemSlug(resolved.item, allItems, "es"),
      getNewsItemSlug(resolved.item, allItems, "en"),
    ].filter(Boolean);
    highlightsStore.setCachedNewsDetail(slugKeys, resolved);
  });

  // Read resource() on SSR so renderToStringAsync waits, and .latest on client so Suspense never blanks the page.
  const detail = (): NewsDetail | null | undefined => {
    if (props.initialNewsDetail !== undefined) return props.initialNewsDetail;
    const cached = cachedDetail();
    if (cached) return cached;
    if (!shouldFetch()) return null;
    if (isServer) {
      return resource.error ? undefined : resource();
    }
    return resource.error ? undefined : resource.latest;
  };

  const isLoading = () =>
    props.initialNewsDetail === undefined &&
    cachedDetail() === null &&
    shouldFetch() &&
    resource.loading &&
    resource.latest === undefined;
  const hasError = () =>
    props.initialNewsDetail === undefined &&
    cachedDetail() === null &&
    shouldFetch() &&
    Boolean(resource.error);

  const item = () => detail()?.item;
  const related = () => detail()?.related ?? [];
  const esSlug = () => {
    const d = detail();
    if (d?.slugs?.es) return d.slugs.es;
    const current = item();
    return current ? getNewsItemSlug(current, [current, ...related()], "es") : newsSlug();
  };
  const enSlug = () => {
    const d = detail();
    if (d?.slugs?.en) return d.slugs.en;
    const current = item();
    return current ? getNewsItemSlug(current, [current, ...related()], "en") : newsSlug();
  };
  const canonicalSlug = () => (locale() === "en" ? enSlug() : esSlug());

  const displayTitle = () => {
    const current = item();
    return current ? getLocalizedNewsTitle(current, locale()) : "";
  };

  const displayDescription = () => {
    const current = item();
    return current ? getLocalizedNewsDescription(current, locale()) : "";
  };

  const fallbackImage = getHighlightFallbackImage("news", 0);
  const resolvedSrc = () => {
    const current = item();
    return current
      ? resolveHighlightImage(current.photo, "news", 0, platform().apiBaseUrl)
      : fallbackImage;
  };
  const [imgSrc, setImgSrc] = createSignal(resolvedSrc());
  createEffect(() => {
    setImgSrc(resolvedSrc());
  });

  const body = createMemo(() => {
    const desc = displayDescription();
    return desc ? extractHighlightBody(desc) : { paragraphs: [], links: [] };
  });

  const seoDescription = () => {
    const title = displayTitle();
    const desc = displayDescription();
    if (!title) return t(COPY.newsPage.seoDesc);
    const cleaned = formatHighlightExcerpt(desc, title);
    if (!cleaned) return title;
    return cleaned.length > 160 ? `${cleaned.slice(0, 157).trimEnd()}...` : cleaned;
  };

  const canonicalPath = () => `${getNewsBasePath(locale())}/${canonicalSlug()}`;

  const jsonLd = createMemo(() => {
    const current = item();
    if (!current) return undefined;
    return {
      "@context": "https://schema.org",
      "@type": "NewsArticle",
      headline: displayTitle(),
      datePublished: new Date(current.date).toISOString(),
      description: seoDescription(),
      image: resolvedSrc(),
      publisher: {
        "@type": "BeautySalon",
        name: "In&Out Belleza",
      },
    };
  });

  return (
    <>
      <Show when={item()}>
        <SeoHead
          title={`${displayTitle()} · ${t(COPY.newsPage.breadcrumb)} | In&Out Belleza Málaga`}
          description={seoDescription()}
          canonicalPath={canonicalPath()}
          alternates={{
            es: `${getNewsBasePath("es")}/${esSlug()}`,
            en: `${getNewsBasePath("en")}/${enSlug()}`,
          }}
          image={resolvedSrc()}
          ogType="article"
          jsonLd={jsonLd()}
        />
      </Show>

      <section class="relative overflow-hidden bg-[#111111] py-10 text-white md:py-12">
        <div
          class="pointer-events-none absolute -top-24 -right-24 h-80 w-80 rounded-full bg-[#56ab29]/20 blur-3xl"
          aria-hidden="true"
        />
        <div class="relative mx-auto max-w-5xl px-2 sm:px-6 xl:px-8">
          <nav
            aria-label="Breadcrumb"
            class="flex flex-wrap items-center gap-2 text-xs text-stone-400"
          >
            <a href={getLocaleBasePath(locale())} class="transition-colors hover:text-white">
              {t(COPY.categories.homeBreadcrumb)}
            </a>
            <span aria-hidden="true">/</span>
            <a href={getNewsBasePath(locale())} class="transition-colors hover:text-white">
              {t(COPY.newsPage.breadcrumb)}
            </a>
            <Show when={item()}>
              <>
                <span aria-hidden="true">/</span>
                <span class="text-[#d3ff00]">{displayTitle()}</span>
              </>
            </Show>
          </nav>
        </div>
      </section>

      <section class="mx-auto max-w-5xl px-2 py-12 sm:px-6 xl:px-8">
        <Show
          when={!hasError()}
          fallback={
            <div class="rounded-3xl border border-red-200 bg-white p-10 text-center">
              <p class="text-sm font-medium text-red-700">{t(COPY.newsPage.error)}</p>
              <button
                type="button"
                onClick={() => void refetch()}
                class="mt-4 cursor-pointer rounded-xl bg-[#111111] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#56ab29]"
              >
                {t(COPY.newsPage.retry)}
              </button>
            </div>
          }
        >
          <Show
            when={!isLoading()}
            fallback={
              <div
                aria-busy="true"
                class="overflow-hidden rounded-3xl border border-black/8 bg-white shadow-xs"
              >
                <div class="aspect-[16/8] w-full animate-pulse bg-stone-200" />
                <div class="space-y-4 p-6 md:p-10">
                  <div class="h-4 w-36 animate-pulse rounded bg-stone-200" />
                  <div class="h-8 w-2/3 animate-pulse rounded bg-stone-200" />
                  <div class="h-4 w-full animate-pulse rounded bg-stone-100" />
                  <div class="h-4 w-5/6 animate-pulse rounded bg-stone-100" />
                </div>
              </div>
            }
          >
            <Show
              when={item()}
              fallback={
                <div class="rounded-3xl border border-black/8 bg-white p-10 text-center">
                  <h1 class="font-display text-2xl font-bold text-[#111111] uppercase">
                    {t(COPY.newsPage.notFoundTitle)}
                  </h1>
                  <p class="mt-2 text-sm text-[#7d7d7d]">{t(COPY.newsPage.notFoundDesc)}</p>
                  <div class="mt-6 flex justify-center">
                    <a
                      href={getNewsBasePath(locale())}
                      class="inline-flex items-center gap-2 rounded-xl bg-[#111111] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#56ab29]"
                    >
                      <span aria-hidden="true">←</span>
                      <span>{t(COPY.newsPage.backToNews)}</span>
                    </a>
                  </div>
                </div>
              }
            >
              {(current) => (
                <>
                  <article class="overflow-hidden rounded-3xl border border-black/8 bg-white shadow-xs">
                    <div class="relative aspect-[16/8] w-full overflow-hidden bg-[#111111]">
                      <img
                        src={imgSrc()}
                        alt={displayTitle()}
                        onError={() => {
                          if (imgSrc() !== fallbackImage) {
                            setImgSrc(fallbackImage);
                          }
                        }}
                        class="h-full w-full object-cover"
                      />
                      <div class="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
                      <div class="absolute bottom-5 left-6 flex flex-wrap items-center gap-2.5 md:left-10">
                        <span class="rounded-full bg-[#d3ff00] px-3 py-1 text-[11px] font-bold tracking-wide text-[#111111] uppercase">
                          {t(COPY.promos.newsBadge)}
                        </span>
                        <time
                          datetime={new Date(current().date).toISOString()}
                          class="rounded-full bg-black/65 px-3 py-1 text-xs font-medium text-white backdrop-blur-xs"
                        >
                          {formatHighlightDate(current().date, locale())}
                        </time>
                      </div>
                    </div>

                    <div class="p-6 md:p-10">
                      <a
                        href={getNewsBasePath(locale())}
                        class="inline-flex items-center gap-1.5 text-xs font-semibold text-[#36671b] transition-colors hover:text-[#111111]"
                      >
                        <span aria-hidden="true">←</span>
                        <span>{t(COPY.newsPage.backToNews)}</span>
                      </a>

                      <h1 class="font-display mt-3 text-3xl font-bold tracking-tight text-[#111111] uppercase md:text-4xl">
                        {displayTitle()}
                      </h1>

                      <Show when={body().paragraphs.length > 0}>
                        <div class="mt-6 space-y-4 text-sm leading-relaxed text-stone-700 md:text-base">
                          <For each={body().paragraphs}>{(para) => <p>{para}</p>}</For>
                        </div>
                      </Show>

                      <Show when={body().links.length > 0}>
                        <div class="mt-6 flex flex-wrap gap-2.5">
                          <For each={body().links}>
                            {(link) => (
                              <a
                                href={link.href}
                                target={link.external ? "_blank" : undefined}
                                rel={link.external ? "noopener noreferrer" : undefined}
                                class="inline-flex items-center gap-1.5 rounded-xl border border-black/15 bg-[#f7f7f6] px-4 py-2.5 text-xs font-semibold text-[#111111] transition-colors hover:border-[#56ab29] hover:text-[#36671b]"
                              >
                                <span>{link.label}</span>
                                <span aria-hidden="true">→</span>
                              </a>
                            )}
                          </For>
                        </div>
                      </Show>

                      <div class="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-black/10 pt-6">
                        <a
                          href={getTreatmentsBasePath(locale())}
                          class="inline-flex min-h-11 items-center justify-center rounded-xl border border-black/15 px-5 py-2.5 text-xs font-semibold text-[#111111] transition-colors hover:bg-stone-100"
                        >
                          {t(COPY.promos.exploreTreatments)}
                        </a>

                        <Show
                          when={props.onBookClick}
                          fallback={
                            <a
                              href={`${getLocaleBasePath(locale())}#centers`}
                              class="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#56ab29] px-6 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#36671b]"
                            >
                              {t(COPY.promos.bookAppointment)}
                            </a>
                          }
                        >
                          {(handler) => (
                            <button
                              type="button"
                              onClick={() => handler()(current().id)}
                              class="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-xl bg-[#56ab29] px-6 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#36671b]"
                            >
                              {t(COPY.promos.bookAppointment)}
                            </button>
                          )}
                        </Show>
                      </div>
                    </div>
                  </article>

                  <Show when={related().length > 0}>
                    <div class="mt-14">
                      <div class="flex flex-col justify-between gap-2 md:flex-row md:items-end">
                        <div>
                          <p class="text-xs font-semibold tracking-[0.2em] text-[#36671b] uppercase">
                            {t(COPY.newsPage.relatedEyebrow)}
                          </p>
                          <h2 class="font-display mt-2 text-2xl font-bold tracking-tight text-[#111111] uppercase md:text-3xl">
                            {t(COPY.newsPage.relatedTitle)}
                          </h2>
                        </div>
                        <a
                          href={getNewsBasePath(locale())}
                          class="text-sm font-semibold text-[#111111] underline decoration-[#56ab29] decoration-2 underline-offset-4 hover:text-[#36671b]"
                        >
                          {t(COPY.promos.viewAll)} →
                        </a>
                      </div>

                      <div class="mt-6 grid grid-cols-1 gap-3 sm:gap-6 md:grid-cols-3">
                        <For each={related()}>
                          {(other) => {
                            const otherTitle = () => getLocalizedNewsTitle(other, locale());
                            const otherDesc = () => getLocalizedNewsDescription(other, locale());
                            return (
                              <a
                                href={getNewsHref(other, locale(), [current(), ...related()])}
                                class="group flex flex-col justify-between rounded-3xl border border-black/8 bg-white p-5 shadow-2xs transition-all hover:-translate-y-0.5 hover:border-[#56ab29]/45 hover:shadow-md"
                              >
                                <div>
                                  <div class="flex items-center justify-between gap-2">
                                    <span class="rounded-full bg-[#d3ff00] px-2.5 py-0.5 text-[10px] font-bold tracking-wide text-[#111111] uppercase">
                                      {t(COPY.promos.newsBadge)}
                                    </span>
                                    <span class="text-xs text-stone-500 tabular-nums">
                                      {formatHighlightDate(other.date, locale())}
                                    </span>
                                  </div>
                                  <h3 class="font-display mt-3 text-lg font-bold tracking-tight text-[#111111] uppercase transition-colors group-hover:text-[#36671b]">
                                    {otherTitle()}
                                  </h3>
                                  <p class="mt-2 line-clamp-2 text-xs leading-relaxed text-stone-600">
                                    {formatHighlightExcerpt(otherDesc(), otherTitle())}
                                  </p>
                                </div>
                                <div class="mt-4 text-xs font-semibold text-[#36671b]">
                                  {t(COPY.promos.readMore)} →
                                </div>
                              </a>
                            );
                          }}
                        </For>
                      </div>
                    </div>
                  </Show>
                </>
              )}
            </Show>
          </Show>
        </Show>
      </section>
    </>
  );
}

function RoutedNewsDetailPageContent(props: Omit<DesktopNewsDetailPageProps, "newsSlug">) {
  const params = useParams<{ newsSlug: string }>();
  return (
    <DesktopNewsDetailPageContent
      newsSlug={params.newsSlug ?? ""}
      initialNewsDetail={props.initialNewsDetail}
      fetchNewsBySlug={props.fetchNewsBySlug}
      onBookClick={props.onBookClick}
    />
  );
}

/** SEO-ready individual news detail page (`/es/novedades/:newsSlug` & `/en/news/:newsSlug`) with Schema.org NewsArticle JSON-LD. */
export function DesktopNewsDetailPage(props: DesktopNewsDetailPageProps) {
  const { t } = useLocale();
  return (
    <div class="bg-[#eeeeee] text-[#111111]">
      <Suspense
        fallback={
          <div class="mx-auto max-w-5xl px-2 py-16 text-center text-sm text-[#7d7d7d] sm:px-6 xl:px-8">
            {t(COPY.newsPage.loadingDetail)}
          </div>
        }
      >
        <Show
          when={props.newsSlug !== undefined}
          fallback={
            <RoutedNewsDetailPageContent
              initialNewsDetail={props.initialNewsDetail}
              fetchNewsBySlug={props.fetchNewsBySlug}
              onBookClick={props.onBookClick}
            />
          }
        >
          <DesktopNewsDetailPageContent
            newsSlug={props.newsSlug}
            initialNewsDetail={props.initialNewsDetail}
            fetchNewsBySlug={props.fetchNewsBySlug}
            onBookClick={props.onBookClick}
          />
        </Show>
      </Suspense>
    </div>
  );
}
