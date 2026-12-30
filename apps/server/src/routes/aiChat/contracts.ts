import type {
  AppLocale,
  BookingAvailabilityResponse,
  PublicBeautyParty,
  PublicBonus,
  PublicCenter,
  PublicProduct,
  PublicPromotion,
  PublicTreatment,
} from "@in-and-out/domain";
import type { Db } from "mongodb";
import { z } from "zod";
import type { AuthInstance } from "../../auth/auth.js";
import type { AiChatEnvConfig } from "../../config/env.js";

export interface AiChatCard {
  id: string;
  kind: "treatment" | "product" | "bonus" | "center" | "beautyParty";
  title: string;
  subtitle: string;
  price?: number;
  originalPrice?: number;
  priceRequiresAuth?: boolean;
  durationMinutes?: number;
  canBookOnline?: boolean;
  photo?: string;
  href: string;
  bookingHref?: string;
  phone?: string;
  address?: string;
  canAddToCart?: boolean;
  cartItem?: {
    id: string;
    kind: "product" | "bonus";
    title: { es: string; en: string };
    subtitle: { es: string; en: string };
    price: number;
    photo: string;
  };
}

export interface AiBookingProposalSlot {
  start: number;
  end: number;
  timeLabel: string;
  endTimeLabel: string;
}

export interface AiBookingProposalCenter {
  centerId: string;
  centerLabel: string;
  centerAddress: string;
  closed: boolean;
  slots: AiBookingProposalSlot[];
}

export interface AiBookingProposal {
  date: string;
  bookingOnlineEnabled: boolean;
  totalDurationMinutes: number;
  totalPrice: number;
  treatments: Array<{
    id: string;
    title: string;
    price: number;
    durationMinutes: number;
  }>;
  preferredCenterId?: string;
  timePreference?: "morning" | "afternoon" | "evening" | "any";
  centers: AiBookingProposalCenter[];
}

export interface AiGiftProposalTreatment {
  id: string;
  title: string;
  subtitle: string;
  price: number;
  durationMinutes: number;
}

export interface AiGiftProposal {
  treatments: AiGiftProposalTreatment[];
  credit: number;
  recipientName: string;
  message: string;
  totalPrice: number;
}

export interface AiChatResponsePayload {
  reply: string;
  cards: AiChatCard[];
  suggestedPrompts: string[];
  showBookingCta: boolean;
  showAccountCta?: boolean;
  bookingProposal?: AiBookingProposal;
  giftProposal?: AiGiftProposal;
}

export type AiChatAvailabilityLoader = (
  dateStr: string,
  treatmentIds: readonly string[],
) => Promise<BookingAvailabilityResponse>;

export interface AiChatLogger {
  error: (obj: unknown, msg?: string) => void;
}

export interface RegisterAiChatRouteOptions {
  db?: Db;
  auth?: AuthInstance;
  aiChat?: AiChatEnvConfig;
  logger?: AiChatLogger;
  fetchImpl?: typeof fetch;
  fetchAvailabilityImpl?: AiChatAvailabilityLoader;
  rateLimitMaxRequests?: number;
  rateLimitWindowMs?: number;
  now?: () => number;
}

export interface AiChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface CatalogSnapshot {
  expiresAt: number;
  centers: PublicCenter[];
  treatments: PublicTreatment[];
  productsPublic: PublicProduct[];
  productsAuthenticated: PublicProduct[];
  bonuses: PublicBonus[];
  beautyParties: PublicBeautyParty[];
  promotions: PublicPromotion[];
}

export const META_DELIMITER = "<<<META>>>";
export const CATALOG_CACHE_TTL_MS = 5 * 60 * 1000;

const chatMessageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().trim().min(1).max(1000),
});

export const chatRequestSchema = z.object({
  locale: z.enum(["es", "en"]).default("es"),
  currentPath: z.string().trim().max(300).optional(),
  messages: z.array(chatMessageSchema).min(1).max(16),
  stream: z.boolean().optional(),
});

const optionalStringArray = z
  .array(z.string())
  .nullish()
  .transform((arr) => (arr ?? []).map((s) => s.trim()).filter(Boolean));

export const bookingLookupSchema = z.object({
  treatmentIds: optionalStringArray,
  date: z.string().trim().nullish(),
  centerId: z.string().trim().nullish(),
  timePreference: z.enum(["morning", "afternoon", "evening", "any"]).nullish(),
});

export const giftProposalInputSchema = z.object({
  treatmentIds: optionalStringArray,
  credit: z.number().finite().min(0).max(2000).nullish(),
  recipientName: z.string().trim().max(80).nullish(),
  message: z.string().trim().max(240).nullish(),
});

export const llmMetaOnlySchema = z.object({
  recommendedIds: z
    .object({
      treatments: optionalStringArray,
      products: optionalStringArray,
      bonuses: optionalStringArray,
      centers: optionalStringArray,
      beautyParties: optionalStringArray,
    })
    .nullish(),
  bookingLookup: bookingLookupSchema.nullish(),
  giftProposal: giftProposalInputSchema.nullish(),
  suggestedPrompts: optionalStringArray,
  showBookingCta: z.boolean().nullish(),
  showAccountCta: z.boolean().nullish(),
});

export const llmOutputSchema = llmMetaOnlySchema.extend({
  reply: z.string().trim().min(1),
});

export type LlmMetaOutput = z.infer<typeof llmMetaOnlySchema>;
export type LlmStructuredOutput = z.infer<typeof llmOutputSchema>;

export function pickLocalized(
  esValue: string,
  enValue: string | undefined,
  locale: AppLocale,
): string {
  return locale === "en" && enValue ? enValue : esValue;
}

export function truncateText(text: string, maxLen: number): string {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (normalized.length <= maxLen) return normalized;
  return `${normalized.slice(0, maxLen - 1).trimEnd()}…`;
}

export function getMadridTodayCalendar(nowMs = Date.now()): { dateStr: string; label: string } {
  const date = new Date(nowMs);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Madrid",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const year = parts.find((p) => p.type === "year")?.value ?? "2026";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  const weekday = new Intl.DateTimeFormat("en-US", {
    timeZone: "Europe/Madrid",
    weekday: "long",
  }).format(date);
  const dateStr = `${year}-${month}-${day}`;
  return { dateStr, label: `${weekday}, ${dateStr}` };
}

export function getUnavailableMessage(locale: AppLocale): string {
  return locale === "en"
    ? "The AI assistant is temporarily unavailable. Please try again in a moment."
    : "El asistente IA no está disponible en este momento. Inténtalo de nuevo en unos segundos.";
}

export function getQuotaExceededMessage(locale: AppLocale): string {
  return locale === "en"
    ? "AI Mode has temporarily reached its usage limit and will be back automatically once the quota resets."
    : "AI Mode ha alcanzado temporalmente su límite de uso y volverá a estar disponible automáticamente cuando se restablezca.";
}

export function getAiDisabledMessage(locale: AppLocale): string {
  return locale === "en"
    ? "AI Mode is currently disabled."
    : "AI Mode está desactivado en este momento.";
}
