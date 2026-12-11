import { z } from "zod";
import { legacyCenterIdSchema } from "./primitives.js";

const BILL_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/** Stored fiscal billing details for a client invoice (fields may be empty on legacy records). */
export const desktopBillInfoSchema = z.object({
  name: z.string(),
  nif: z.string(),
  address: z.string(),
  city: z.string(),
  cap: z.string(),
});
export type DesktopBillInfo = z.infer<typeof desktopBillInfoSchema>;

/** Validated fiscal billing details required when generating or updating a client invoice. */
export const desktopBillInfoInputSchema = z.object({
  name: z.string().trim().min(1, "Nombre requerido").max(160),
  nif: z.string().trim().min(1, "NIF/CIF requerido").max(40),
  address: z.string().trim().min(1, "Dirección requerida").max(240),
  city: z.string().trim().min(1, "Ciudad requerida").max(120),
  cap: z.string().trim().min(1, "Código postal requerido").max(20),
});
export type DesktopBillInfoInput = z.infer<typeof desktopBillInfoInputSchema>;

/** Aggregated billable calendar day (`Europe/Madrid`) derived from a client's `cash` entries. */
export const desktopClientBillDaySchema = z.object({
  dateStr: z.string().regex(BILL_DATE_REGEX),
  timestampMs: z.number(),
  totalAmountEur: z.number(),
  billNumber: z.string().nullable(),
  billInfo: desktopBillInfoSchema.nullable(),
  entriesCount: z.number().int().positive(),
  centerId: legacyCenterIdSchema,
  previewPath: z.string().nullable(),
});
export type DesktopClientBillDay = z.infer<typeof desktopClientBillDaySchema>;

export const desktopClientBillDaysInputSchema = z.object({
  clientId: z.string().trim().min(1),
});
export type DesktopClientBillDaysInput = z.infer<typeof desktopClientBillDaysInputSchema>;

export const desktopClientBillDaysResponseSchema = z.object({
  clientId: z.string().min(1),
  days: z.array(desktopClientBillDaySchema),
  lastBillInfo: desktopBillInfoSchema.nullable(),
});
export type DesktopClientBillDaysResponse = z.infer<typeof desktopClientBillDaysResponseSchema>;

export const desktopSaveClientBillInputSchema = z.object({
  clientId: z.string().trim().min(1),
  dateStr: z.string().regex(BILL_DATE_REGEX, "Fecha inválida (YYYY-MM-DD)"),
  billInfo: desktopBillInfoInputSchema,
});
export type DesktopSaveClientBillInput = z.infer<typeof desktopSaveClientBillInputSchema>;

export const desktopSaveClientBillResponseSchema = z.object({
  day: desktopClientBillDaySchema,
  previewPath: z.string().min(1),
  downloadPath: z.string().min(1),
});
export type DesktopSaveClientBillResponse = z.infer<typeof desktopSaveClientBillResponseSchema>;

export const desktopSendClientBillEmailInputSchema = z.object({
  clientId: z.string().trim().min(1),
  dateStr: z.string().regex(BILL_DATE_REGEX, "Fecha inválida (YYYY-MM-DD)"),
});
export type DesktopSendClientBillEmailInput = z.infer<typeof desktopSendClientBillEmailInputSchema>;

export const desktopSendClientBillEmailResponseSchema = z.object({
  sent: z.literal(true),
  email: z.string().email(),
  billNumber: z.string().min(1),
  pdfUrl: z.string().url(),
  communicationId: z.string().min(1),
});
export type DesktopSendClientBillEmailResponse = z.infer<
  typeof desktopSendClientBillEmailResponseSchema
>;
