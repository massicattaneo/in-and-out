import { z } from "zod";
import { trimChar } from "../formatting/strings.js";
import {
  beautyPartyCodeSchema,
  bonusCardCodeSchema,
  equipmentCodeSchema,
  mongoIdSchema,
  newsCodeSchema,
  productCodeSchema,
  promotionCodeSchema,
  treatmentCodeSchema,
} from "./primitives.js";

/** Localized treatment fields stored for additional languages (e.g. English). */
export const treatmentTranslationSchema = z.object({
  type: z.string().min(1),
  title: z.string().min(1),
  description: z.string(),
});
export type TreatmentTranslation = z.infer<typeof treatmentTranslationSchema>;

export const treatmentTranslationsSchema = z.object({
  en: treatmentTranslationSchema,
});
export type TreatmentTranslations = z.infer<typeof treatmentTranslationsSchema>;

/** Document schema for the `treatments` collection. */
export const treatmentDocSchema = z.object({
  _id: mongoIdSchema,
  id: treatmentCodeSchema,
  type: z.string().min(1),
  title: z.string().min(1),
  price: z.number(),
  position: z.number(),
  photo: z.string(),
  description: z.string(),
  translations: treatmentTranslationsSchema.optional(),
  canBookOnline: z.boolean(),
  creation: z.number(),
  active: z.boolean(),
  averageDuration: z.number(),
  equipments: z.array(equipmentCodeSchema),
  needRoom: z.boolean(),
  deleted: z.boolean().optional(),
});
export type TreatmentDoc = z.infer<typeof treatmentDocSchema>;

/** Localized promotion fields stored for additional languages (e.g. English). */
export const promotionTranslationSchema = z.object({
  title: z.string().min(1),
  description: z.string(),
});
export type PromotionTranslation = z.infer<typeof promotionTranslationSchema>;

export const promotionTranslationsSchema = z.object({
  en: promotionTranslationSchema,
});
export type PromotionTranslations = z.infer<typeof promotionTranslationsSchema>;

/** Public-facing treatment DTO exposed to customer applications (omits internal operational fields). */
export const publicTreatmentSchema = z.object({
  id: treatmentCodeSchema,
  type: z.string().min(1),
  title: z.string().min(1),
  price: z.number(),
  promoPrice: z.number().optional(),
  promotionTitle: z.string().optional(),
  promotionTranslations: promotionTranslationsSchema.optional(),
  position: z.number(),
  photo: z.string(),
  description: z.string(),
  translations: treatmentTranslationsSchema.optional(),
  canBookOnline: z.boolean(),
  averageDuration: z.number(),
});
export type PublicTreatment = z.infer<typeof publicTreatmentSchema>;

/** Localized product fields stored for additional languages (e.g. English). */
export const productTranslationSchema = z.object({
  brand: z.string().min(1),
  category: z.string(),
  title: z.string().min(1),
  quantity: z.string(),
  description: z.string(),
});
export type ProductTranslation = z.infer<typeof productTranslationSchema>;

export const productTranslationsSchema = z.object({
  en: productTranslationSchema,
});
export type ProductTranslations = z.infer<typeof productTranslationsSchema>;

/** Document schema for the `products` collection. */
export const productDocSchema = z.object({
  _id: mongoIdSchema,
  id: productCodeSchema,
  created: z.number(),
  brand: z.string(),
  category: z.string(),
  position: z.number(),
  title: z.string().min(1),
  quantity: z.string(),
  price: z.number(),
  description: z.string(),
  photo: z.string(),
  available: z.boolean(),
  color: z.string(),
  online: z.boolean(),
  launchDate: z.number(),
  visibility: z.boolean(),
  translations: productTranslationsSchema.optional(),
  deleted: z.boolean().optional(),
});
export type ProductDoc = z.infer<typeof productDocSchema>;

/** Public-facing product DTO exposed to customer applications (omits internal fields and redacts protected prices when unauthenticated). */
export const publicProductSchema = z.object({
  id: productCodeSchema,
  brand: z.string().min(1),
  category: z.string(),
  position: z.number(),
  title: z.string().min(1),
  quantity: z.string(),
  price: z.number().optional(),
  promoPrice: z.number().optional(),
  promotionTitle: z.string().optional(),
  promotionTranslations: promotionTranslationsSchema.optional(),
  priceRequiresAuth: z.boolean(),
  description: z.string(),
  photo: z.string(),
  color: z.string(),
  launchDate: z.number(),
  translations: productTranslationsSchema.optional(),
});
export type PublicProduct = z.infer<typeof publicProductSchema>;

export const promotionDiscountRuleSchema = z.object({
  quantity: z.number(),
  id: z.string().min(1),
  multiplier: z.number(),
  operator: z.enum(["and", "or"]),
});

/** Document schema for the `promotions` collection. */
export const promotionDocSchema = z.object({
  _id: mongoIdSchema,
  id: promotionCodeSchema,
  created: z.number(),
  title: z.string().min(1),
  from: z.number(),
  to: z.number(),
  hashtags: z.string(),
  photo: z.string(),
  discounts: z.array(promotionDiscountRuleSchema),
  description: z.string(),
  translations: promotionTranslationsSchema.optional(),
  deleted: z.boolean().optional(),
});
export type PromotionDoc = z.infer<typeof promotionDocSchema>;

/** Public-facing active promotion DTO exposed on the home page highlights section. */
export const publicPromotionSchema = z.object({
  id: promotionCodeSchema,
  title: z.string().min(1),
  description: z.string(),
  photo: z.string(),
  from: z.number(),
  to: z.number(),
  translations: promotionTranslationsSchema.optional(),
  discountPercent: z.number().optional(),
  price: z.number().optional(),
  originalPrice: z.number().optional(),
  targetKind: z.enum(["treatment", "product", "bonus"]).optional(),
  targetId: z.string().optional(),
});
export type PublicPromotion = z.infer<typeof publicPromotionSchema>;

export const bonusCardTreatmentItemSchema = z.object({
  id: treatmentCodeSchema,
  quantity: z.number(),
});

/** Localized bonus pack fields stored for additional languages (e.g. English). */
export const bonusTranslationSchema = z.object({
  title: z.string().min(1),
  description: z.string(),
});
export type BonusTranslation = z.infer<typeof bonusTranslationSchema>;

export const bonusTranslationsSchema = z.object({
  en: bonusTranslationSchema,
});
export type BonusTranslations = z.infer<typeof bonusTranslationsSchema>;

/** Document schema for the `bonusCards` collection. */
export const bonusCardDocSchema = z.object({
  _id: mongoIdSchema,
  id: bonusCardCodeSchema,
  position: z.number(),
  title: z.string().min(1),
  description: z.string(),
  translations: bonusTranslationsSchema.optional(),
  price: z.number(),
  from: z.number(),
  to: z.number(),
  credit: z.number(),
  treatments: z.array(bonusCardTreatmentItemSchema),
  deleted: z.boolean().optional(),
});
export type BonusCardDoc = z.infer<typeof bonusCardDocSchema>;

/** Enriched treatment entry included inside a public-facing bonus pack DTO. */
export const publicBonusTreatmentSchema = z.object({
  id: treatmentCodeSchema,
  quantity: z.number(),
  title: z.string().min(1).optional(),
  type: z.string().min(1).optional(),
  price: z.number().optional(),
  photo: z.string().optional(),
  averageDuration: z.number().optional(),
  translations: treatmentTranslationsSchema.optional(),
});
export type PublicBonusTreatment = z.infer<typeof publicBonusTreatmentSchema>;

/** Public-facing bonus pack DTO exposed to customer applications (omits internal DB metadata). */
export const publicBonusSchema = z.object({
  id: bonusCardCodeSchema,
  position: z.number(),
  title: z.string().min(1),
  description: z.string(),
  translations: bonusTranslationsSchema.optional(),
  price: z.number(),
  regularPrice: z.number().optional(),
  credit: z.number(),
  totalSessions: z.number(),
  treatments: z.array(publicBonusTreatmentSchema),
});
export type PublicBonus = z.infer<typeof publicBonusSchema>;

/** Localized beauty party fields stored for additional languages (e.g. English). */
export const beautyPartyTranslationSchema = z.object({
  title: z.string().min(1),
  description: z.string(),
});
export type BeautyPartyTranslation = z.infer<typeof beautyPartyTranslationSchema>;

export const beautyPartyTranslationsSchema = z.object({
  en: beautyPartyTranslationSchema,
});
export type BeautyPartyTranslations = z.infer<typeof beautyPartyTranslationsSchema>;

/** Document schema for the `beautyParties` collection. */
export const beautyPartyDocSchema = z.object({
  _id: mongoIdSchema,
  id: beautyPartyCodeSchema,
  photo: z.string(),
  price: z.number(),
  title: z.string().min(1),
  description: z.string(),
  translations: beautyPartyTranslationsSchema.optional(),
  deleted: z.boolean().optional(),
  created: z.number(),
});
export type BeautyPartyDoc = z.infer<typeof beautyPartyDocSchema>;

/** Public-facing beauty party DTO exposed to customer applications (omits internal DB metadata). */
export const publicBeautyPartySchema = z.object({
  id: beautyPartyCodeSchema,
  title: z.string().min(1),
  description: z.string(),
  price: z.number(),
  photo: z.string(),
  translations: beautyPartyTranslationsSchema.optional(),
});
export type PublicBeautyParty = z.infer<typeof publicBeautyPartySchema>;

/** Localized news fields stored for additional languages (e.g. English). */
export const newsTranslationSchema = z.object({
  title: z.string().min(1),
  description: z.string(),
});
export type NewsTranslation = z.infer<typeof newsTranslationSchema>;

export const newsTranslationsSchema = z.object({
  en: newsTranslationSchema,
});
export type NewsTranslations = z.infer<typeof newsTranslationsSchema>;

/** Document schema for the `news` collection. */
export const newsDocSchema = z.object({
  _id: mongoIdSchema,
  id: newsCodeSchema,
  description: z.string(),
  date: z.number(),
  photo: z.string(),
  title: z.string().min(1),
  translations: newsTranslationsSchema.optional(),
  deleted: z.boolean().optional(),
});
export type NewsDoc = z.infer<typeof newsDocSchema>;

/** Public-facing news/novedad DTO exposed on the home page highlights section. */
export const publicNewsSchema = z.object({
  id: newsCodeSchema,
  title: z.string().min(1),
  description: z.string(),
  photo: z.string(),
  date: z.number(),
  translations: newsTranslationsSchema.optional(),
});
export type PublicNews = z.infer<typeof publicNewsSchema>;

/** Combined home-page selection of active monthly promotions and latest news items. */
export const homeHighlightsSchema = z.object({
  promotions: z.array(publicPromotionSchema),
  news: z.array(publicNewsSchema),
});
export type HomeHighlights = z.infer<typeof homeHighlightsSchema>;

/** Input parameters for paginated news listing. */
export const newsPageInputSchema = z.object({
  offset: z.number().int().nonnegative().default(0),
  limit: z.number().int().min(1).max(30).default(12),
});
export type NewsPageInput = z.infer<typeof newsPageInputSchema>;

/** Paginated public news response with total count and next offset for infinite scrolling. */
export const newsPageSchema = z.object({
  items: z.array(publicNewsSchema),
  total: z.number().int().nonnegative(),
  nextOffset: z.number().int().nonnegative().nullable(),
});
export type NewsPage = z.infer<typeof newsPageSchema>;

/** Public news detail response including the article, canonical slugs per locale, and related items. */
export const newsDetailSchema = z.object({
  item: publicNewsSchema,
  related: z.array(publicNewsSchema),
  slug: z.string().min(1),
  slugs: z
    .object({
      es: z.string().min(1),
      en: z.string().min(1),
    })
    .optional(),
});
export type NewsDetail = z.infer<typeof newsDetailSchema>;

/** Normalizes arbitrary text into a clean URL-safe ASCII slug. */
export function slugifyCatalogText(value: string): string {
  return trimChar(
    value
      .normalize("NFD")
      .replace(/\p{Diacritic}/gu, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-"),
    "-",
  );
}

/** Returns a deterministic, collision-safe SEO slug for a news article in the given locale. */
export function getNewsItemSlug(
  item: Pick<PublicNews, "id" | "title" | "translations">,
  allNews: readonly Pick<PublicNews, "id" | "title" | "translations">[] = [],
  locale: "es" | "en" = "es",
): string {
  const localizedTitle =
    locale === "en" && item.translations?.en.title ? item.translations.en.title : item.title;
  const baseSlug = slugifyCatalogText(localizedTitle) || slugifyCatalogText(item.id);
  const duplicates = allNews.filter((other) => {
    const otherTitle =
      locale === "en" && other.translations?.en.title ? other.translations.en.title : other.title;
    return (slugifyCatalogText(otherTitle) || slugifyCatalogText(other.id)) === baseSlug;
  });
  if (duplicates.length > 1) {
    return `${baseSlug}-${slugifyCatalogText(item.id)}`;
  }
  return baseSlug;
}

/** Document schema for the `reviews` collection. */
export const reviewDocSchema = z.object({
  _id: mongoIdSchema,
  created: z.number(),
  description: z.string(),
  lang: z.string().min(1),
  name: z.string(),
  rate: z.number(),
  userId: z.string().min(1),
  bookingId: z.string().optional(),
});
export type ReviewDoc = z.infer<typeof reviewDocSchema>;

/** Public-facing customer comment/review DTO (omits internal `userId`). */
export const publicReviewSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  rate: z.number().int().min(0).max(5),
  description: z.string(),
  created: z.number(),
  lang: z.string().min(1),
});
export type PublicReview = z.infer<typeof publicReviewSchema>;

/** Pagination input for public comments/reviews listing. */
export const reviewsPageInputSchema = z.object({
  offset: z.number().int().min(0).default(0),
  limit: z.number().int().min(1).max(50).default(12),
});
export type ReviewsPageInput = z.infer<typeof reviewsPageInputSchema>;

/** Paginated public comments/reviews response with aggregate rating stats. */
export const reviewsPageSchema = z.object({
  items: z.array(publicReviewSchema),
  total: z.number().int().nonnegative(),
  ratedCount: z.number().int().nonnegative(),
  averageRating: z.number(),
  nextOffset: z.number().int().nonnegative().nullable(),
});
export type ReviewsPage = z.infer<typeof reviewsPageSchema>;

/** Completed past appointment awaiting optional customer review feedback. */
export const pendingAppointmentFeedbackSchema = z.object({
  bookingId: z.string().min(1),
  summary: z.string(),
  start: z.number(),
  end: z.number(),
  centerLabel: z.string().nullable(),
  workerName: z.string().nullable(),
});
export type PendingAppointmentFeedback = z.infer<typeof pendingAppointmentFeedbackSchema>;

/** Input payload for submitting a customer review (voluntary or linked to a completed appointment). */
export const submitReviewInputSchema = z.object({
  bookingId: z.string().trim().min(1).optional(),
  rate: z.number().int().min(1).max(5),
  description: z.string().trim().min(3).max(2000),
  lang: z.enum(["es", "en"]).optional(),
});
export type SubmitReviewInput = z.infer<typeof submitReviewInputSchema>;

/** Input payload for dismissing a post-appointment feedback prompt. */
export const dismissFeedbackInputSchema = z.object({
  bookingId: z.string().trim().min(1),
});
export type DismissFeedbackInput = z.infer<typeof dismissFeedbackInputSchema>;
