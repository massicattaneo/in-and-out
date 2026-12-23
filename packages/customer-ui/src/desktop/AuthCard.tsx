import { Show, Suspense } from "solid-js";
import { AuthModeTabs } from "./auth/AuthModeTabs";
import { createAuthCardState, type AuthTabMode } from "./auth/createAuthCardState";
import { EmailOtpForm } from "./auth/EmailOtpForm";
import { PasswordResetForm } from "./auth/PasswordResetForm";
import { PasswordSignInForm } from "./auth/PasswordSignInForm";
import { RegisterAccountForm } from "./auth/RegisterAccountForm";
import { SignedInNotice } from "./auth/SignedInNotice";
import { SocialLoginButtons } from "./auth/SocialLoginButtons";
import { useAuth } from "./authStore";
import { COPY, useLocale } from "./i18n";

export type { AuthTabMode };

export interface AuthCardProps {
  initialMode?: AuthTabMode;
  idPrefix?: string;
  redirectTarget?: string;
  showAlreadySignedIn?: boolean;
  onAuthenticated?: () => void;
}

/** Reusable branded customer authentication card (Email OTP, Email+Password, Register, Password Reset, and OAuth). */
export function AuthCard(props: AuthCardProps) {
  const { t } = useLocale();
  const auth = useAuth();

  const prefix = () => props.idPrefix ?? "auth";
  const showSignedInView = () => props.showAlreadySignedIn ?? true;

  const state = createAuthCardState({
    initialMode: () => props.initialMode,
    redirectTarget: () => props.redirectTarget,
    onAuthenticated: () => props.onAuthenticated?.(),
  });

  return (
    <Suspense>
      <Show when={!showSignedInView() || !auth.authenticated()} fallback={<SignedInNotice />}>
        <AuthModeTabs mode={state.mode()} onSelectMode={state.switchMode} />

        <Show when={state.errorMessage()}>
          {(err) => (
            <div
              role="alert"
              class="mt-5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
            >
              <p>{err()}</p>
              <Show when={state.showLegacyOtpShortcut()}>
                <button
                  type="button"
                  onClick={() => state.switchMode("otp")}
                  class="mt-2 cursor-pointer text-xs font-semibold text-[#36671b] underline"
                >
                  {t(COPY.auth.tabs.otp)} →
                </button>
              </Show>
            </div>
          )}
        </Show>

        <Show when={state.statusMessage()}>
          {(msg) => (
            <div
              role="status"
              class="mt-5 rounded-2xl border border-[#d3edc4] bg-[#f5f9f2] px-4 py-3 text-sm text-[#36671b]"
            >
              {msg()}
            </div>
          )}
        </Show>

        <Show when={state.mode() === "otp"}>
          <EmailOtpForm idPrefix={prefix()} state={state} />
        </Show>

        <Show when={state.mode() === "password"}>
          <Show
            when={!state.forgotMode()}
            fallback={<PasswordResetForm idPrefix={prefix()} state={state} />}
          >
            <PasswordSignInForm idPrefix={prefix()} state={state} />
          </Show>
        </Show>

        <Show when={state.mode() === "register"}>
          <RegisterAccountForm idPrefix={prefix()} state={state} />
        </Show>

        <SocialLoginButtons
          submitting={state.submitting()}
          onSocialLogin={(provider) => {
            void state.handleSocialLogin(provider);
          }}
        />
      </Show>
    </Suspense>
  );
}
