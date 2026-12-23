/**
 * Desktop online orders, online gift fulfillment/conversion, and QR resolution repository.
 */
export {
  fetchDesktopPendingProductOrders,
  markDesktopOrderProductsSent,
} from "./desktopOrders/pendingProductOrders.js";
export {
  fetchDesktopPendingOnlineGifts,
  markDesktopOnlineGiftUsed,
} from "./desktopOrders/pendingOnlineGifts.js";
export { convertDesktopOnlineGiftToClientBonus } from "./desktopOrders/onlineGiftConversion.js";
export { extractGiftIdFromQrCode, resolveDesktopQrCode } from "./desktopOrders/qrResolution.js";
