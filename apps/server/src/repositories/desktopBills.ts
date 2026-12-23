/**
 * Desktop client daily invoicing repository: signed PDF paths, sequential bill numbering,
 * daily cash grouping, invoice persistence, and email delivery.
 */
export {
  buildSignedBillPdfDownloadPath,
  buildSignedBillPdfViewPath,
} from "./desktopBills/billNormalization.js";
export {
  computeNextSequentialBillNumber,
  generateNextBillNumberForCenter,
} from "./desktopBills/billNumberSequence.js";
export {
  fetchDesktopClientBillDays,
  groupClientCashRowsByDay,
  type RawCashRowForGrouping,
} from "./desktopBills/clientBillDays.js";
export {
  fetchDesktopClientBillPdfData,
  saveDesktopClientBill,
  type ClientBillPdfData,
} from "./desktopBills/billPersistence.js";
export { sendDesktopClientBillEmail } from "./desktopBills/billEmailDelivery.js";
