import { z } from "zod";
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

/** Public-facing treatment DTO exposed to customer applications (omits internal operational fields). */
export const publicTreatmentSchema = z.object({
  id: treatmentCodeSchema,
  type: z.string().min(1),
  title: z.string().min(1),
  price: z.number(),
  promoPrice: z.number().optional(),
  promotionTitle: z.string().optional(),
  position: z.number(),
  photo: z.string(),
  description: z.string(),
  translations: treatmentTranslationsSchema.optional(),
  canBookOnline: z.boolean(),
  averageDuration: z.number(),
});
export type PublicTreatment = z.infer<typeof publicTreatmentSchema>;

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
  deleted: z.boolean().optional(),
});
export type ProductDoc = z.infer<typeof productDocSchema>;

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
  deleted: z.boolean().optional(),
});
export type PromotionDoc = z.infer<typeof promotionDocSchema>;

export const bonusCardTreatmentItemSchema = z.object({
  id: treatmentCodeSchema,
  quantity: z.number(),
});

/** Document schema for the `bonusCards` collection. */
export const bonusCardDocSchema = z.object({
  _id: mongoIdSchema,
  id: bonusCardCodeSchema,
  position: z.number(),
  title: z.string().min(1),
  description: z.string(),
  price: z.number(),
  from: z.number(),
  to: z.number(),
  credit: z.number(),
  treatments: z.array(bonusCardTreatmentItemSchema),
  deleted: z.boolean().optional(),
});
export type BonusCardDoc = z.infer<typeof bonusCardDocSchema>;

/** Document schema for the `beautyParties` collection. */
export const beautyPartyDocSchema = z.object({
  _id: mongoIdSchema,
  id: beautyPartyCodeSchema,
  photo: z.string(),
  price: z.number(),
  title: z.string().min(1),
  description: z.string(),
  deleted: z.boolean().optional(),
  created: z.number(),
});
export type BeautyPartyDoc = z.infer<typeof beautyPartyDocSchema>;

/** Document schema for the `news` collection. */
export const newsDocSchema = z.object({
  _id: mongoIdSchema,
  id: newsCodeSchema,
  description: z.string(),
  date: z.number(),
  photo: z.string(),
  title: z.string().min(1),
  deleted: z.boolean().optional(),
});
export type NewsDoc = z.infer<typeof newsDocSchema>;

/** Document schema for the `reviews` collection. */
export const reviewDocSchema = z.object({
  _id: mongoIdSchema,
  created: z.number(),
  description: z.string(),
  lang: z.string().min(1),
  name: z.string(),
  rate: z.number(),
  userId: z.string().min(1),
});
export type ReviewDoc = z.infer<typeof reviewDocSchema>;
