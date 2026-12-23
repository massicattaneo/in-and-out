import type { NewsPage } from "@in-and-out/domain";
import { Suspense } from "solid-js";
import { COPY, useLocale } from "./i18n";
import { createNewsArchiveState } from "./news/createNewsArchiveState";
import { NewsFeedSection } from "./news/NewsFeedSection";
import { NewsHeroSection } from "./news/NewsHeroSection";
import { SeoHead } from "./seo";
import { getNewsBasePath } from "./treatmentHelpers";

export interface DesktopNewsPageProps {
  initialNewsPage?: NewsPage;
  fetchNewsPage?: (params: { offset: number; limit: number }) => Promise<NewsPage>;
  pageSize?: number;
}

function DesktopNewsPageContent(props: DesktopNewsPageProps) {
  const { locale, t } = useLocale();
  const archive = createNewsArchiveState(props);

  return (
    <>
      <SeoHead
        title={t(COPY.newsPage.seoTitle)}
        description={t(COPY.newsPage.seoDesc)}
        canonicalPath={getNewsBasePath(locale())}
        alternates={{ es: "/es/novedades", en: "/en/news" }}
        image="/assets/images/promo-editorial.jpg"
      />

      <NewsHeroSection totalCount={archive.totalCount()} />

      <NewsFeedSection
        items={archive.allItems()}
        hasInitialError={archive.hasInitialError()}
        isInitialLoading={archive.isInitialLoading()}
        hasMore={archive.hasMore()}
        loadingMore={archive.loadingMore()}
        loadMoreError={archive.loadMoreError()}
        onRetry={archive.refetch}
        onLoadMore={() => void archive.loadMore()}
        onOpenDetail={archive.handleOpenDetail}
        onSentinelMount={archive.setSentinelEl}
      />
    </>
  );
}

/** Infinite-scrolling archive page listing all non-deleted studio news (`novedades`) from MongoDB. */
export function DesktopNewsPage(props: DesktopNewsPageProps) {
  const { t } = useLocale();
  return (
    <Suspense
      fallback={
        <div class="mx-auto max-w-5xl px-2 py-16 text-center text-sm text-[#7d7d7d] sm:px-6 xl:px-8">
          {t(COPY.newsPage.loadingInitial)}
        </div>
      }
    >
      <DesktopNewsPageContent {...props} />
    </Suspense>
  );
}
