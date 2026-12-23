import type { SabadellCheckoutConfig } from "@in-and-out/domain";
import { Button } from "@in-and-out/ui";
import { createEffect, onCleanup, onMount, Show } from "solid-js";
import { isServer } from "solid-js/web";
import { COPY, useLocale } from "../i18n";
import { formatEuroPrice } from "../treatmentHelpers";

export interface CheckoutPaymentSectionProps {
  checkoutConfig: SabadellCheckoutConfig;
  apiBaseUrl: string;
  serializedCheckoutPayload: string;
  cardHolder: string;
  onCardHolderInput: (value: string) => void;
  expMonth: string;
  onExpMonthInput: (value: string) => void;
  expYear: string;
  onExpYearInput: (value: string) => void;
  acceptTerms: boolean;
  onAcceptTermsChange: (accepted: boolean) => void;
  onOpenTermsModal: () => void;
  canPay: boolean;
  submitting: boolean;
  displayTotalEur: number;
  onRefreshNonce: () => void;
  validateBeforeSubmit: () => string | null;
  onValidationError: (error: string | null) => void;
  onSubmittingChange: (submitting: boolean) => void;
}

function PaycometCardFields(props: {
  cardHolder: string;
  onCardHolderInput: (value: string) => void;
  expMonth: string;
  onExpMonthInput: (value: string) => void;
  expYear: string;
  onExpYearInput: (value: string) => void;
}) {
  const { t } = useLocale();

  return (
    <>
      <div>
        <label
          for="cc-name"
          class="block text-xs font-semibold tracking-wide text-[#555555] uppercase"
        >
          {t(COPY.checkout.cardHolderLabel)}
        </label>
        <input
          id="cc-name"
          type="text"
          required
          autocomplete="cc-name"
          data-paycomet="cardHolderName"
          name="cc-name"
          value={props.cardHolder}
          onInput={(e) => props.onCardHolderInput(e.currentTarget.value)}
          placeholder={t(COPY.checkout.cardHolderPlaceholder)}
          class="mt-1.5 w-full rounded-xl border border-stone-300 px-4 py-2.5 text-sm text-[#111111] focus:border-[#56ab29] focus:outline-none"
        />
      </div>

      <div>
        <span class="block text-xs font-semibold tracking-wide text-[#555555] uppercase">
          {t(COPY.checkout.cardNumberLabel)}
        </span>
        <div class="mt-1.5 rounded-xl border border-stone-300 bg-white px-3 py-1.5 focus-within:border-[#56ab29]">
          <div id="paycomet-pan" class="h-[38px] w-full" />
          <input
            autocomplete="cc-number"
            attr:paycomet-name="pan"
            attr:paycomet-style="width: 100%; height: 34px; font-size: 15px; border: 0; outline: none; background: transparent; color: #111111;"
            attr:paycomet-placeholder={t(COPY.checkout.cardNumberPlaceholder)}
          />
        </div>
      </div>

      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <span class="block text-xs font-semibold tracking-wide text-[#555555] uppercase">
            {t(COPY.checkout.cardExpiryLabel)}
          </span>
          <div class="mt-1.5 flex items-center gap-2">
            <input
              type="text"
              inputMode="numeric"
              maxLength={2}
              required
              name="cc-exp-month"
              autocomplete="cc-exp-month"
              data-paycomet="dateMonth"
              value={props.expMonth}
              onInput={(e) =>
                props.onExpMonthInput(e.currentTarget.value.replace(/\D/g, "").slice(0, 2))
              }
              placeholder="MM"
              aria-label="Expiry month"
              class="w-20 rounded-xl border border-stone-300 px-3 py-2.5 text-center text-sm text-[#111111] tabular-nums focus:border-[#56ab29] focus:outline-none"
            />
            <span class="text-stone-400">/</span>
            <input
              type="text"
              inputMode="numeric"
              maxLength={2}
              required
              name="cc-exp-year"
              autocomplete="cc-exp-year"
              data-paycomet="dateYear"
              value={props.expYear}
              onInput={(e) =>
                props.onExpYearInput(e.currentTarget.value.replace(/\D/g, "").slice(0, 2))
              }
              placeholder="AA"
              aria-label="Expiry year"
              class="w-20 rounded-xl border border-stone-300 px-3 py-2.5 text-center text-sm text-[#111111] tabular-nums focus:border-[#56ab29] focus:outline-none"
            />
          </div>
        </div>

        <div>
          <span class="block text-xs font-semibold tracking-wide text-[#555555] uppercase">
            {t(COPY.checkout.cardCvvLabel)}
          </span>
          <div class="mt-1.5 rounded-xl border border-stone-300 bg-white px-3 py-1.5 focus-within:border-[#56ab29]">
            <div id="paycomet-cvc2" class="h-[34px] w-full" />
            <input
              required
              type="text"
              autocomplete="cc-csc"
              attr:paycomet-name="cvc2"
              attr:paycomet-style="width: 100%; height: 32px; font-size: 15px; border: 0; outline: none; background: transparent; color: #111111;"
              attr:paycomet-placeholder="CVV2"
            />
          </div>
        </div>
      </div>
    </>
  );
}

function PaycometPaymentForm(props: CheckoutPaymentSectionProps) {
  const { locale, t } = useLocale();
  let formRef: HTMLFormElement | undefined;
  let errorMsgRef: HTMLDivElement | undefined;

  // Load PAYCOMET JetIframe script dynamically once the form is mounted
  createEffect(() => {
    if (isServer || typeof document === "undefined") return;
    const scriptId = "paycomet-jetiframe-script";
    const existing = document.getElementById(scriptId);
    if (existing) existing.remove();

    const script = document.createElement("script");
    script.id = scriptId;
    script.src = `${props.checkoutConfig.iframeUrl}?lang=${locale()}`;
    script.async = true;
    document.body.appendChild(script);

    onCleanup(() => {
      script.remove();
    });
  });

  // Reset submitting spinner on PAYCOMET client-side errors & validate in capture phase before submit
  onMount(() => {
    if (isServer) return;
    if (typeof MutationObserver !== "undefined" && errorMsgRef) {
      const observer = new MutationObserver(() => {
        if (errorMsgRef?.textContent?.trim()) {
          props.onSubmittingChange(false);
        }
      });
      observer.observe(errorMsgRef, { childList: true, subtree: true, characterData: true });
      onCleanup(() => observer.disconnect());
    }
    if (!formRef) return;
    const onCaptureSubmit = (event: Event) => {
      props.onValidationError(null);
      const validationFailure = props.validateBeforeSubmit();
      if (validationFailure) {
        event.preventDefault();
        event.stopImmediatePropagation();
        props.onValidationError(validationFailure);
        return;
      }
      props.onSubmittingChange(true);
    };
    formRef.addEventListener("submit", onCaptureSubmit, { capture: true });
    onCleanup(() => {
      formRef?.removeEventListener("submit", onCaptureSubmit, { capture: true });
    });
  });

  return (
    <form
      ref={formRef}
      id="paycometPaymentForm"
      action={`${props.apiBaseUrl}/api/sabadell/checkout`}
      method="post"
      class="mt-5 space-y-4"
    >
      <input type="hidden" name="checkoutPayload" value={props.serializedCheckoutPayload} />
      <input type="hidden" name="locale" value={locale()} />
      <input type="hidden" data-paycomet="jetID" value={props.checkoutConfig.jetId ?? ""} />

      <PaycometCardFields
        cardHolder={props.cardHolder}
        onCardHolderInput={(value) => props.onCardHolderInput(value)}
        expMonth={props.expMonth}
        onExpMonthInput={(value) => props.onExpMonthInput(value)}
        expYear={props.expYear}
        onExpYearInput={(value) => props.onExpYearInput(value)}
      />

      <div
        ref={errorMsgRef}
        id="paymentErrorMsg"
        role="alert"
        class="text-xs font-medium text-rose-700 empty:hidden"
      />

      <label class="flex cursor-pointer items-start gap-2.5 rounded-xl border border-stone-200 bg-[#fafaf9] p-3.5 text-xs text-[#555555]">
        <input
          type="checkbox"
          checked={props.acceptTerms}
          onChange={(e) => props.onAcceptTermsChange(e.currentTarget.checked)}
          class="mt-0.5 h-4 w-4 rounded border-stone-300 accent-[#56ab29]"
        />
        <span>
          {t(COPY.checkout.termsLabelBefore)}{" "}
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              props.onOpenTermsModal();
            }}
            class="cursor-pointer font-semibold text-[#111111] underline decoration-[#56ab29] underline-offset-2 hover:text-[#36671b]"
          >
            {t(COPY.checkout.termsLinkLabel)}
          </button>
          .
        </span>
      </label>

      <Button
        variant="brand"
        type="submit"
        disabled={!props.canPay}
        onClick={() => props.onRefreshNonce()}
        class="w-full py-3.5 text-base font-bold"
      >
        <Show when={!props.submitting} fallback={<span>{t(COPY.checkout.payingLabel)}</span>}>
          <span>
            {t(COPY.checkout.payButtonPrefix)} {formatEuroPrice(props.displayTotalEur)}{" "}
            {t(COPY.checkout.payButtonSuffix)}
          </span>
        </Show>
      </Button>
    </form>
  );
}

export function CheckoutPaymentSection(props: CheckoutPaymentSectionProps) {
  const { t } = useLocale();

  return (
    <section class="rounded-3xl border border-black/8 bg-white p-6 shadow-xs">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 class="text-lg font-bold text-[#111111]">{t(COPY.checkout.paymentStepTitle)}</h2>
          <p class="mt-1 text-xs text-[#7d7d7d]">{t(COPY.checkout.paymentStepDesc)}</p>
        </div>
        <div class="flex items-center gap-1.5 text-[11px] font-bold tracking-wider uppercase">
          <span class="rounded-md border border-stone-200 bg-[#f7f7f6] px-2 py-1 text-[#0066a1]">
            SABADELL
          </span>
          <span class="rounded-md border border-stone-200 bg-[#f7f7f6] px-2 py-1 text-[#111111]">
            VISA
          </span>
          <span class="rounded-md border border-stone-200 bg-[#f7f7f6] px-2 py-1 text-[#111111]">
            MC
          </span>
        </div>
      </div>

      <Show
        when={props.checkoutConfig.enabled && props.checkoutConfig.jetId}
        fallback={
          <div class="mt-5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
            <div class="font-bold">{t(COPY.checkout.gatewayUnavailableTitle)}</div>
            <p class="mt-1 text-xs">{t(COPY.checkout.gatewayUnavailableDesc)}</p>
          </div>
        }
      >
        <PaycometPaymentForm
          checkoutConfig={props.checkoutConfig}
          apiBaseUrl={props.apiBaseUrl}
          serializedCheckoutPayload={props.serializedCheckoutPayload}
          cardHolder={props.cardHolder}
          onCardHolderInput={(value) => props.onCardHolderInput(value)}
          expMonth={props.expMonth}
          onExpMonthInput={(value) => props.onExpMonthInput(value)}
          expYear={props.expYear}
          onExpYearInput={(value) => props.onExpYearInput(value)}
          acceptTerms={props.acceptTerms}
          onAcceptTermsChange={(accepted) => props.onAcceptTermsChange(accepted)}
          onOpenTermsModal={() => props.onOpenTermsModal()}
          canPay={props.canPay}
          submitting={props.submitting}
          displayTotalEur={props.displayTotalEur}
          onRefreshNonce={() => props.onRefreshNonce()}
          validateBeforeSubmit={() => props.validateBeforeSubmit()}
          onValidationError={(err) => props.onValidationError(err)}
          onSubmittingChange={(value) => props.onSubmittingChange(value)}
        />
      </Show>

      <ul class="mt-5 space-y-1.5 border-t border-stone-100 pt-4 text-xs text-[#7d7d7d]">
        <li>✓ {t(COPY.checkout.trustSsl)}</li>
        <li>✓ {t(COPY.checkout.trustInstantPdf)}</li>
        <li>✓ {t(COPY.checkout.trustValidity)}</li>
      </ul>
    </section>
  );
}
