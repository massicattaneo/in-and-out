import { z } from "zod";
import {
  beautyPartyTranslationsSchema,
  bonusCardTreatmentItemSchema,
  bonusTranslationsSchema,
  newsTranslationsSchema,
  productTranslationsSchema,
  promotionDiscountRuleSchema,
  promotionTranslationsSchema,
  treatmentTranslationsSchema,
} from "./catalog.js";
import {
  beautyPartyCodeSchema,
  bonusCardCodeSchema,
  equipmentCodeSchema,
  newsCodeSchema,
  productCodeSchema,
  promotionCodeSchema,
  treatmentCodeSchema,
} from "./primitives.js";

/** Equipment option exposed to the Treatments editor (`treatments.list`). */
export const adminTreatmentEquipmentOptionSchema = z.object({
  id: equipmentCodeSchema,
  label: z.string().min(1),
});
export type AdminTreatmentEquipmentOption = z.infer<typeof adminTreatmentEquipmentOptionSchema>;

/** Admin-facing treatment record (`treatments` collection). */
export const adminTreatmentDetailSchema = z.object({
  id: treatmentCodeSchema,
  type: z.string().min(1),
  title: z.string().min(1),
  price: z.number(),
  position: z.number().int().min(1).max(5),
  photo: z.string(),
  description: z.string(),
  translations: treatmentTranslationsSchema.optional(),
  canBookOnline: z.boolean(),
  active: z.boolean(),
  averageDuration: z.number(),
  equipments: z.array(equipmentCodeSchema),
  needRoom: z.boolean(),
  creation: z.number(),
});
export type AdminTreatmentDetail = z.infer<typeof adminTreatmentDetailSchema>;

export const listAdminTreatmentsOutputSchema = z.object({
  treatments: z.array(adminTreatmentDetailSchema),
  equipments: z.array(adminTreatmentEquipmentOptionSchema),
  types: z.array(z.string()),
});
export type ListAdminTreatmentsOutput = z.infer<typeof listAdminTreatmentsOutputSchema>;

export const createAdminTreatmentInputSchema = z.object({
  type: z.string().trim().min(1, "El tipo es obligatorio"),
  title: z.string().trim().min(1, "El título es obligatorio"),
  price: z.number().finite().min(0).max(100000),
  position: z.number().int().min(1).max(5),
  photo: z.string().trim(),
  description: z.string(),
  translations: treatmentTranslationsSchema.optional(),
  canBookOnline: z.boolean(),
  active: z.boolean(),
  averageDuration: z.number().int().min(0).max(480),
  equipments: z.array(equipmentCodeSchema),
  needRoom: z.boolean(),
});
export type CreateAdminTreatmentInput = z.infer<typeof createAdminTreatmentInputSchema>;

export const updateAdminTreatmentInputSchema = createAdminTreatmentInputSchema.extend({
  id: treatmentCodeSchema,
});
export type UpdateAdminTreatmentInput = z.infer<typeof updateAdminTreatmentInputSchema>;

export const deleteAdminTreatmentInputSchema = z.object({
  id: treatmentCodeSchema,
});
export type DeleteAdminTreatmentInput = z.infer<typeof deleteAdminTreatmentInputSchema>;

/** Admin-facing product record (`products` collection). */
export const adminProductDetailSchema = z.object({
  id: productCodeSchema,
  brand: z.string(),
  category: z.string(),
  title: z.string().min(1),
  quantity: z.string(),
  price: z.number(),
  position: z.number().int().min(1).max(5),
  photo: z.string(),
  description: z.string(),
  online: z.boolean(),
  available: z.boolean(),
  translations: productTranslationsSchema.optional(),
  created: z.number(),
});
export type AdminProductDetail = z.infer<typeof adminProductDetailSchema>;

export const listAdminProductsOutputSchema = z.object({
  products: z.array(adminProductDetailSchema),
  brands: z.array(z.string()),
  categories: z.array(z.string()),
});
export type ListAdminProductsOutput = z.infer<typeof listAdminProductsOutputSchema>;

export const createAdminProductInputSchema = z.object({
  brand: z.string().trim().min(1, "La marca es obligatoria"),
  category: z.string().trim().min(1, "La categoría es obligatoria"),
  title: z.string().trim().min(1, "El título es obligatorio"),
  quantity: z.string().trim(),
  price: z.number().finite().min(0).max(100000),
  position: z.number().int().min(1).max(5),
  photo: z.string().trim(),
  description: z.string(),
  online: z.boolean(),
  available: z.boolean(),
  translations: productTranslationsSchema.optional(),
});
export type CreateAdminProductInput = z.infer<typeof createAdminProductInputSchema>;

export const updateAdminProductInputSchema = createAdminProductInputSchema.extend({
  id: productCodeSchema,
});
export type UpdateAdminProductInput = z.infer<typeof updateAdminProductInputSchema>;

export const deleteAdminProductInputSchema = z.object({
  id: productCodeSchema,
});
export type DeleteAdminProductInput = z.infer<typeof deleteAdminProductInputSchema>;

const isoDateStringSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Formato de fecha inválido (YYYY-MM-DD)");

/** Treatment option exposed to Bonos (`bonuses.list`). */
export const adminBonusTreatmentOptionSchema = z.object({
  id: treatmentCodeSchema,
  type: z.string(),
  title: z.string().min(1),
  price: z.number(),
});
export type AdminBonusTreatmentOption = z.infer<typeof adminBonusTreatmentOptionSchema>;

/** Admin-facing bonus pack record (`bonusCards` collection). */
export const adminBonusDetailSchema = z.object({
  id: bonusCardCodeSchema,
  position: z.number().int().min(1).max(5),
  title: z.string().min(1),
  description: z.string(),
  translations: bonusTranslationsSchema.optional(),
  price: z.number(),
  credit: z.number(),
  from: z.number(),
  to: z.number(),
  fromDate: isoDateStringSchema,
  toDate: isoDateStringSchema,
  treatments: z.array(bonusCardTreatmentItemSchema),
});
export type AdminBonusDetail = z.infer<typeof adminBonusDetailSchema>;

export const listAdminBonusesOutputSchema = z.object({
  bonuses: z.array(adminBonusDetailSchema),
  treatments: z.array(adminBonusTreatmentOptionSchema),
});
export type ListAdminBonusesOutput = z.infer<typeof listAdminBonusesOutputSchema>;

export const createAdminBonusInputSchema = z.object({
  title: z.string().trim().min(1, "El título es obligatorio"),
  description: z.string(),
  translations: bonusTranslationsSchema.optional(),
  price: z.number().finite().min(0).max(100000),
  credit: z.number().finite().min(0).max(100000),
  position: z.number().int().min(1).max(5),
  fromDate: isoDateStringSchema,
  toDate: isoDateStringSchema,
  treatments: z.array(
    z.object({
      id: treatmentCodeSchema,
      quantity: z.number().int().min(1).max(100),
    }),
  ),
});
export type CreateAdminBonusInput = z.infer<typeof createAdminBonusInputSchema>;

export const updateAdminBonusInputSchema = createAdminBonusInputSchema.extend({
  id: bonusCardCodeSchema,
});
export type UpdateAdminBonusInput = z.infer<typeof updateAdminBonusInputSchema>;

export const deleteAdminBonusInputSchema = z.object({
  id: bonusCardCodeSchema,
});
export type DeleteAdminBonusInput = z.infer<typeof deleteAdminBonusInputSchema>;

/** Admin-facing beauty party record (`beautyParties` collection). */
export const adminBeautyPartyDetailSchema = z.object({
  id: beautyPartyCodeSchema,
  title: z.string().min(1),
  price: z.number(),
  photo: z.string(),
  description: z.string(),
  translations: beautyPartyTranslationsSchema.optional(),
  created: z.number(),
});
export type AdminBeautyPartyDetail = z.infer<typeof adminBeautyPartyDetailSchema>;

export const listAdminBeautyPartiesOutputSchema = z.object({
  beautyParties: z.array(adminBeautyPartyDetailSchema),
});
export type ListAdminBeautyPartiesOutput = z.infer<typeof listAdminBeautyPartiesOutputSchema>;

export const createAdminBeautyPartyInputSchema = z.object({
  title: z.string().trim().min(1, "El título es obligatorio"),
  price: z.number().finite().min(0).max(100000),
  photo: z.string().trim(),
  description: z.string(),
  translations: beautyPartyTranslationsSchema.optional(),
});
export type CreateAdminBeautyPartyInput = z.infer<typeof createAdminBeautyPartyInputSchema>;

export const updateAdminBeautyPartyInputSchema = createAdminBeautyPartyInputSchema.extend({
  id: beautyPartyCodeSchema,
});
export type UpdateAdminBeautyPartyInput = z.infer<typeof updateAdminBeautyPartyInputSchema>;

export const deleteAdminBeautyPartyInputSchema = z.object({
  id: beautyPartyCodeSchema,
});
export type DeleteAdminBeautyPartyInput = z.infer<typeof deleteAdminBeautyPartyInputSchema>;

/** Target catalog item option exposed to Promociones (`promotions.list`). */
export const adminPromotionTargetOptionSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(["treatment", "product", "bonus"]),
  groupLabel: z.string(),
  label: z.string().min(1),
  price: z.number(),
});
export type AdminPromotionTargetOption = z.infer<typeof adminPromotionTargetOptionSchema>;

/** Admin-facing promotion record (`promotions` collection). */
export const adminPromotionDetailSchema = z.object({
  id: promotionCodeSchema,
  title: z.string().min(1),
  description: z.string(),
  translations: promotionTranslationsSchema.optional(),
  photo: z.string(),
  from: z.number(),
  to: z.number(),
  fromDate: isoDateStringSchema,
  toDate: isoDateStringSchema,
  discounts: z.array(promotionDiscountRuleSchema),
  created: z.number(),
});
export type AdminPromotionDetail = z.infer<typeof adminPromotionDetailSchema>;

export const listAdminPromotionsOutputSchema = z.object({
  promotions: z.array(adminPromotionDetailSchema),
  targets: z.array(adminPromotionTargetOptionSchema),
});
export type ListAdminPromotionsOutput = z.infer<typeof listAdminPromotionsOutputSchema>;

export const createAdminPromotionInputSchema = z.object({
  title: z.string().trim().min(1, "El título es obligatorio"),
  description: z.string(),
  translations: promotionTranslationsSchema.optional(),
  photo: z.string().trim(),
  fromDate: isoDateStringSchema,
  toDate: isoDateStringSchema,
  discounts: z.array(
    z.object({
      id: z.string().trim().min(1),
      quantity: z.number().int().min(1).max(100),
      multiplier: z.number().finite().min(0).max(10),
      operator: z.enum(["and", "or"]),
    }),
  ),
});
export type CreateAdminPromotionInput = z.infer<typeof createAdminPromotionInputSchema>;

export const updateAdminPromotionInputSchema = createAdminPromotionInputSchema.extend({
  id: promotionCodeSchema,
});
export type UpdateAdminPromotionInput = z.infer<typeof updateAdminPromotionInputSchema>;

export const deleteAdminPromotionInputSchema = z.object({
  id: promotionCodeSchema,
});
export type DeleteAdminPromotionInput = z.infer<typeof deleteAdminPromotionInputSchema>;

/** Admin-facing news record (`news` collection). */
export const adminNewsDetailSchema = z.object({
  id: newsCodeSchema,
  title: z.string().min(1),
  description: z.string(),
  translations: newsTranslationsSchema.optional(),
  photo: z.string(),
  date: z.number(),
  dateStr: isoDateStringSchema,
});
export type AdminNewsDetail = z.infer<typeof adminNewsDetailSchema>;

export const listAdminNewsOutputSchema = z.object({
  news: z.array(adminNewsDetailSchema),
});
export type ListAdminNewsOutput = z.infer<typeof listAdminNewsOutputSchema>;

export const createAdminNewsInputSchema = z.object({
  title: z.string().trim().min(1, "El título es obligatorio"),
  description: z.string(),
  translations: newsTranslationsSchema.optional(),
  photo: z.string().trim(),
  dateStr: isoDateStringSchema.optional(),
});
export type CreateAdminNewsInput = z.infer<typeof createAdminNewsInputSchema>;

export const updateAdminNewsInputSchema = createAdminNewsInputSchema.extend({
  id: newsCodeSchema,
});
export type UpdateAdminNewsInput = z.infer<typeof updateAdminNewsInputSchema>;

export const deleteAdminNewsInputSchema = z.object({
  id: newsCodeSchema,
});
export type DeleteAdminNewsInput = z.infer<typeof deleteAdminNewsInputSchema>;
