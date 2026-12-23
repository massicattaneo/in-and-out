import { Button } from "@in-and-out/ui";
import { COPY, useLocale } from "../i18n";
import type { AuthCardState } from "./createAuthCardState";

export interface RegisterAccountFormProps {
  idPrefix: string;
  state: AuthCardState;
}

export function RegisterAccountForm(props: RegisterAccountFormProps) {
  const { t } = useLocale();

  return (
    <form
      onSubmit={(e) => {
        void props.state.handleRegister(e);
      }}
      class="mt-6 space-y-4"
    >
      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label
            for={`${props.idPrefix}-reg-name`}
            class="block text-xs font-semibold tracking-wide text-[#555555] uppercase"
          >
            {t(COPY.auth.nameLabel)}
          </label>
          <input
            id={`${props.idPrefix}-reg-name`}
            type="text"
            autocomplete="given-name"
            required
            value={props.state.name()}
            onInput={(e) => props.state.setName(e.currentTarget.value)}
            class="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm text-[#111111] focus:border-[#56ab29] focus:outline-none"
          />
        </div>
        <div>
          <label
            for={`${props.idPrefix}-reg-surname`}
            class="block text-xs font-semibold tracking-wide text-[#555555] uppercase"
          >
            {t(COPY.auth.surnameLabel)}
          </label>
          <input
            id={`${props.idPrefix}-reg-surname`}
            type="text"
            autocomplete="family-name"
            value={props.state.surname()}
            onInput={(e) => props.state.setSurname(e.currentTarget.value)}
            class="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm text-[#111111] focus:border-[#56ab29] focus:outline-none"
          />
        </div>
      </div>
      <div>
        <label
          for={`${props.idPrefix}-reg-phone`}
          class="block text-xs font-semibold tracking-wide text-[#555555] uppercase"
        >
          {t(COPY.auth.phoneLabel)}
        </label>
        <input
          id={`${props.idPrefix}-reg-phone`}
          type="tel"
          autocomplete="tel"
          value={props.state.phone()}
          onInput={(e) => props.state.setPhone(e.currentTarget.value)}
          class="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm text-[#111111] focus:border-[#56ab29] focus:outline-none"
        />
      </div>
      <div>
        <label
          for={`${props.idPrefix}-reg-email`}
          class="block text-xs font-semibold tracking-wide text-[#555555] uppercase"
        >
          {t(COPY.auth.emailLabel)}
        </label>
        <input
          id={`${props.idPrefix}-reg-email`}
          type="email"
          autocomplete="email"
          required
          value={props.state.email()}
          onInput={(e) => props.state.setEmail(e.currentTarget.value)}
          placeholder={t(COPY.auth.emailPlaceholder)}
          class="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm text-[#111111] focus:border-[#56ab29] focus:outline-none"
        />
      </div>
      <div>
        <label
          for={`${props.idPrefix}-reg-password`}
          class="block text-xs font-semibold tracking-wide text-[#555555] uppercase"
        >
          {t(COPY.auth.passwordLabel)}
        </label>
        <input
          id={`${props.idPrefix}-reg-password`}
          type="password"
          autocomplete="new-password"
          minLength={8}
          required
          value={props.state.password()}
          onInput={(e) => props.state.setPassword(e.currentTarget.value)}
          placeholder={t(COPY.auth.passwordPlaceholder)}
          class="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm text-[#111111] focus:border-[#56ab29] focus:outline-none"
        />
      </div>
      <label class="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-[#555555]">
        <input
          type="checkbox"
          checked={props.state.privacyAccepted()}
          onChange={(e) => props.state.setPrivacyAccepted(e.currentTarget.checked)}
          class="mt-0.5 h-4 w-4 rounded border-stone-300 accent-[#56ab29]"
        />
        <span>{t(COPY.auth.privacyConsent)}</span>
      </label>
      <Button
        variant="brand"
        type="submit"
        disabled={props.state.submitting()}
        class="w-full py-3 font-semibold"
      >
        {t(COPY.auth.createAccountButton)}
      </Button>
    </form>
  );
}
