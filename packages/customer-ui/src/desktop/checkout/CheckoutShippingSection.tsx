import { Show } from "solid-js";
import { COPY, useLocale } from "../i18n";
import { formatEuroPrice } from "../treatmentHelpers";
import { isValidSpanishCap } from "./checkoutModel";

export interface CheckoutShippingSectionProps {
  remainingForFreeShippingEur: number;
  isGiftShipping: boolean;
  onGiftShippingChange: (isGift: boolean) => void;
  shipName: string;
  onShipNameInput: (value: string) => void;
  shipPhone: string;
  onShipPhoneInput: (value: string) => void;
  shipAddress: string;
  onShipAddressInput: (value: string) => void;
  shipCity: string;
  onShipCityInput: (value: string) => void;
  shipCap: string;
  onShipCapInput: (value: string) => void;
}

function ShippingFreeBanner(props: { remainingForFreeShippingEur: number }) {
  const { t } = useLocale();
  const isUnlocked = () => props.remainingForFreeShippingEur === 0;

  return (
    <div
      class={`mt-4 rounded-xl border px-4 py-2.5 text-xs font-semibold ${
        isUnlocked()
          ? "border-[#56ab29]/30 bg-[#f5f9f2] text-[#36671b]"
          : "border-stone-200 bg-[#f7f7f6] text-[#555555]"
      }`}
    >
      <Show
        when={isUnlocked()}
        fallback={
          <span>
            {t(COPY.checkout.freeShippingRemainingPrefix)}{" "}
            <strong>{formatEuroPrice(props.remainingForFreeShippingEur)}</strong>{" "}
            {t(COPY.checkout.freeShippingRemainingSuffix)}
          </span>
        }
      >
        <span>✓ {t(COPY.checkout.freeShippingUnlocked)}</span>
      </Show>
    </div>
  );
}

function ShippingGiftToggle(props: {
  isGiftShipping: boolean;
  onGiftShippingChange: (isGift: boolean) => void;
}) {
  const { t } = useLocale();

  return (
    <div class="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-200 bg-[#fafaf9] px-4 py-2.5">
      <span class="text-xs font-semibold text-[#111111]">{t(COPY.checkout.isGiftLabel)}</span>
      <div class="inline-flex rounded-lg border border-stone-300 bg-white p-0.5">
        <button
          type="button"
          onClick={() => props.onGiftShippingChange(false)}
          class={`cursor-pointer rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
            !props.isGiftShipping
              ? "bg-[#111111] text-white"
              : "text-[#555555] hover:text-[#111111]"
          }`}
        >
          {t(COPY.checkout.isGiftNo)}
        </button>
        <button
          type="button"
          onClick={() => props.onGiftShippingChange(true)}
          class={`cursor-pointer rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
            props.isGiftShipping ? "bg-[#56ab29] text-white" : "text-[#555555] hover:text-[#111111]"
          }`}
        >
          {t(COPY.checkout.isGiftYes)}
        </button>
      </div>
    </div>
  );
}

function ShippingAddressInputs(props: {
  shipName: string;
  onShipNameInput: (value: string) => void;
  shipPhone: string;
  onShipPhoneInput: (value: string) => void;
  shipAddress: string;
  onShipAddressInput: (value: string) => void;
  shipCity: string;
  onShipCityInput: (value: string) => void;
  shipCap: string;
  onShipCapInput: (value: string) => void;
}) {
  const { t } = useLocale();

  return (
    <div class="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
      <div>
        <label
          for="ship-name"
          class="block text-xs font-semibold tracking-wide text-[#555555] uppercase"
        >
          {t(COPY.checkout.shipNameLabel)}
        </label>
        <input
          id="ship-name"
          type="text"
          required
          autocomplete="name"
          value={props.shipName}
          onInput={(e) => props.onShipNameInput(e.currentTarget.value)}
          placeholder={t(COPY.checkout.shipNamePlaceholder)}
          class="mt-1.5 w-full rounded-xl border border-stone-300 px-4 py-2.5 text-sm text-[#111111] focus:border-[#56ab29] focus:outline-none"
        />
      </div>
      <div>
        <label
          for="ship-phone"
          class="block text-xs font-semibold tracking-wide text-[#555555] uppercase"
        >
          {t(COPY.checkout.shipPhoneLabel)}
        </label>
        <input
          id="ship-phone"
          type="tel"
          required
          autocomplete="tel"
          value={props.shipPhone}
          onInput={(e) => props.onShipPhoneInput(e.currentTarget.value)}
          placeholder={t(COPY.checkout.shipPhonePlaceholder)}
          class="mt-1.5 w-full rounded-xl border border-stone-300 px-4 py-2.5 text-sm text-[#111111] focus:border-[#56ab29] focus:outline-none"
        />
      </div>
      <div class="sm:col-span-2">
        <label
          for="ship-address"
          class="block text-xs font-semibold tracking-wide text-[#555555] uppercase"
        >
          {t(COPY.checkout.shipAddressLabel)}
        </label>
        <input
          id="ship-address"
          type="text"
          required
          autocomplete="street-address"
          value={props.shipAddress}
          onInput={(e) => props.onShipAddressInput(e.currentTarget.value)}
          placeholder={t(COPY.checkout.shipAddressPlaceholder)}
          class="mt-1.5 w-full rounded-xl border border-stone-300 px-4 py-2.5 text-sm text-[#111111] focus:border-[#56ab29] focus:outline-none"
        />
      </div>
      <div>
        <label
          for="ship-city"
          class="block text-xs font-semibold tracking-wide text-[#555555] uppercase"
        >
          {t(COPY.checkout.shipCityLabel)}
        </label>
        <input
          id="ship-city"
          type="text"
          required
          autocomplete="address-level2"
          value={props.shipCity}
          onInput={(e) => props.onShipCityInput(e.currentTarget.value)}
          placeholder={t(COPY.checkout.shipCityPlaceholder)}
          class="mt-1.5 w-full rounded-xl border border-stone-300 px-4 py-2.5 text-sm text-[#111111] focus:border-[#56ab29] focus:outline-none"
        />
      </div>
      <div>
        <label
          for="ship-cap"
          class="block text-xs font-semibold tracking-wide text-[#555555] uppercase"
        >
          {t(COPY.checkout.shipCapLabel)}
        </label>
        <input
          id="ship-cap"
          type="text"
          inputMode="numeric"
          maxLength={5}
          required
          autocomplete="postal-code"
          value={props.shipCap}
          onInput={(e) => props.onShipCapInput(e.currentTarget.value)}
          placeholder={t(COPY.checkout.shipCapPlaceholder)}
          class="mt-1.5 w-full rounded-xl border border-stone-300 px-4 py-2.5 text-sm text-[#111111] focus:border-[#56ab29] focus:outline-none"
        />
        <Show when={props.shipCap.trim().length > 0 && !isValidSpanishCap(props.shipCap)}>
          <p class="mt-1 text-xs text-rose-700">{t(COPY.checkout.shipCapInvalidHint)}</p>
        </Show>
      </div>
    </div>
  );
}

export function CheckoutShippingSection(props: CheckoutShippingSectionProps) {
  const { t } = useLocale();

  return (
    <section class="rounded-3xl border border-black/8 bg-white p-6 shadow-xs">
      <div class="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 class="text-lg font-bold text-[#111111]">{t(COPY.checkout.shippingStepTitle)}</h2>
          <p class="mt-1 text-xs text-[#7d7d7d]">{t(COPY.checkout.shippingStepDesc)}</p>
        </div>
      </div>

      <ShippingFreeBanner remainingForFreeShippingEur={props.remainingForFreeShippingEur} />
      <ShippingGiftToggle
        isGiftShipping={props.isGiftShipping}
        onGiftShippingChange={(isGift) => props.onGiftShippingChange(isGift)}
      />
      <ShippingAddressInputs
        shipName={props.shipName}
        onShipNameInput={(value) => props.onShipNameInput(value)}
        shipPhone={props.shipPhone}
        onShipPhoneInput={(value) => props.onShipPhoneInput(value)}
        shipAddress={props.shipAddress}
        onShipAddressInput={(value) => props.onShipAddressInput(value)}
        shipCity={props.shipCity}
        onShipCityInput={(value) => props.onShipCityInput(value)}
        shipCap={props.shipCap}
        onShipCapInput={(value) => props.onShipCapInput(value)}
      />
    </section>
  );
}
