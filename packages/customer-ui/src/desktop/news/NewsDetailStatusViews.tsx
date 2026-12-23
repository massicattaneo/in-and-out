import { COPY, useLocale } from "../i18n";
import { getNewsBasePath } from "../treatmentHelpers";

export function NewsDetailErrorCard(props: { onRetry: () => void }) {
  const { t } = useLocale();

  return (
    <div class="rounded-3xl border border-red-200 bg-white p-10 text-center">
      <p class="text-sm font-medium text-red-700">{t(COPY.newsPage.error)}</p>
      <button
        type="button"
        onClick={() => props.onRetry()}
        class="mt-4 cursor-pointer rounded-xl bg-[#111111] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#56ab29]"
      >
        {t(COPY.newsPage.retry)}
      </button>
    </div>
  );
}

export function NewsDetailLoadingSkeleton() {
  return (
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
  );
}

export function NewsDetailNotFoundCard() {
  const { locale, t } = useLocale();

  return (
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
  );
}
