import { Show } from "solid-js";
import { COPY, useLocale } from "../i18n";
import { isValidEmail } from "./checkoutModel";

export interface CheckoutContactSectionProps {
  email: string;
  onEmailInput: (value: string) => void;
  authenticated: boolean;
  userEmail: string | undefined;
}

export function CheckoutContactSection(props: CheckoutContactSectionProps) {
  const { t } = useLocale();
  const isLockedEmail = () => Boolean(props.authenticated && props.userEmail);

  return (
    <section class="rounded-3xl border border-black/8 bg-white p-6 shadow-xs">
      <h2 class="text-lg font-bold text-[#111111]">{t(COPY.checkout.contactStepTitle)}</h2>
      <p class="mt-1 text-xs text-[#7d7d7d]">{t(COPY.checkout.contactStepDesc)}</p>

      <div class="mt-4">
        <label
          for="checkout-email"
          class="block text-xs font-semibold tracking-wide text-[#555555] uppercase"
        >
          {t(COPY.checkout.emailLabel)}
        </label>
        <input
          id="checkout-email"
          type="email"
          required
          autocomplete="email"
          value={props.email}
          readOnly={isLockedEmail()}
          onInput={(e) => props.onEmailInput(e.currentTarget.value)}
          placeholder={t(COPY.checkout.emailPlaceholder)}
          class="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm text-[#111111] read-only:bg-stone-100 focus:border-[#56ab29] focus:outline-none"
        />
        <Show when={isLockedEmail()}>
          <p class="mt-1.5 text-xs font-medium text-[#36671b]">
            {t(COPY.checkout.signedInAs)} {props.userEmail}
          </p>
        </Show>
        <Show when={props.email.trim().length > 0 && !isValidEmail(props.email)}>
          <p class="mt-1.5 text-xs text-rose-700">{t(COPY.checkout.emailInvalidHint)}</p>
        </Show>
      </div>
    </section>
  );
}
