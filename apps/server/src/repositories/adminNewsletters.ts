export {
  estimateNewsletterAudience,
  resolveNewsletterAudience,
} from "./adminNewsletters/audienceResolution.js";
export {
  buildNewsletterCampaignEmailMessage,
  dispatchNewsletterEmail,
  sendTestNewsletterEmail,
} from "./adminNewsletters/campaignDelivery.js";
export {
  cancelNewsletterCampaign,
  createNewsletterCampaign,
  listNewsletterCampaigns,
} from "./adminNewsletters/campaignPersistence.js";
export {
  NEWSLETTER_CAMPAIGNS_COLLECTION,
  type BrevoConfig,
  type NewsletterCampaignDoc,
  type NewsletterRecipient,
} from "./adminNewsletters/campaignTypes.js";
