import type { NewsDetail, PublicNews } from "@in-and-out/domain";
import { createEffect, createMemo, createResource, createSignal, type Accessor } from "solid-js";
import { isServer } from "solid-js/web";
import { useCustomerPlatform } from "../../CustomerHomePage";
import {
  extractHighlightBody,
  getHighlightFallbackImage,
  getLocalizedNewsDescription,
  getLocalizedNewsTitle,
  resolveHighlightImage,
} from "../highlightHelpers";
import { useHomeHighlights } from "../homeHighlightsStore";
import { COPY, useLocale, type Locale, type LocalizedText } from "../i18n";
import { getNewsBasePath } from "../treatmentHelpers";
import {
  buildNewsArticleJsonLd,
  buildNewsDetailSeoDescription,
  collectNewsDetailSlugKeys,
  isNotFoundQueryError,
  resolveLocalizedNewsSlug,
} from "./newsDetailSeo";

export interface NewsDetailStateSourceProps {
  newsSlug?: string;
  initialNewsDetail?: NewsDetail;
  fetchNewsBySlug?: (slug: string) => Promise<NewsDetail | null>;
}

async function queryNewsDetailBySlug(params: {
  slug: string;
  customFetcher?: (slug: string) => Promise<NewsDetail | null>;
  queryBySlug?: (input: { slug: string }) => Promise<NewsDetail | null>;
}): Promise<NewsDetail | null> {
  if (!params.slug) return null;
  if (params.customFetcher) return params.customFetcher(params.slug);
  if (!params.queryBySlug) return null;
  try {
    return await params.queryBySlug({ slug: params.slug });
  } catch (err) {
    if (isNotFoundQueryError(err)) return null;
    throw err;
  }
}

function createNewsDetailResource(props: NewsDetailStateSourceProps) {
  const platform = useCustomerPlatform();
  const highlightsStore = useHomeHighlights();

  const newsSlug = () => props.newsSlug ?? "";
  const cachedDetail = () => {
    if (props.initialNewsDetail !== undefined) return props.initialNewsDetail;
    if (isServer || !newsSlug()) return null;
    return highlightsStore.getCachedNewsDetail(newsSlug());
  };

  const shouldFetch = () => {
    if (props.initialNewsDetail !== undefined || !newsSlug()) return false;
    if (!isServer && cachedDetail() !== null) return false;
    return Boolean(props.fetchNewsBySlug ?? platform().apiClient);
  };

  const [resource, { refetch }] = createResource(
    () => (shouldFetch() ? newsSlug() : false),
    (slug) => {
      const client = platform().apiClient;
      return queryNewsDetailBySlug({
        slug,
        customFetcher: props.fetchNewsBySlug,
        queryBySlug: client ? (input) => client.news.bySlug.query(input) : undefined,
      });
    },
  );

  // Sync resolved detail under ES and EN slugs so locale switches render immediately without flashing.
  createEffect(() => {
    if (isServer || props.initialNewsDetail !== undefined || resource.error) return;
    const resolved = resource.latest;
    if (!resolved) return;
    highlightsStore.setCachedNewsDetail(collectNewsDetailSlugKeys(newsSlug(), resolved), resolved);
  });

  // Read resource() on SSR so renderToStringAsync waits, and .latest on client so Suspense never blanks the page.
  const detail = (): NewsDetail | null | undefined => {
    if (props.initialNewsDetail !== undefined) return props.initialNewsDetail;
    const cached = cachedDetail();
    if (cached) return cached;
    if (!shouldFetch()) return null;
    if (resource.error) return undefined;
    return isServer ? resource() : resource.latest;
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

  return { newsSlug, detail, isLoading, hasError, refetch };
}

function createNewsDetailMediaState(params: {
  item: Accessor<PublicNews | undefined>;
  apiBaseUrl: Accessor<string | undefined>;
}) {
  const fallbackImage = getHighlightFallbackImage("news", 0);
  const resolvedSrc = () => {
    const current = params.item();
    return current
      ? resolveHighlightImage(current.photo, "news", 0, params.apiBaseUrl())
      : fallbackImage;
  };
  const [imgSrc, setImgSrc] = createSignal(resolvedSrc());

  createEffect(() => {
    setImgSrc(resolvedSrc());
  });

  const handleImageError = () => {
    if (imgSrc() !== fallbackImage) {
      setImgSrc(fallbackImage);
    }
  };

  return { resolvedSrc, imgSrc, handleImageError };
}

function createNewsDetailSeoState(params: {
  detail: Accessor<NewsDetail | null | undefined>;
  item: Accessor<PublicNews | undefined>;
  related: Accessor<PublicNews[]>;
  newsSlug: Accessor<string>;
  displayTitle: Accessor<string>;
  displayDescription: Accessor<string>;
  resolvedSrc: Accessor<string>;
  locale: Accessor<Locale>;
  t: (text: LocalizedText) => string;
}) {
  const esSlug = () =>
    resolveLocalizedNewsSlug({
      detail: params.detail(),
      item: params.item(),
      related: params.related(),
      fallbackSlug: params.newsSlug(),
      targetLocale: "es",
    });

  const enSlug = () =>
    resolveLocalizedNewsSlug({
      detail: params.detail(),
      item: params.item(),
      related: params.related(),
      fallbackSlug: params.newsSlug(),
      targetLocale: "en",
    });

  const canonicalSlug = () => (params.locale() === "en" ? enSlug() : esSlug());
  const canonicalPath = () => `${getNewsBasePath(params.locale())}/${canonicalSlug()}`;

  const seoDescription = () =>
    buildNewsDetailSeoDescription({
      title: params.displayTitle(),
      description: params.displayDescription(),
      fallbackDescription: params.t(COPY.newsPage.seoDesc),
    });

  const jsonLd = createMemo(() => {
    const current = params.item();
    if (!current) return undefined;
    return buildNewsArticleJsonLd({
      item: current,
      title: params.displayTitle(),
      description: seoDescription(),
      image: params.resolvedSrc(),
    });
  });

  return { esSlug, enSlug, canonicalPath, seoDescription, jsonLd };
}

export function createNewsDetailState(props: NewsDetailStateSourceProps) {
  const { locale, t } = useLocale();
  const platform = useCustomerPlatform();
  const resourceState = createNewsDetailResource(props);

  const item = () => resourceState.detail()?.item;
  const related = () => resourceState.detail()?.related ?? [];

  const displayTitle = () => {
    const current = item();
    return current ? getLocalizedNewsTitle(current, locale()) : "";
  };

  const displayDescription = () => {
    const current = item();
    return current ? getLocalizedNewsDescription(current, locale()) : "";
  };

  const body = createMemo(() => {
    const desc = displayDescription();
    return desc ? extractHighlightBody(desc) : { paragraphs: [], links: [] };
  });

  const mediaState = createNewsDetailMediaState({
    item,
    apiBaseUrl: () => platform().apiBaseUrl,
  });

  const seoState = createNewsDetailSeoState({
    detail: resourceState.detail,
    item,
    related,
    newsSlug: resourceState.newsSlug,
    displayTitle,
    displayDescription,
    resolvedSrc: mediaState.resolvedSrc,
    locale,
    t,
  });

  return {
    item,
    related,
    displayTitle,
    body,
    isLoading: resourceState.isLoading,
    hasError: resourceState.hasError,
    refetch: resourceState.refetch,
    ...mediaState,
    ...seoState,
  };
}
