import { Show } from "solid-js";
import { COPY, useLocale } from "../i18n";

export interface CheckoutStatusBannersProps {
  errorMessage: string | null;
  requiresAuthBlock: boolean;
  authLoading: boolean;
  authenticated: boolean;
  onOpenAuthModal: () => void;
}

export function CheckoutStatusBanners(props: CheckoutStatusBannersProps) {
  const { t } = useLocale();

  return (
    <>
      <Show when={props.errorMessage}>
        {(message) => (
          <div
            role="alert"
            class="mb-6 rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm font-medium text-rose-900"
          >
            {message()}
          </div>
        )}
      </Show>

      <Show when={props.requiresAuthBlock}>
        <div class="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-amber-300 bg-amber-50 px-5 py-4">
          <div>
            <h2 class="text-sm font-bold text-amber-950">{t(COPY.checkout.authRequiredTitle)}</h2>
            <p class="mt-0.5 text-xs text-amber-900">{t(COPY.checkout.authRequiredDesc)}</p>
          </div>
          <button
            type="button"
            onClick={() => props.onOpenAuthModal()}
            class="inline-flex shrink-0 cursor-pointer items-center rounded-xl bg-[#111111] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-black"
          >
            {t(COPY.checkout.authRequiredCta)} →
          </button>
        </div>
      </Show>

      <Show when={!props.authLoading && !props.authenticated && !props.requiresAuthBlock}>
        <div class="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#56ab29]/30 bg-[#f5f9f2] px-5 py-4">
          <div class="flex items-start gap-3">
            <span class="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#d3edc4] text-[#36671b]">
              <svg
                class="h-4 w-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                aria-hidden="true"
              >
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                <circle cx="12" cy="7" r="4" />
              </svg>
            </span>
            <div>
              <h2 class="text-sm font-bold text-[#111111]">{t(COPY.checkout.loginSuggestTitle)}</h2>
              <p class="mt-0.5 text-xs text-[#4b5a42]">{t(COPY.checkout.loginSuggestDesc)}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => props.onOpenAuthModal()}
            class="inline-flex shrink-0 cursor-pointer items-center rounded-xl bg-[#56ab29] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#36671b]"
          >
            {t(COPY.checkout.loginSuggestCta)} →
          </button>
        </div>
      </Show>
    </>
  );
}
