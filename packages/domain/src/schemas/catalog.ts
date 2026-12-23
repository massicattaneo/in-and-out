import { z } from "zod";
import { publicNewsSchema } from "./news.js";
import {
  beautyPartyCodeSchema,
  bonusCardCodeSchema,
  equipmentCodeSchema,
  mongoIdSchema,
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

/** Combined home-page selection of active monthly promotions and latest news items. */
export const homeHighlightsSchema = z.object({
  promotions: z.array(publicPromotionSchema),
  news: z.array(publicNewsSchema),
});
export type HomeHighlights = z.infer<typeof homeHighlightsSchema>;

export * from "./news.js";
export * from "./reviews.js";
