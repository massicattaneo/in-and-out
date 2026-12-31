import { z } from "zod";
import { workerTreatmentCapabilitySchema } from "./studio.js";

export const adminWorkerDetailSchema = z.object({
  id: z.string().min(1),
  index: z.number().int(),
  label: z.string().min(1),
  fullName: z.string(),
  email: z.string(),
  photo: z.string(),
  breakTimeDuration: z.number().min(0).max(4),
  autoAcceptHours: z.boolean(),
  accessBlocked: z.boolean(),
  isWaitingList: z.boolean(),
  deleted: z.boolean(),
  hasCalendarShifts: z.boolean().optional(),
  treatments: z.array(workerTreatmentCapabilitySchema),
});
export type AdminWorkerDetail = z.infer<typeof adminWorkerDetailSchema>;

export const adminWorkerTreatmentOptionSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  averageDuration: z.number().nonnegative(),
  active: z.boolean(),
});
export type AdminWorkerTreatmentOption = z.infer<typeof adminWorkerTreatmentOptionSchema>;

export const listAdminWorkersInputSchema = z
  .object({
    includeDeleted: z.boolean().optional(),
  })
  .optional();
export type ListAdminWorkersInput = z.infer<typeof listAdminWorkersInputSchema>;

export const listAdminWorkersOutputSchema = z.object({
  workers: z.array(adminWorkerDetailSchema),
  treatments: z.array(adminWorkerTreatmentOptionSchema),
});
export type ListAdminWorkersOutput = z.infer<typeof listAdminWorkersOutputSchema>;

export const createAdminWorkerInputSchema = z.object({
  fullName: z.string().trim().min(1, "El nombre completo es obligatorio").max(120),
  label: z.string().trim().min(1, "El nombre de calendario es obligatorio").max(60),
  email: z
    .string()
    .trim()
    .email("Correo electrónico no válido")
    .or(z.literal(""))
    .optional()
    .default(""),
  photo: z.string().trim().max(500).optional().default(""),
  breakTimeDuration: z.number().min(0).max(4).default(0.5),
  autoAcceptHours: z.boolean().default(false),
  accessBlocked: z.boolean().default(false),
  isWaitingList: z.boolean().default(false),
  treatments: z.array(workerTreatmentCapabilitySchema).default([]),
});
export type CreateAdminWorkerInput = z.infer<typeof createAdminWorkerInputSchema>;

export const updateAdminWorkerInputSchema = createAdminWorkerInputSchema.extend({
  id: z.string().trim().min(1),
});
export type UpdateAdminWorkerInput = z.infer<typeof updateAdminWorkerInputSchema>;

export const deleteAdminWorkerInputSchema = z.object({
  id: z.string().trim().min(1),
});
export type DeleteAdminWorkerInput = z.infer<typeof deleteAdminWorkerInputSchema>;
