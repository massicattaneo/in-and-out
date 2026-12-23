import { Show } from "solid-js";
import { useAuth } from "../authStore";
import { COPY, useLocale } from "../i18n";
import type { SocialAuthProvider } from "./authCardSubmissions";

export interface SocialLoginButtonsProps {
  submitting: boolean;
  onSocialLogin: (provider: SocialAuthProvider) => void;
}

export function SocialLoginButtons(props: SocialLoginButtonsProps) {
  const { t } = useLocale();
  const auth = useAuth();

  const hasAnyProvider = () =>
    auth.providers().google || auth.providers().facebook || auth.providers().apple;

  const hasTwoProviders = () =>
    [auth.providers().google, auth.providers().facebook, auth.providers().apple].filter(Boolean)
      .length === 2;

  return (
    <Show when={hasAnyProvider()}>
      <div class="mt-6">
        <div class="flex items-center gap-3">
          <div class="h-px flex-1 bg-stone-200" />
          <span class="shrink-0 text-xs font-medium text-[#7d7d7d]">
            {t(COPY.auth.socialDivider)}
          </span>
          <div class="h-px flex-1 bg-stone-200" />
        </div>
        <div class={`mt-4 grid grid-cols-1 gap-2.5 ${hasTwoProviders() ? "sm:grid-cols-2" : ""}`}>
          <Show when={auth.providers().google}>
            <button
              type="button"
              disabled={props.submitting}
              onClick={() => props.onSocialLogin("google")}
              class="inline-flex w-full cursor-pointer items-center justify-center gap-2.5 rounded-xl border border-stone-300 bg-white px-4 py-3 text-sm font-semibold text-[#111111] shadow-2xs transition-colors hover:border-stone-400 hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#56ab29] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <svg class="h-[18px] w-[18px] shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.09.73-2.49 1.16-4.22 1.16-3.24 0-5.98-2.18-6.96-5.12H1.04v3.14C3.05 21.17 7.21 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.04 14.03c-.25-.73-.39-1.51-.39-2.03s.14-1.3.39-2.03V6.83H1.04C.38 8.14 0 9.61 0 12s.38 3.86 1.04 5.17l4-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.8 0 3.41.62 4.68 1.83l3.51-3.51C18.07 1.19 15.3 0 12 0 7.21 0 3.05 2.83 1.04 6.83l4 3.14c.98-2.94 3.72-5.22 6.96-5.22Z"
                />
              </svg>
              <span>{t(COPY.auth.continueWithGoogle)}</span>
            </button>
          </Show>
          <Show when={auth.providers().facebook}>
            <button
              type="button"
              disabled={props.submitting}
              onClick={() => props.onSocialLogin("facebook")}
              class="inline-flex w-full cursor-pointer items-center justify-center gap-2.5 rounded-xl bg-[#1877F2] px-4 py-3 text-sm font-semibold text-white shadow-2xs transition-colors hover:bg-[#166FE5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#56ab29] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <svg
                class="h-[18px] w-[18px] shrink-0 fill-current"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path d="M24 12.073C24 5.405 18.627 0 12 0S0 5.405 0 12.073C0 18.1 4.388 23.094 10.125 24v-8.437H7.078v-3.49h3.047V9.41c0-3.025 1.792-4.697 4.533-4.697 1.312 0 2.686.236 2.686.236v2.97h-1.513c-1.491 0-1.956.93-1.956 1.886v2.268h3.328l-.532 3.49h-2.796V24C19.612 23.094 24 18.1 24 12.073Z" />
              </svg>
              <span>{t(COPY.auth.continueWithFacebook)}</span>
            </button>
          </Show>
          <Show when={auth.providers().apple}>
            <button
              type="button"
              disabled={props.submitting}
              onClick={() => props.onSocialLogin("apple")}
              class="inline-flex w-full cursor-pointer items-center justify-center gap-2.5 rounded-xl bg-[#111111] px-4 py-3 text-sm font-semibold text-white shadow-2xs transition-colors hover:bg-black focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#56ab29] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <svg
                class="h-[18px] w-[18px] shrink-0 fill-current"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43Zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45Z" />
              </svg>
              <span>{t(COPY.auth.continueWithApple)}</span>
            </button>
          </Show>
        </div>
      </div>
    </Show>
  );
}
