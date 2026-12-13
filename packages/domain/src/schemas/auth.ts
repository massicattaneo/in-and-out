import { z } from "zod";
import { legacyUserNotificationsSchema } from "./commerce.js";
import { desktopBillInfoSchema } from "./desktopBills.js";

export const authProvidersSchema = z.object({
  google: z.boolean(),
  apple: z.boolean(),
  facebook: z.boolean(),
});
export type AuthProviders = z.infer<typeof authProvidersSchema>;

export const authSessionUserSchema = z.object({
  id: z.string().min(1),
  email: z.string().email(),
  name: z.string(),
  surname: z.string().nullable(),
  phone: z.string().nullable(),
  emailVerified: z.boolean(),
  image: z.string().nullable().optional(),
  role: z.enum(["customer", "worker", "admin"]),
  legacyUserId: z.string().nullable(),
  preferredLocale: z.enum(["es", "en"]).nullable(),
  notifications: legacyUserNotificationsSchema.nullable(),
});
export type AuthSessionUser = z.infer<typeof authSessionUserSchema>;

export const authMeResponseSchema = z.object({
  authenticated: z.boolean(),
  user: authSessionUserSchema.nullable(),
  providers: authProvidersSchema,
});
export type AuthMeResponse = z.infer<typeof authMeResponseSchema>;

export const customerBookingSummarySchema = z.object({
  id: z.string().min(1),
  summary: z.string(),
  start: z.number(),
  end: z.number(),
  duration: z.number(),
  treatments: z.array(z.string()),
  workerName: z.string().nullable(),
  centerLabel: z.string().nullable(),
  source: z.enum(["client", "admin"]).nullable(),
});
export type CustomerBookingSummary = z.infer<typeof customerBookingSummarySchema>;

export const customerBonusSummarySchema = z.object({
  id: z.string().min(1),
  title: z.string(),
  created: z.number(),
  credit: z.number(),
  finished: z.boolean(),
  totalTreatments: z.number(),
  usedTreatments: z.number(),
  remainingTreatments: z.number(),
  treatments: z.array(z.string()),
});
export type CustomerBonusSummary = z.infer<typeof customerBonusSummarySchema>;

export const customerOrderGiftSummarySchema = z.object({
  id: z.string().min(1),
  index: z.number().int().nonnegative(),
  name: z.string(),
  amount: z.number(),
});
export type CustomerOrderGiftSummary = z.infer<typeof customerOrderGiftSummarySchema>;

export const customerOrderSummarySchema = z.object({
  id: z.string().min(1),
  amount: z.number(),
  created: z.string(),
  timestamp: z.number(),
  payed: z.boolean(),
  itemsCount: z.number(),
  gifts: z.array(customerOrderGiftSummarySchema),
  receiptToken: z.string().optional(),
  canRequestInvoice: z.boolean().optional(),
  invoiceDateStr: z.string().optional(),
  invoiceNumber: z.string().nullable().optional(),
  invoiceDownloadPath: z.string().nullable().optional(),
});
export type CustomerOrderSummary = z.infer<typeof customerOrderSummarySchema>;

export const customerAccountOverviewSchema = z.object({
  bookings: z.array(customerBookingSummarySchema),
  bonuses: z.array(customerBonusSummarySchema),
  orders: z.array(customerOrderSummarySchema),
  qrToken: z.string().optional(),
  lastBillInfo: desktopBillInfoSchema.nullable().optional(),
});
export type CustomerAccountOverview = z.infer<typeof customerAccountOverviewSchema>;

export const requestCustomerOrderInvoiceInputSchema = z.object({
  orderId: z.string().trim().min(1),
  billInfo: desktopBillInfoSchema,
});
export type RequestCustomerOrderInvoiceInput = z.infer<
  typeof requestCustomerOrderInvoiceInputSchema
>;

export const requestCustomerOrderInvoiceResponseSchema = z.object({
  billNumber: z.string().min(1),
  dateStr: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  email: z.string().email(),
  pdfUrl: z.string().min(1),
  downloadPath: z.string().min(1),
  sent: z.literal(true),
});
export type RequestCustomerOrderInvoiceResponse = z.infer<
  typeof requestCustomerOrderInvoiceResponseSchema
>;

export const updateCustomerProfileInputSchema = z.object({
  name: z.string().trim().min(1).max(120),
  surname: z.string().trim().max(120).optional(),
  phone: z.string().trim().max(40).optional(),
  preferredLocale: z.enum(["es", "en"]).optional(),
  notifications: legacyUserNotificationsSchema.optional(),
});
export type UpdateCustomerProfileInput = z.infer<typeof updateCustomerProfileInputSchema>;

export const deleteCustomerAccountInputSchema = z.object({
  confirm: z.literal(true),
});
export type DeleteCustomerAccountInput = z.infer<typeof deleteCustomerAccountInputSchema>;

export const deleteCustomerAccountResponseSchema = z.object({
  deleted: z.literal(true),
});
export type DeleteCustomerAccountResponse = z.infer<typeof deleteCustomerAccountResponseSchema>;
