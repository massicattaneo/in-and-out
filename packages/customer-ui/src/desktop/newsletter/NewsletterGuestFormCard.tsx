import { Match, Show, Switch } from "solid-js";
import { COPY, useLocale } from "../i18n";
import { getPrivacyBasePath } from "../treatmentHelpers";
import type { GuestSubmitResult, GuestTab } from "./createNewsletterPageState";

export interface NewsletterGuestFormCardProps {
  tab: GuestTab;
  email: string;
  submitting: boolean;
  result: GuestSubmitResult;
  onSelectTab: (nextTab: GuestTab) => void;
  onEmailInput: (nextEmail: string) => void;
  onSubmit: (event: SubmitEvent) => void;
}

function GuestSubmitFeedbackBanner(props: { result: GuestSubmitResult }) {
  const { t } = useLocale();

  return (
    <Show when={props.result !== "idle"}>
      <div
        role={props.result === "error" ? "alert" : "status"}
        class={
          props.result === "error"
            ? "mt-5 rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-800"
            : "mt-5 rounded-2xl border border-[#56ab29]/30 bg-[#56ab29]/10 px-5 py-4 text-sm text-[#244612]"
        }
      >
        <Switch>
          <Match when={props.result === "pending_confirmation"}>
            <p class="font-semibold">{t(COPY.newsletterPage.pendingConfirmationTitle)}</p>
            <p class="mt-1 text-xs opacity-90">{t(COPY.newsletterPage.pendingConfirmationDesc)}</p>
          </Match>
          <Match when={props.result === "subscribed"}>
            <p class="font-semibold">{t(COPY.newsletterPage.instantSubscribedTitle)}</p>
            <p class="mt-1 text-xs opacity-90">{t(COPY.newsletterPage.instantSubscribedDesc)}</p>
          </Match>
          <Match when={props.result === "confirmation_sent"}>
            <p class="font-semibold">{t(COPY.newsletterPage.unsubscribeEmailSentTitle)}</p>
            <p class="mt-1 text-xs opacity-90">{t(COPY.newsletterPage.unsubscribeEmailSentDesc)}</p>
          </Match>
          <Match when={props.result === "unsubscribed"}>
            <p class="font-semibold">{t(COPY.newsletterPage.instantUnsubscribedTitle)}</p>
            <p class="mt-1 text-xs opacity-90">{t(COPY.newsletterPage.instantUnsubscribedDesc)}</p>
          </Match>
          <Match when={props.result === "error"}>
            <p class="font-semibold">{t(COPY.newsletterPage.genericError)}</p>
          </Match>
        </Switch>
      </div>
    </Show>
  );
}

/** Tabbed email form allowing visitors to subscribe or request unsubscribe links. */
export function NewsletterGuestFormCard(props: NewsletterGuestFormCardProps) {
  const { locale, t } = useLocale();

  return (
    <div class="rounded-3xl border border-stone-200 bg-white p-7 shadow-sm md:p-8">
      <div class="inline-flex rounded-2xl bg-stone-100 p-1">
        <button
          type="button"
          onClick={() => props.onSelectTab("subscribe")}
          class={
            props.tab === "subscribe"
              ? "cursor-pointer rounded-xl bg-white px-4 py-2 text-xs font-semibold text-[#111111] shadow-xs"
              : "cursor-pointer rounded-xl px-4 py-2 text-xs font-semibold text-stone-600 hover:text-[#111111]"
          }
        >
          {t(COPY.newsletterPage.subscribeTab)}
        </button>
        <button
          type="button"
          onClick={() => props.onSelectTab("unsubscribe")}
          class={
            props.tab === "unsubscribe"
              ? "cursor-pointer rounded-xl bg-white px-4 py-2 text-xs font-semibold text-[#111111] shadow-xs"
              : "cursor-pointer rounded-xl px-4 py-2 text-xs font-semibold text-stone-600 hover:text-[#111111]"
          }
        >
          {t(COPY.newsletterPage.unsubscribeTab)}
        </button>
      </div>

      <form onSubmit={(event) => props.onSubmit(event)} class="mt-6 space-y-4">
        <div>
          <label
            for="newsletter-page-email"
            class="block text-xs font-semibold tracking-wider text-stone-600 uppercase"
          >
            {t(COPY.newsletterPage.emailLabel)}
          </label>
          <input
            id="newsletter-page-email"
            type="email"
            required
            value={props.email}
            onInput={(e) => props.onEmailInput(e.currentTarget.value)}
            placeholder={t(COPY.newsletterPage.emailPlaceholder)}
            class="mt-2 w-full rounded-xl border border-stone-300 bg-stone-50 px-4 py-3 text-sm text-[#111111] placeholder:text-stone-400 focus:border-[#56ab29] focus:bg-white focus:outline-none"
          />
        </div>

        <button
          type="submit"
          disabled={props.submitting}
          class={
            props.tab === "subscribe"
              ? "w-full cursor-pointer rounded-xl bg-[#56ab29] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#36671b] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
              : "w-full cursor-pointer rounded-xl bg-[#111111] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-stone-800 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
          }
        >
          {props.submitting
            ? t(COPY.footer.newsletterSubmitting)
            : props.tab === "subscribe"
              ? t(COPY.newsletterPage.subscribeButton)
              : t(COPY.newsletterPage.unsubscribeButton)}
        </button>
      </form>

      <GuestSubmitFeedbackBanner result={props.result} />

      <p class="mt-6 border-t border-stone-100 pt-5 text-xs text-stone-500">
        {t(COPY.newsletterPage.privacyBefore)}
        <a
          href={getPrivacyBasePath(locale())}
          class="font-semibold text-[#36671b] underline hover:text-[#56ab29]"
        >
          {t(COPY.newsletterPage.privacyLink)}
        </a>
        {t(COPY.newsletterPage.privacyAfter)}
      </p>
    </div>
  );
}
