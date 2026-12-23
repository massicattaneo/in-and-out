/**
 * Authoritative Sabadell checkout quoting, order persistence, PDF receipt payloads, and payment confirmation.
 */
export { CheckoutError, type CheckoutErrorCode } from "./checkout/checkoutError.js";
export {
  fetchCheckoutSettings,
  validateShippingAddress,
  type CheckoutSettings,
} from "./checkout/checkoutSettings.js";
export { computeAuthoritativeOrderQuote } from "./checkout/orderQuote.js";
export {
  createPendingSabadellOrder,
  type PendingSabadellOrderResult,
} from "./checkout/pendingOrder.js";
export { buildOrderPdfPayloadFromDoc, resolveOrderTotalEur } from "./checkout/orderReceiptPdf.js";
export {
  confirmSabadellOrder,
  type ConfirmSabadellOrderOptions,
} from "./checkout/orderConfirmation.js";
