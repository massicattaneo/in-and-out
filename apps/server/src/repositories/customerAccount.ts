/**
 * Customer account identity resolution, profile updates, overview, order invoicing, and GDPR deletion.
 */
export {
  buildBookingClientMatch,
  buildMongoIdFilter,
  normalizeEmail,
} from "./customerAccount/customerIdentifiers.js";
export {
  buildLegacyEnrichment,
  findLegacyUserByEmail,
  findLegacyUserById,
  resolveAuthenticatedCustomer,
  updateCustomerProfile,
  type RawSessionUser,
} from "./customerAccount/customerIdentity.js";
export {
  loadBookingDisplayContext,
  mapBookingDoc,
  type BookingDisplayContext,
} from "./customerAccount/bookingDisplayContext.js";
export { fetchCustomerAccountOverview } from "./customerAccount/accountOverview.js";
export { requestCustomerOrderInvoice } from "./customerAccount/orderInvoicing.js";
export {
  AccountDeletionBlockedError,
  assertCustomerEligibleForDeletion,
  deleteCustomerAccount,
  purgeCustomerDataAfterDeletion,
} from "./customerAccount/accountDeletion.js";
