import { z } from "zod";
import { workerHolidayCategorySchema } from "./scheduling.js";

const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Formato esperado YYYY-MM-DD");

export const adminWorkerHolidayItemSchema = z.object({
  id: z.string().min(1),
  workerIndex: z.number().int(),
  year: z.number().int(),
  days: z.number(),
  category: workerHolidayCategorySchema,
  description: z.string(),
  expiresAt: isoDateSchema.nullable(),
  created: z.number().int(),
  updatedAt: z.number().int().nullable(),
  createdBy: z.string().nullable(),
});
export type AdminWorkerHolidayItem = z.infer<typeof adminWorkerHolidayItemSchema>;

export const listWorkerHolidaysInputSchema = z.object({
  year: z.number().int().min(2000).max(2100),
  workerIndex: z.number().int().optional(),
});
export type ListWorkerHolidaysInput = z.infer<typeof listWorkerHolidaysInputSchema>;

export const createWorkerHolidayInputSchema = z.object({
  workerIndexes: z.array(z.number().int()).min(1, "Selecciona al menos un empleado"),
  year: z.number().int().min(2000).max(2100),
  days: z
    .number()
    .refine((value) => Number.isFinite(value) && value !== 0 && Math.abs(value) <= 365, {
      message: "Introduce un número de días distinto de 0",
    }),
  category: workerHolidayCategorySchema,
  description: z.string().trim().min(1, "La descripción es obligatoria").max(200),
  expiresAt: isoDateSchema.nullable().optional(),
});
export type CreateWorkerHolidayInput = z.infer<typeof createWorkerHolidayInputSchema>;

export const updateWorkerHolidayInputSchema = z.object({
  id: z.string().trim().min(1),
  days: z
    .number()
    .refine((value) => Number.isFinite(value) && value !== 0 && Math.abs(value) <= 365, {
      message: "Introduce un número de días distinto de 0",
    }),
  category: workerHolidayCategorySchema,
  description: z.string().trim().min(1, "La descripción es obligatoria").max(200),
  expiresAt: isoDateSchema.nullable().optional(),
});
export type UpdateWorkerHolidayInput = z.infer<typeof updateWorkerHolidayInputSchema>;

export const deleteWorkerHolidayInputSchema = z.object({
  id: z.string().trim().min(1),
});
export type DeleteWorkerHolidayInput = z.infer<typeof deleteWorkerHolidayInputSchema>;

export const importLegacyWorkerHolidaysInputSchema = z.object({
  year: z.number().int().min(2000).max(2100),
});
export type ImportLegacyWorkerHolidaysInput = z.infer<typeof importLegacyWorkerHolidaysInputSchema>;

export const initializeYearHolidaysInputSchema = z.object({
  fromYear: z.number().int().min(2000).max(2100),
  toYear: z.number().int().min(2000).max(2100),
  includeCarryover: z.boolean().default(false),
  carryoverExpiresAt: isoDateSchema.nullable().optional(),
});
export type InitializeYearHolidaysInput = z.infer<typeof initializeYearHolidaysInputSchema>;
