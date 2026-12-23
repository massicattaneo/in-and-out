import { checkoutSubmitInputSchema } from "@in-and-out/domain";
import type { Context } from "hono";
import type { z } from "zod";
import type { CheckoutLocale } from "./contracts.js";

export type CheckoutSubmitInput = z.infer<typeof checkoutSubmitInputSchema>;

export type ParsedCheckoutFormResult =
  | {
      ok: true;
      locale: CheckoutLocale;
      input: CheckoutSubmitInput;
      paytpvToken: string;
    }
  | {
      ok: false;
      locale: CheckoutLocale;
      errorSlug: string;
    };

async function readFormBody(c: Context): Promise<Record<string, string | File> | null> {
  try {
    return await c.req.parseBody();
  } catch {
    return null;
  }
}

function parseCheckoutPayloadJson(
  rawPayload: string,
): { ok: true; value: unknown } | { ok: false } {
  if (!rawPayload || rawPayload.length > 65_536) {
    return { ok: false };
  }
  try {
    return { ok: true, value: JSON.parse(rawPayload) };
  } catch {
    return { ok: false };
  }
}

/** Parses and validates the multipart/urlencoded Sabadell checkout submission form. */
export async function parseCheckoutSubmissionForm(c: Context): Promise<ParsedCheckoutFormResult> {
  const rawBody = await readFormBody(c);
  if (!rawBody) {
    return { ok: false, locale: "es", errorSlug: "invalid_payload" };
  }

  const rawLocale = typeof rawBody.locale === "string" ? rawBody.locale.trim() : "";
  const initialLocale: CheckoutLocale = rawLocale === "en" ? "en" : "es";

  const rawCheckoutPayload =
    typeof rawBody.checkoutPayload === "string" ? rawBody.checkoutPayload : "";
  const parsedJson = parseCheckoutPayloadJson(rawCheckoutPayload);
  if (!parsedJson.ok) {
    return { ok: false, locale: initialLocale, errorSlug: "invalid_payload" };
  }

  const parsedInput = checkoutSubmitInputSchema.safeParse(parsedJson.value);
  if (!parsedInput.success) {
    return { ok: false, locale: initialLocale, errorSlug: "invalid_item" };
  }

  const locale = parsedInput.data.locale;
  const paytpvToken = typeof rawBody.paytpvToken === "string" ? rawBody.paytpvToken.trim() : "";
  if (paytpvToken.length < 8 || paytpvToken.length > 512) {
    return { ok: false, locale, errorSlug: "card_token_missing" };
  }

  return { ok: true, locale, input: parsedInput.data, paytpvToken };
}
