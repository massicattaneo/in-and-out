import { z } from "zod";
import { legacyCenterIdSchema } from "./primitives.js";

export const desktopCatalogFinderItemTypeSchema = z.enum([
  "promotions",
  "bonusCards",
  "treatments",
  "products",
]);
export type DesktopCatalogFinderItemType = z.infer<typeof desktopCatalogFinderItemTypeSchema>;

export const desktopCatalogFinderItemSchema = z.object({
  key: z.string().min(1),
  id: z.string().min(1),
  type: desktopCatalogFinderItemTypeSchema,
  label: z.string(),
  price: z.number(),
  cart: z.array(z.string()),
  active: z.boolean(),
  canBookOnline: z.boolean(),
  available: z.boolean(),
  quantity: z.string(),
  credit: z.number(),
  treatments: z.array(
    z.object({
      id: z.string().min(1),
      quantity: z.number().int().positive(),
    }),
  ),
  promoFrom: z.number().nullable(),
  promoTo: z.number().nullable(),
  disabled: z.boolean(),
});
export type DesktopCatalogFinderItem = z.infer<typeof desktopCatalogFinderItemSchema>;

export const desktopCatalogFinderResponseSchema = z.object({
  items: z.array(desktopCatalogFinderItemSchema),
});
export type DesktopCatalogFinderResponse = z.infer<typeof desktopCatalogFinderResponseSchema>;

export const desktopClientPurchaseCartInputSchema = z.object({
  clientId: z.string().trim().min(1),
  cart: z.array(z.string().min(1)).min(1),
  description: z.string().trim().min(1).max(500),
  amount: z.number().finite().nonnegative(),
  type: z.enum(["tarjeta", "efectivo"]),
  centerId: legacyCenterIdSchema.optional(),
});
export type DesktopClientPurchaseCartInput = z.infer<typeof desktopClientPurchaseCartInputSchema>;

export const desktopClientSellBonusInputSchema = z.object({
  clientId: z.string().trim().min(1),
  title: z.string().trim().min(1).max(300),
  cashDescription: z.string().trim().min(1).max(500),
  amount: z.number().finite().nonnegative(),
  price: z.number().finite().nonnegative(),
  credit: z.number().finite().nonnegative().default(0),
  type: z.enum(["tarjeta", "efectivo"]),
  cart: z.array(z.string().min(1)),
  treatments: z.array(z.string().min(1)),
  centerId: legacyCenterIdSchema.optional(),
});
export type DesktopClientSellBonusInput = z.infer<typeof desktopClientSellBonusInputSchema>;
