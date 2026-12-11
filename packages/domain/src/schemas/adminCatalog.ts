import { z } from "zod";
import {
  productTranslationsSchema,
  treatmentTranslationsSchema,
} from "./catalog.js";
import {
  equipmentCodeSchema,
  productCodeSchema,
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
