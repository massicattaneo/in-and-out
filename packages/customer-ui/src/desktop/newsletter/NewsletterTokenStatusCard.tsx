import { Match, Switch } from "solid-js";
import { COPY, useLocale } from "../i18n";
import type { TokenPhase } from "./createNewsletterPageState";

export interface NewsletterTokenStatusCardProps {
  phase: TokenPhase;
  email: string | null;
  onReset: () => void;
}

/** Status panel shown while confirming or unsubscribing via an emailed newsletter token link. */
export function NewsletterTokenStatusCard(props: NewsletterTokenStatusCardProps) {
  const { t } = useLocale();

  return (
    <div class="rounded-3xl border border-stone-200 bg-white p-8 shadow-sm">
      <Switch>
        <Match when={props.phase === "confirming" || props.phase === "unsubscribing"}>
          <p class="text-xs font-semibold tracking-widest text-[#56ab29] uppercase">
            In&amp;Out Belleza
          </p>
          <h2 class="font-display mt-2 text-2xl font-bold text-[#111111]">
            {props.phase === "confirming"
              ? t(COPY.newsletterPage.confirmingTitle)
              : t(COPY.newsletterPage.unsubscribingTitle)}
          </h2>
          <p class="mt-3 text-sm text-[#555555]">
            {props.phase === "confirming"
              ? t(COPY.newsletterPage.confirmingDesc)
              : t(COPY.newsletterPage.unsubscribingDesc)}
          </p>
        </Match>

        <Match when={props.phase === "confirmed"}>
          <span class="inline-block rounded-full bg-[#56ab29]/15 px-3 py-1 text-xs font-semibold text-[#36671b]">
            {props.email}
          </span>
          <h2 class="font-display mt-3 text-2xl font-bold text-[#111111]">
            {t(COPY.newsletterPage.confirmedTitle)}
          </h2>
          <p class="mt-3 text-sm leading-relaxed text-[#444444]">
            {t(COPY.newsletterPage.confirmedDesc)}
          </p>
          <button
            type="button"
            onClick={() => props.onReset()}
            class="mt-6 cursor-pointer rounded-xl bg-[#111111] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#56ab29]"
          >
            {t(COPY.newsletterPage.manageManuallyCta)}
          </button>
        </Match>

        <Match when={props.phase === "unsubscribed"}>
          <span class="inline-block rounded-full bg-stone-100 px-3 py-1 text-xs font-semibold text-stone-700">
            {props.email}
          </span>
          <h2 class="font-display mt-3 text-2xl font-bold text-[#111111]">
            {t(COPY.newsletterPage.unsubscribedTokenTitle)}
          </h2>
          <p class="mt-3 text-sm leading-relaxed text-[#444444]">
            {t(COPY.newsletterPage.unsubscribedTokenDesc)}
          </p>
          <button
            type="button"
            onClick={() => props.onReset()}
            class="mt-6 cursor-pointer rounded-xl bg-[#111111] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#56ab29]"
          >
            {t(COPY.newsletterPage.manageManuallyCta)}
          </button>
        </Match>

        <Match when={props.phase === "error"}>
          <h2 class="font-display text-2xl font-bold text-rose-700">
            {t(COPY.newsletterPage.tokenErrorTitle)}
          </h2>
          <p class="mt-3 text-sm leading-relaxed text-[#444444]">
            {t(COPY.newsletterPage.tokenErrorDesc)}
          </p>
          <button
            type="button"
            onClick={() => props.onReset()}
            class="mt-6 cursor-pointer rounded-xl bg-[#111111] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#56ab29]"
          >
            {t(COPY.newsletterPage.manageManuallyCta)}
          </button>
        </Match>
      </Switch>
    </div>
  );
}
