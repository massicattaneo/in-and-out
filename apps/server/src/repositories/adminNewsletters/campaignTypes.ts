import type { NewsletterAudienceFilter, NewsletterCampaignStatus } from "@in-and-out/domain";
import type { ObjectId } from "mongodb";

export const NEWSLETTER_CAMPAIGNS_COLLECTION = "newsletter_campaigns";

export interface BrevoConfig {
  apiKey: string;
  senderEmail: string;
  senderName?: string;
}

export interface NewsletterRecipient {
  email: string;
  name: string;
  locale: "es" | "en";
}

export interface NewsletterCampaignDoc {
  _id: ObjectId;
  subject: string;
  headline: string;
  body: string;
  imageUrl: string;
  ctaLabel: string;
  ctaUrl: string;
  audience: NewsletterAudienceFilter;
  status: NewsletterCampaignStatus;
  sendFromDate: string;
  recipients: NewsletterRecipient[];
  totalRecipients: number;
  sentCount: number;
  failedCount: number;
  provider: "brevo" | "smtp" | null;
  createdBy: string;
  createdAtMs: number;
  lastBatchAtMs: number | null;
  completedAtMs: number | null;
  lastError: string | null;
}
