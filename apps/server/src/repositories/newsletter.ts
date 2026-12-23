/**
 * Newsletter subscription repository: subscriber persistence, profile sync,
 * double opt-in subscription confirmation, and token/owner unsubscription workflows.
 */
export {
  fetchAuthenticatedNewsletterStatus,
  syncNewsletterSubscriberFromProfile,
  type NewsletterServiceOptions,
} from "./newsletter/subscriberPersistence.js";
export {
  confirmNewsletterSubscription,
  subscribeToNewsletter,
} from "./newsletter/subscriptionWorkflow.js";
export {
  requestNewsletterUnsubscribe,
  unsubscribeNewsletterWithToken,
} from "./newsletter/unsubscriptionWorkflow.js";
