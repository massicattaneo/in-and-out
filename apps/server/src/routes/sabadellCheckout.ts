import type { Hono } from "hono";
import { handleSabadellCheckout } from "./sabadellCheckout/checkoutSubmission.js";
import type { RegisterSabadellCheckoutRoutesOptions } from "./sabadellCheckout/contracts.js";
import { handleSabadellConfirm } from "./sabadellCheckout/orderConfirmation.js";
import { handleSabadellNotify } from "./sabadellCheckout/webhookNotification.js";

export type { RegisterSabadellCheckoutRoutesOptions } from "./sabadellCheckout/contracts.js";

/** Registers Sabadell/PAYCOMET checkout, confirmation, and webhook routes. */
export function registerSabadellCheckoutRoutes(
  app: Hono,
  options: RegisterSabadellCheckoutRoutesOptions,
) {
  app.post("/api/sabadell/checkout", (c) => handleSabadellCheckout(c, options));
  app.post("/api/sabadell/confirm", (c) => handleSabadellConfirm(c, options));
  app.post("/api/sabadell/notify", (c) => handleSabadellNotify(c, options));
}
