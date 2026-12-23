import { COPY, useLocale } from "../i18n";
import { getAccountBasePath } from "../treatmentHelpers";

export interface NewsletterAccountStatusCardProps {
  userEmail: string;
  subscribed: boolean | null;
  busy: boolean;
  onToggle: () => void;
}

/** Quick newsletter toggle card for signed-in customers. */
export function NewsletterAccountStatusCard(props: NewsletterAccountStatusCardProps) {
  const { locale, t } = useLocale();

  return (
    <div class="rounded-3xl border border-stone-200 bg-white p-7 shadow-sm">
      <div class="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span class="inline-flex items-center gap-2 rounded-full bg-[#56ab29]/12 px-3 py-1 text-[11px] font-semibold tracking-wider text-[#36671b] uppercase">
            {t(COPY.newsletterPage.accountBadge)} · {props.userEmail}
          </span>
          <h2 class="font-display mt-3 text-xl font-bold text-[#111111]">
            {props.subscribed
              ? t(COPY.newsletterPage.accountSubscribedTitle)
              : t(COPY.newsletterPage.accountUnsubscribedTitle)}
          </h2>
          <p class="mt-1.5 text-xs text-[#555555]">
            {t(COPY.newsletterPage.accountProfileHint)}{" "}
            <a
              href={getAccountBasePath(locale())}
              class="font-semibold text-[#36671b] underline hover:text-[#56ab29]"
            >
              {t(COPY.newsletterPage.openAccountLink)}
            </a>
          </p>
        </div>
        <button
          type="button"
          disabled={props.busy || props.subscribed === null}
          onClick={() => props.onToggle()}
          class={
            props.subscribed
              ? "shrink-0 cursor-pointer rounded-xl border border-stone-300 bg-white px-5 py-2.5 text-xs font-semibold text-[#111111] transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 disabled:cursor-not-allowed disabled:opacity-60"
              : "shrink-0 cursor-pointer rounded-xl bg-[#56ab29] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#36671b] disabled:cursor-not-allowed disabled:opacity-60"
          }
        >
          {props.busy
            ? t(COPY.newsletterPage.savingLabel)
            : props.subscribed
              ? t(COPY.newsletterPage.unsubscribeNowCta)
              : t(COPY.newsletterPage.subscribeNowCta)}
        </button>
      </div>
    </div>
  );
}
