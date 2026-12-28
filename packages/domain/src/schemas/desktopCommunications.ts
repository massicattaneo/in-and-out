import { z } from "zod";
import { legacyCenterIdSchema } from "./primitives.js";

export const desktopCommunicationActionSchema = z.enum([
  "googleReview",
  "privacyEmail",
  "atRiskEmail",
  "customEmail",
  "dayBill",
]);
export type DesktopCommunicationAction = z.infer<typeof desktopCommunicationActionSchema>;

export const desktopCommunicationDraftSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("googleReview"),
    centerId: legacyCenterIdSchema,
  }),
  z.object({
    action: z.literal("privacyEmail"),
  }),
  z.object({
    action: z.literal("atRiskEmail"),
  }),
  z.object({
    action: z.literal("customEmail"),
    subject: z.string().trim().min(1, "Asunto requerido").max(200),
    html: z.string().trim().min(1, "Mensaje requerido").max(20_000),
  }),
]);
export type DesktopCommunicationDraft = z.infer<typeof desktopCommunicationDraftSchema>;

export const desktopCommunicationCenterOptionSchema = z.object({
  id: legacyCenterIdSchema,
  index: z.number(),
  label: z.string().min(1),
  placeId: z.string(),
});
export type DesktopCommunicationCenterOption = z.infer<
  typeof desktopCommunicationCenterOptionSchema
>;

export const desktopClientCommunicationItemSchema = z.object({
  id: z.string().min(1),
  type: z.literal("email"),
  action: desktopCommunicationActionSchema,
  date: z.number(),
  sent: z.boolean(),
  email: z.string(),
  subject: z.string(),
  centerLabel: z.string().nullable(),
  billNumber: z.string().nullable(),
  url: z.string().nullable(),
});
export type DesktopClientCommunicationItem = z.infer<typeof desktopClientCommunicationItemSchema>;

export const desktopClientCommunicationsInputSchema = z.object({
  clientId: z.string().trim().min(1),
});
export type DesktopClientCommunicationsInput = z.infer<
  typeof desktopClientCommunicationsInputSchema
>;

export const desktopClientCommunicationsResponseSchema = z.object({
  clientId: z.string().min(1),
  items: z.array(desktopClientCommunicationItemSchema),
  centers: z.array(desktopCommunicationCenterOptionSchema),
});
export type DesktopClientCommunicationsResponse = z.infer<
  typeof desktopClientCommunicationsResponseSchema
>;

export const desktopPreviewCommunicationInputSchema = z.discriminatedUnion("mode", [
  z.object({
    clientId: z.string().trim().min(1),
    mode: z.literal("draft"),
    draft: desktopCommunicationDraftSchema,
  }),
  z.object({
    clientId: z.string().trim().min(1),
    mode: z.literal("history"),
    communicationId: z.string().trim().min(1),
  }),
]);
export type DesktopPreviewCommunicationInput = z.infer<
  typeof desktopPreviewCommunicationInputSchema
>;

export const desktopPreviewCommunicationResponseSchema = z.object({
  subject: z.string(),
  html: z.string(),
});
export type DesktopPreviewCommunicationResponse = z.infer<
  typeof desktopPreviewCommunicationResponseSchema
>;

export const desktopSendCommunicationInputSchema = z.object({
  clientId: z.string().trim().min(1),
  draft: desktopCommunicationDraftSchema,
});
export type DesktopSendCommunicationInput = z.infer<typeof desktopSendCommunicationInputSchema>;

export const desktopSendCommunicationResponseSchema = z.object({
  sent: z.literal(true),
  item: desktopClientCommunicationItemSchema,
});
export type DesktopSendCommunicationResponse = z.infer<
  typeof desktopSendCommunicationResponseSchema
>;
