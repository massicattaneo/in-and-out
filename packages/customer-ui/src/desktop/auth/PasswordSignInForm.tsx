import { Button } from "@in-and-out/ui";
import { COPY, useLocale } from "../i18n";
import type { AuthCardState } from "./createAuthCardState";

export interface PasswordSignInFormProps {
  idPrefix: string;
  state: AuthCardState;
}

export function PasswordSignInForm(props: PasswordSignInFormProps) {
  const { t } = useLocale();

  return (
    <form
      onSubmit={(e) => {
        void props.state.handlePasswordSignIn(e);
      }}
      class="mt-6 space-y-4"
    >
      <div>
        <label
          for={`${props.idPrefix}-pw-email`}
          class="block text-xs font-semibold tracking-wide text-[#555555] uppercase"
        >
          {t(COPY.auth.emailLabel)}
        </label>
        <input
          id={`${props.idPrefix}-pw-email`}
          type="email"
          autocomplete="email"
          required
          value={props.state.email()}
          onInput={(e) => props.state.setEmail(e.currentTarget.value)}
          placeholder={t(COPY.auth.emailPlaceholder)}
          class="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-4 py-3 text-sm text-[#111111] focus:border-[#56ab29] focus:outline-none"
        />
      </div>
      <div>
        <label
          for={`${props.idPrefix}-pw-password`}
          class="block text-xs font-semibold tracking-wide text-[#555555] uppercase"
        >
          {t(COPY.auth.passwordLabel)}
        </label>
        <input
          id={`${props.idPrefix}-pw-password`}
          type="password"
          autocomplete="current-password"
          required
          value={props.state.password()}
          onInput={(e) => props.state.setPassword(e.currentTarget.value)}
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
        {t(COPY.auth.signInPasswordButton)}
      </Button>
      <div class="text-right">
        <button
          type="button"
          onClick={() => {
            props.state.setForgotMode(true);
            props.state.resetMessages();
          }}
          class="cursor-pointer text-xs font-semibold text-[#36671b] hover:underline"
        >
          {t(COPY.auth.forgotPasswordLink)}
        </button>
      </div>
    </form>
  );
}
