import type { CheckoutSendToInput } from "@in-and-out/domain";
import type { Db } from "mongodb";
import { CheckoutError } from "./checkoutError.js";

const DEFAULT_FREE_CHARGE_LIMIT_EUR = 60;
const DEFAULT_SENDING_CHARGE_EUR = 6;
const SPANISH_POSTAL_CODE_PATTERN = /^(?:0[1-9]|[1-4]\d|5[0-2])\d{3}$/;

export interface CheckoutSettings {
  freeChargeLimitEur: number;
  sendingChargeEur: number;
}

export type ValidatedShippingAddress = Required<
  Pick<CheckoutSendToInput, "name" | "address" | "city" | "cap" | "tel">
> & {
  isGift: number;
};

function resolveNonNegativeSetting(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : fallback;
}

function normalizeShippingField(value: string | undefined): string {
  return value ? value.trim() : "";
}

function assertShippingConstraint(valid: boolean, message: string): void {
  if (!valid) {
    throw new CheckoutError("INVALID_SHIPPING", message, 400);
  }
}

/** Reads shipping threshold and delivery fee from MongoDB `settings` with safe fallbacks. */
export async function fetchCheckoutSettings(db: Db): Promise<CheckoutSettings> {
  const doc = await db.collection("settings").findOne({});
  const freeChargeLimitEur = resolveNonNegativeSetting(
    doc?.freeChargeLimit,
    DEFAULT_FREE_CHARGE_LIMIT_EUR,
  );
  const sendingChargeEur = resolveNonNegativeSetting(
    doc?.sendingCharge,
    DEFAULT_SENDING_CHARGE_EUR,
  );

  return { freeChargeLimitEur, sendingChargeEur };
}

/** Validates Spanish shipping details required when an order includes physical products. */
export function validateShippingAddress(
  sendTo: CheckoutSendToInput | undefined,
): ValidatedShippingAddress {
  if (!sendTo) {
    throw new CheckoutError("INVALID_SHIPPING", "Shipping address is required for products", 400);
  }

  const name = normalizeShippingField(sendTo.name);
  const address = normalizeShippingField(sendTo.address);
  const city = normalizeShippingField(sendTo.city);
  const cap = normalizeShippingField(sendTo.cap);
  const tel = normalizeShippingField(sendTo.tel);
  const phoneDigits = tel.replace(/\D/g, "");

  assertShippingConstraint(name.length >= 2, "Recipient name is required");
  assertShippingConstraint(address.length >= 5, "Street address is required");
  assertShippingConstraint(city.length >= 2, "City is required");
  assertShippingConstraint(
    SPANISH_POSTAL_CODE_PATTERN.test(cap),
    "Valid 5-digit Spanish postal code is required",
  );
  assertShippingConstraint(
    phoneDigits.length >= 7 && phoneDigits.length <= 15,
    "Valid contact phone number is required",
  );

  return {
    name,
    address,
    city,
    cap,
    tel,
    isGift: sendTo.isGift === 1 ? 1 : 0,
  };
}
