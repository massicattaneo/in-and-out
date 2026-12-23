import { Button } from "@in-and-out/ui";
import { Show } from "solid-js";
import { COPY, useLocale } from "../i18n";
import type { AuthCardState } from "./createAuthCardState";

export interface EmailOtpFormProps {
  idPrefix: string;
  state: AuthCardState;
}

export function EmailOtpForm(props: EmailOtpFormProps) {
  const { t } = useLocale();

  return (
    <Show
      when={props.state.otpSent()}
      fallback={
        <form
          onSubmit={(e) => {
            void props.state.handleSendOtp(e);
          }}
          class="mt-6 space-y-4"
        >
          <div>
            <label
              for={`${props.idPrefix}-otp-email`}
              class="block text-xs font-semibold tracking-wide text-[#555555] uppercase"
            >
              {t(COPY.auth.emailLabel)}
            </label>
            <input
              id={`${props.idPrefix}-otp-email`}
              type="email"
              autocomplete="email"
              required
              value={props.state.email()}
              onInput={(e) => props.state.setEmail(e.currentTarget.value)}
              placeholder={t(COPY.auth.emailPlaceholder)}
              class="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-4 py-3 text-sm text-[#111111] transition-colors focus:border-[#56ab29] focus:outline-none"
            />
          </div>
          <Button
            variant="brand"
            type="submit"
            disabled={props.state.submitting()}
            class="w-full py-3 font-semibold"
          >
            {t(COPY.auth.sendOtpButton)}
          </Button>
        </form>
      }
    >
      <form
        onSubmit={(e) => {
          void props.state.handleVerifyOtp(e);
        }}
        class="mt-6 space-y-4"
      >
        <div class="rounded-2xl border border-[#d3edc4] bg-[#f5f9f2] px-4 py-3 text-xs text-[#36671b]">
          {t(COPY.auth.otpSentNotice)} <strong>{props.state.email()}</strong>
        </div>
        <div>
          <label
            for={`${props.idPrefix}-otp-code`}
            class="block text-xs font-semibold tracking-wide text-[#555555] uppercase"
          >
            {t(COPY.auth.otpLabel)}
          </label>
          <input
            id={`${props.idPrefix}-otp-code`}
            type="text"
            inputmode="numeric"
            autocomplete="one-time-code"
            required
            value={props.state.otpCode()}
            onInput={(e) => props.state.setOtpCode(e.currentTarget.value)}
            placeholder={t(COPY.auth.otpPlaceholder)}
            class="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-4 py-3 text-center font-mono text-lg tracking-[0.35em] text-[#111111] transition-colors focus:border-[#56ab29] focus:outline-none"
          />
        </div>
        <Button
          variant="brand"
          type="submit"
          disabled={props.state.submitting()}
          class="w-full py-3 font-semibold"
        >
          {t(COPY.auth.verifyOtpButton)}
        </Button>
        <div class="flex items-center justify-between text-xs">
          <button
            type="button"
            disabled={props.state.submitting()}
            onClick={(e) => {
              void props.state.handleSendOtp(e);
            }}
            class="cursor-pointer font-semibold text-[#36671b] hover:underline"
          >
            {t(COPY.auth.resendOtpButton)}
          </button>
          <button
            type="button"
            onClick={() => {
              props.state.setOtpSent(false);
              props.state.setOtpCode("");
            }}
            class="cursor-pointer text-[#7d7d7d] hover:text-[#111111]"
          >
            {t(COPY.auth.changeEmailButton)}
          </button>
        </div>
      </form>
    </Show>
  );
}
