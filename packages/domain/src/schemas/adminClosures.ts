import { z } from "zod";

const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Formato esperado YYYY-MM-DD");

export const adminClosureTypeSchema = z.enum(["bankHoliday", "closure", "holiday", "exception"]);
export type AdminClosureType = z.infer<typeof adminClosureTypeSchema>;

export const adminClosureStatusSchema = z.enum(["accepted", "pending", "rejected"]);
export type AdminClosureStatus = z.infer<typeof adminClosureStatusSchema>;

export const adminClosureScopeSchema = z.enum(["centers", "workers", "all"]);
export type AdminClosureScope = z.infer<typeof adminClosureScopeSchema>;

export const adminClosureCenterOptionSchema = z.object({
  id: z.string().min(1),
  index: z.number().int(),
  label: z.string().min(1),
  color: z.string(),
  closed: z.boolean(),
  physical: z.boolean(),
});
export type AdminClosureCenterOption = z.infer<typeof adminClosureCenterOptionSchema>;

export const adminClosureItemSchema = z.object({
  id: z.string().min(1),
  type: adminClosureTypeSchema,
  description: z.string(),
  status: adminClosureStatusSchema.nullable(),
  centerIndex: z.number().int().nullable(),
  centerLabel: z.string().nullable(),
  workerIndex: z.number().int().nullable(),
  workerLabel: z.string().nullable(),
  from: z.number().int(),
  to: z.number().int(),
  fromDate: isoDateSchema,
  toDate: isoDateSchema,
  daysCount: z.number().int().nonnegative(),
  created: z.number().int(),
});
export type AdminClosureItem = z.infer<typeof adminClosureItemSchema>;

export const listAdminClosuresInputSchema = z.object({
  year: z.number().int().min(2000).max(2100),
  scope: adminClosureScopeSchema.default("all"),
  type: adminClosureTypeSchema.optional(),
  status: adminClosureStatusSchema.optional(),
  centerIndex: z.number().int().optional(),
  workerIndex: z.number().int().optional(),
  query: z.string().trim().max(120).optional(),
});
export type ListAdminClosuresInput = z.infer<typeof listAdminClosuresInputSchema>;

export const listAdminClosuresOutputSchema = z.object({
  year: z.number().int(),
  availableYears: z.array(z.number().int()),
  centers: z.array(adminClosureCenterOptionSchema),
  items: z.array(adminClosureItemSchema),
});
export type ListAdminClosuresOutput = z.infer<typeof listAdminClosuresOutputSchema>;

export const createCenterClosureInputSchema = z
  .object({
    type: z.enum(["bankHoliday", "closure"]),
    description: z.string().trim().min(1, "La descripción es obligatoria").max(160),
    centerIndexes: z.array(z.number().int()).min(1, "Selecciona al menos un centro"),
    fromDate: isoDateSchema,
    toDate: isoDateSchema,
  })
  .refine((data) => data.toDate >= data.fromDate, {
    message: "La fecha final debe ser igual o posterior a la fecha inicial",
    path: ["toDate"],
  });
export type CreateCenterClosureInput = z.infer<typeof createCenterClosureInputSchema>;

export const createWorkerAbsenceInputSchema = z
  .object({
    type: z.enum(["holiday", "exception"]),
    workerIndex: z.number().int(),
    description: z.string().trim().max(160).optional(),
    fromDate: isoDateSchema,
    toDate: isoDateSchema,
  })
  .refine((data) => data.toDate >= data.fromDate, {
    message: "La fecha final debe ser igual o posterior a la fecha inicial",
    path: ["toDate"],
  });
export type CreateWorkerAbsenceInput = z.infer<typeof createWorkerAbsenceInputSchema>;

export const updateHolidayStatusInputSchema = z.object({
  id: z.string().trim().min(1),
  status: z.enum(["accepted", "rejected"]),
});
export type UpdateHolidayStatusInput = z.infer<typeof updateHolidayStatusInputSchema>;

export const deleteClosureInputSchema = z.object({
  id: z.string().trim().min(1),
});
export type DeleteClosureInput = z.infer<typeof deleteClosureInputSchema>;
