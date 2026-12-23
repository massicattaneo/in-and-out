import type { NewsDetail } from "@in-and-out/domain";
import { useParams } from "@solidjs/router";
import { Show, Suspense } from "solid-js";
import { COPY, useLocale } from "./i18n";
import { createNewsDetailState } from "./news/createNewsDetailState";
import { NewsDetailArticle } from "./news/NewsDetailArticle";
import { NewsDetailBreadcrumbBanner } from "./news/NewsDetailBreadcrumbBanner";
import {
  NewsDetailErrorCard,
  NewsDetailLoadingSkeleton,
  NewsDetailNotFoundCard,
} from "./news/NewsDetailStatusViews";
import { RelatedNewsSection } from "./news/RelatedNewsSection";
import { SeoHead } from "./seo";
import { getNewsBasePath } from "./treatmentHelpers";

export interface DesktopNewsDetailPageProps {
  newsSlug?: string;
  initialNewsDetail?: NewsDetail;
  fetchNewsBySlug?: (slug: string) => Promise<NewsDetail | null>;
  onBookClick?: (context?: string) => void;
}

function DesktopNewsDetailPageContent(props: DesktopNewsDetailPageProps) {
  const { t } = useLocale();
  const state = createNewsDetailState(props);

  return (
    <>
      <Show when={state.item()}>
        <SeoHead
          title={`${state.displayTitle()} · ${t(COPY.newsPage.breadcrumb)} | In&Out Belleza Málaga`}
          description={state.seoDescription()}
          canonicalPath={state.canonicalPath()}
          alternates={{
            es: `${getNewsBasePath("es")}/${state.esSlug()}`,
            en: `${getNewsBasePath("en")}/${state.enSlug()}`,
          }}
          image={state.resolvedSrc()}
          ogType="article"
          jsonLd={state.jsonLd()}
        />
      </Show>

      <NewsDetailBreadcrumbBanner item={state.item()} displayTitle={state.displayTitle()} />

      <section class="mx-auto max-w-5xl px-2 py-12 sm:px-6 xl:px-8">
        <Show
          when={!state.hasError()}
          fallback={<NewsDetailErrorCard onRetry={() => void state.refetch()} />}
        >
          <Show when={!state.isLoading()} fallback={<NewsDetailLoadingSkeleton />}>
            <Show when={state.item()} fallback={<NewsDetailNotFoundCard />}>
              {(current) => (
                <>
                  <NewsDetailArticle
                    item={current()}
                    displayTitle={state.displayTitle()}
                    imgSrc={state.imgSrc()}
                    body={state.body()}
                    onImageError={state.handleImageError}
                    onBookClick={props.onBookClick}
                  />

                  <RelatedNewsSection current={current()} related={state.related()} />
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
