import { Button } from "@in-and-out/ui";
import { Show } from "solid-js";
import { COPY, useLocale } from "../i18n";
import type { AuthCardState } from "./createAuthCardState";

export interface PasswordResetFormProps {
  idPrefix: string;
  state: AuthCardState;
}

export function PasswordResetForm(props: PasswordResetFormProps) {
  const { t } = useLocale();

  return (
    <Show
      when={props.state.resetOtpSent()}
      fallback={
        <form
          onSubmit={(e) => {
            void props.state.handleRequestResetOtp(e);
          }}
          class="mt-6 space-y-4"
        >
          <div>
            <label
              for={`${props.idPrefix}-reset-email`}
              class="block text-xs font-semibold tracking-wide text-[#555555] uppercase"
            >
              {t(COPY.auth.emailLabel)}
            </label>
            <input
              id={`${props.idPrefix}-reset-email`}
              type="email"
              autocomplete="email"
              required
              value={props.state.email()}
              onInput={(e) => props.state.setEmail(e.currentTarget.value)}
              placeholder={t(COPY.auth.emailPlaceholder)}
              class="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-4 py-3 text-sm text-[#111111] focus:border-[#56ab29] focus:outline-none"
            />
          </div>
          <Button
            variant="brand"
            type="submit"
            disabled={props.state.submitting()}
            class="w-full py-3 font-semibold"
          >
            {t(COPY.auth.sendResetOtpButton)}
          </Button>
          <button
            type="button"
            onClick={() => {
              props.state.setForgotMode(false);
              props.state.resetMessages();
            }}
            class="w-full cursor-pointer text-center text-xs font-medium text-[#7d7d7d] hover:text-[#111111]"
          >
            ← {t(COPY.auth.backToPasswordLogin)}
          </button>
        </form>
      }
    >
      <form
        onSubmit={(e) => {
          void props.state.handleConfirmResetPassword(e);
        }}
        class="mt-6 space-y-4"
      >
        <div class="rounded-2xl border border-[#d3edc4] bg-[#f5f9f2] px-4 py-3 text-xs text-[#36671b]">
          {t(COPY.auth.otpSentNotice)} <strong>{props.state.email()}</strong>
        </div>
        <div>
          <label
            for={`${props.idPrefix}-reset-otp`}
            class="block text-xs font-semibold tracking-wide text-[#555555] uppercase"
          >
            {t(COPY.auth.otpLabel)}
          </label>
          <input
            id={`${props.idPrefix}-reset-otp`}
            type="text"
            inputmode="numeric"
            required
            value={props.state.resetOtpCode()}
            onInput={(e) => props.state.setResetOtpCode(e.currentTarget.value)}
            placeholder={t(COPY.auth.otpPlaceholder)}
            class="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-4 py-3 text-center font-mono text-lg tracking-[0.35em] text-[#111111] focus:border-[#56ab29] focus:outline-none"
          />
        </div>
        <div>
          <label
            for={`${props.idPrefix}-reset-password`}
            class="block text-xs font-semibold tracking-wide text-[#555555] uppercase"
          >
            {t(COPY.auth.newPasswordLabel)}
          </label>
          <input
            id={`${props.idPrefix}-reset-password`}
            type="password"
            autocomplete="new-password"
            minLength={8}
            required
            value={props.state.newPassword()}
            onInput={(e) => props.state.setNewPassword(e.currentTarget.value)}
            placeholder={t(COPY.auth.passwordPlaceholder)}
            class="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-4 py-3 text-sm text-[#111111] focus:border-[#56ab29] focus:outline-none"
          />
        </div>
        <Button
          variant="brand"
          type="submit"
          disabled={props.state.submitting()}
          class="w-full py-3 font-semibold"
        >
          {t(COPY.auth.confirmResetButton)}
        </Button>
      </form>
    </Show>
  );
}
