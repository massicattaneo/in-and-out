import {
  getCatalogBeautyPartyHref,
  getCatalogBonusHref,
  getCatalogProductHref,
  getCatalogTreatmentHref,
  stripTrailingSlashes,
  type AppLocale,
  type BookingAvailabilityResponse,
  type PublicBeautyParty,
  type PublicBonus,
  type PublicCenter,
  type PublicProduct,
  type PublicPromotion,
  type PublicTreatment,
} from "@in-and-out/domain";
import type { Hono } from "hono";
import type { Db } from "mongodb";
import { z } from "zod";
import type { AuthInstance } from "../auth/auth.js";
import type { AiChatEnvConfig } from "../config/env.js";
import { listPublicBeautyParties } from "../repositories/beautyParties.js";
import { listPublicBonuses } from "../repositories/bonuses.js";
import { fetchBookingAvailability } from "../repositories/booking.js";
import { listPublicCenters } from "../repositories/centers.js";
import { listHomeHighlights } from "../repositories/highlights.js";
import { listPublicProducts } from "../repositories/products.js";
import { listPublicTreatments } from "../repositories/treatments.js";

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

export interface RegisterAiChatRouteOptions {
  db?: Db;
  auth?: AuthInstance;
  aiChat?: AiChatEnvConfig;
  logger?: { error: (obj: unknown, msg?: string) => void };
  fetchImpl?: typeof fetch;
  fetchAvailabilityImpl?: (
    dateStr: string,
    treatmentIds: readonly string[],
  ) => Promise<BookingAvailabilityResponse>;
  rateLimitMaxRequests?: number;
  rateLimitWindowMs?: number;
}

const chatMessageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().trim().min(1).max(1000),
});

const chatRequestSchema = z.object({
  locale: z.enum(["es", "en"]).default("es"),
  currentPath: z.string().trim().max(300).optional(),
  messages: z.array(chatMessageSchema).min(1).max(16),
  stream: z.boolean().optional(),
});

const META_DELIMITER = "<<<META>>>";

const optionalStringArray = z
  .array(z.string())
  .nullish()
  .transform((arr) => (arr ?? []).map((s) => s.trim()).filter(Boolean));

const bookingLookupSchema = z.object({
  treatmentIds: optionalStringArray,
  date: z.string().trim().nullish(),
  centerId: z.string().trim().nullish(),
  timePreference: z.enum(["morning", "afternoon", "evening", "any"]).nullish(),
});

const giftProposalInputSchema = z.object({
  treatmentIds: optionalStringArray,
  credit: z.number().finite().min(0).max(2000).nullish(),
  recipientName: z.string().trim().max(80).nullish(),
  message: z.string().trim().max(240).nullish(),
});

const llmMetaOnlySchema = z.object({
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

const llmOutputSchema = llmMetaOnlySchema.extend({
  reply: z.string().trim().min(1),
});

const CATALOG_CACHE_TTL_MS = 5 * 60 * 1000;
const DAY_NAMES_ES = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"] as const;
const DAY_NAMES_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

interface CatalogSnapshot {
  expiresAt: number;
  centers: PublicCenter[];
  treatments: PublicTreatment[];
  productsPublic: PublicProduct[];
  productsAuthenticated: PublicProduct[];
  bonuses: PublicBonus[];
  beautyParties: PublicBeautyParty[];
  promotions: PublicPromotion[];
}

const catalogCacheByDb = new WeakMap<Db, CatalogSnapshot>();

export function isAiChatConfigured(config?: AiChatEnvConfig): boolean {
  if (!config || !config.enabled) return false;
  if (config.provider === "ollama") {
    return Boolean(config.ollamaBaseUrl);
  }
  return Boolean(config.geminiApiKey);
}

function getClientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return headers.get("x-real-ip")?.trim() || "unknown";
}

function pickLocalized(esValue: string, enValue: string | undefined, locale: AppLocale): string {
  return locale === "en" && enValue ? enValue : esValue;
}

function truncateText(text: string, maxLen: number): string {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (normalized.length <= maxLen) return normalized;
  return `${normalized.slice(0, maxLen - 1).trimEnd()}…`;
}

function formatHours(center: PublicCenter, locale: AppLocale): string {
  const dayNames = locale === "en" ? DAY_NAMES_EN : DAY_NAMES_ES;
  if (!center.weeklyHours.length) return locale === "en" ? "Ask center" : "Consultar";
  return center.weeklyHours
    .map((h) => `${dayNames[h.dayOfWeek] ?? h.dayOfWeek} ${h.open}-${h.close}`)
    .join(", ");
}

async function getCatalogSnapshot(db: Db): Promise<CatalogSnapshot> {
  const now = Date.now();
  const cached = catalogCacheByDb.get(db);
  if (cached && cached.expiresAt > now) {
    return cached;
  }

  const [
    centers,
    treatments,
    productsPublic,
    productsAuthenticated,
    bonuses,
    beautyParties,
    highlights,
  ] = await Promise.all([
    listPublicCenters(db, now),
    listPublicTreatments(db, now),
    listPublicProducts(db, { authenticated: false, nowMs: now }),
    listPublicProducts(db, { authenticated: true, nowMs: now }),
    listPublicBonuses(db, now),
    listPublicBeautyParties(db),
    listHomeHighlights(db, { nowMs: now }),
  ]);

  const snapshot: CatalogSnapshot = {
    expiresAt: now + CATALOG_CACHE_TTL_MS,
    centers,
    treatments,
    productsPublic,
    productsAuthenticated,
    bonuses,
    beautyParties,
    promotions: highlights.promotions,
  };
  catalogCacheByDb.set(db, snapshot);
  return snapshot;
}

function getMadridTodayInfo(nowMs = Date.now()): { dateStr: string; label: string } {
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

function buildCatalogContext(
  snapshot: CatalogSnapshot,
  locale: AppLocale,
  authenticated: boolean,
  currentPath?: string,
): string {
  const products = authenticated ? snapshot.productsAuthenticated : snapshot.productsPublic;

  const centersBlock = snapshot.centers
    .map(
      (c) =>
        `- [${c.id}] ${c.label} | ${c.address} | Tel: ${c.phone || c.mobile} | ${formatHours(c, locale)}`,
    )
    .join("\n");

  const treatmentsBlock = snapshot.treatments
    .map((tr) => {
      const title = pickLocalized(tr.title, tr.translations?.en.title, locale);
      const type = pickLocalized(tr.type, tr.translations?.en.type, locale);
      const desc = truncateText(
        pickLocalized(tr.description, tr.translations?.en.description, locale),
        110,
      );
      const priceStr =
        tr.promoPrice != null ? `${tr.promoPrice}€ (promo, reg ${tr.price}€)` : `${tr.price}€`;
      return `- [${tr.id}] ${title} (${type}) | ${priceStr} | ${tr.averageDuration}min | online:${tr.canBookOnline ? "yes" : "no"}${desc ? ` | ${desc}` : ""}`;
    })
    .join("\n");

  const bonusesBlock = snapshot.bonuses
    .map((b) => {
      const title = pickLocalized(b.title, b.translations?.en.title, locale);
      const desc = truncateText(
        pickLocalized(b.description, b.translations?.en.description, locale),
        100,
      );
      const reg = b.regularPrice ? ` (reg ${b.regularPrice}€)` : "";
      return `- [${b.id}] ${title} | ${b.price}€${reg} | ${b.totalSessions} sessions${desc ? ` | ${desc}` : ""}`;
    })
    .join("\n");

  const productsBlock = products
    .slice(0, 120)
    .map((p) => {
      const title = pickLocalized(p.title, p.translations?.en.title, locale);
      const brand = pickLocalized(p.brand, p.translations?.en.brand, locale);
      const priceStr =
        p.price == null
          ? "login-required"
          : p.promoPrice != null
            ? `${p.promoPrice}€ (promo, reg ${p.price}€)`
            : `${p.price}€`;
      return `- [${p.id}] ${brand} - ${title}${p.quantity ? ` (${p.quantity})` : ""} | ${priceStr}`;
    })
    .join("\n");

  const partiesBlock = snapshot.beautyParties
    .map((bp) => {
      const title = pickLocalized(bp.title, bp.translations?.en.title, locale);
      const desc = truncateText(
        pickLocalized(bp.description, bp.translations?.en.description, locale),
        100,
      );
      return `- [${bp.id}] ${title} | ${bp.price}€${desc ? ` | ${desc}` : ""}`;
    })
    .join("\n");

  const promosBlock = snapshot.promotions
    .map((pr) => {
      const title = pickLocalized(pr.title, pr.translations?.en.title, locale);
      const desc = truncateText(
        pickLocalized(pr.description, pr.translations?.en.description, locale),
        100,
      );
      return `- ${title}${pr.discountPercent ? ` (-${pr.discountPercent}%)` : ""}${desc ? `: ${desc}` : ""}`;
    })
    .join("\n");

  const today = getMadridTodayInfo();

  return [
    `Today in Málaga (Europe/Madrid): ${today.label}`,
    `Current user locale: ${locale === "en" ? "English (en)" : "Spanish (es)"}`,
    currentPath ? `User is currently browsing: ${currentPath}` : "",
    "",
    "CENTERS (Málaga, Spain):",
    centersBlock || "(none)",
    "",
    "ACTIVE PROMOTIONS:",
    promosBlock || "(none)",
    "",
    "TREATMENTS:",
    treatmentsBlock || "(none)",
    "",
    "BONUS PACKS (BONOS):",
    bonusesBlock || "(none)",
    "",
    "PRODUCTS:",
    productsBlock || "(none)",
    "",
    "BEAUTY PARTIES:",
    partiesBlock || "(none)",
    "",
    "GIFT CARDS: Available online at /es/regala-belleza (ES) or /en/gift-beauty (EN).",
  ]
    .filter(Boolean)
    .join("\n");
}

function buildSystemInstruction(
  catalogContext: string,
  locale: AppLocale,
  streamMode = false,
): string {
  const langRule =
    locale === "en"
      ? "Respond in English (unless the user explicitly writes in another language, in which case match the user's language)."
      : "Responde en español (a menos que el usuario escriba explícitamente en otro idioma, en cuyo caso responde en su idioma).";

  const formatRules = streamMode
    ? [
        "5. Write your natural, helpful response directly in plain text / light Markdown (use **bold** and - bullet lists). Do NOT wrap your reply in JSON.",
        `6. Immediately after your response, on a new line, output the exact marker ${META_DELIMITER} followed by a single compact JSON object with this shape:`,
        '{"recommendedIds":{"treatments":["id"],"products":["id"],"bonuses":["id"],"centers":["id"],"beautyParties":["id"]},"bookingLookup":{"treatmentIds":["TRT-1"],"date":"YYYY-MM-DD","centerId":"optional-center-id","timePreference":"morning|afternoon|evening|any"},"giftProposal":{"treatmentIds":["TRT-1"],"credit":0,"recipientName":"optional","message":"short warm dedication"},"suggestedPrompts":["short follow-up 1","short follow-up 2"],"showBookingCta":true,"showAccountCta":false}',
        `7. NEVER write bracketed IDs like [TAR-35] or [TRT-1] inside the visible text before ${META_DELIMITER} — mention only human-readable names and put IDs exclusively inside the JSON after ${META_DELIMITER}.`,
        "8. LIVE BOOKING: If the user wants to book an appointment or check availability for one or more online-bookable treatments (marked online:yes) AND you know both the treatment(s) and the target date (compute YYYY-MM-DD from Today in Málaga), populate 'bookingLookup' in the metadata JSON with those exact treatmentIds, the YYYY-MM-DD date, optional centerId (only if user named a center), and optional timePreference. Do NOT invent time slots in your text; tell the user to pick one of the live slots shown below to confirm. If either treatment or date is missing, omit bookingLookup and briefly ask for the missing detail.",
        "9. GIFT CARDS (REGALA BELLEZA): If the user asks for gift ideas or wants to prepare/buy a gift card for someone (e.g. a budget, occasion, or specific treatments to gift), populate 'giftProposal' with 1-3 real treatmentIds matching their request/budget and/or a flexible 'credit' amount in EUR (e.g. 50, 80, 100), plus optional 'recipientName' if mentioned and a warm short 'message' dedication in the user's language. Tell the user they can customize and add the gift card right below.",
        "10. CANCELLATIONS & PERSONAL ACCOUNT: If the user asks to cancel or reschedule/modify an existing appointment, or check their own bookings/bonuses/orders, explain politely that they can cancel or manage their appointments directly from 'Mi Cuenta' (ES) / 'My Account' (EN), and set \"showAccountCta\": true.",
        "11. Include 2-3 short, helpful follow-up questions EXCLUSIVELY in 'suggestedPrompts' (in the exact same language you used in your reply). NEVER list or repeat those follow-up questions inside the visible text before <<<META>>> — the UI automatically renders them as clickable chips below your reply.",
      ]
    : [
        "5. Always return a single valid JSON object with this exact shape:",
        '{"reply":"string","recommendedIds":{"treatments":["id"],"products":["id"],"bonuses":["id"],"centers":["id"],"beautyParties":["id"]},"bookingLookup":{"treatmentIds":["TRT-1"],"date":"YYYY-MM-DD","centerId":"optional-center-id","timePreference":"morning|afternoon|evening|any"},"giftProposal":{"treatmentIds":["TRT-1"],"credit":0,"recipientName":"optional","message":"short warm dedication"},"suggestedPrompts":["short follow-up 1","short follow-up 2"],"showBookingCta":true,"showAccountCta":false}',
        "6. In recommendedIds, include ONLY exact IDs from the bracketed [id] tags in the catalog below (up to 4 items per category that are directly relevant to your answer). NEVER write bracketed IDs like [TAR-35] or [TRT-1] inside the 'reply' text — mention only the human-readable names and put IDs exclusively in recommendedIds.",
        "7. LIVE BOOKING: If the user wants to book an appointment or check availability for one or more online-bookable treatments (marked online:yes) AND you know both the treatment(s) and the target date (compute YYYY-MM-DD from Today in Málaga), populate 'bookingLookup' with those exact treatmentIds, the YYYY-MM-DD date, optional centerId (only if user named a center), and optional timePreference. Do NOT invent time slots in 'reply'; tell the user to pick one of the live slots shown below to confirm. If either treatment or date is missing, omit bookingLookup and briefly ask for the missing detail.",
        "8. GIFT CARDS (REGALA BELLEZA): If the user asks for gift ideas or wants to prepare/buy a gift card for someone (e.g. a budget, occasion, or specific treatments to gift), populate 'giftProposal' with 1-3 real treatmentIds matching their request/budget and/or a flexible 'credit' amount in EUR (e.g. 50, 80, 100), plus optional 'recipientName' if mentioned and a warm short 'message' dedication in the user's language.",
        "9. CANCELLATIONS & PERSONAL ACCOUNT: If the user asks to cancel or reschedule/modify an existing appointment, or check their own bookings/bonuses/orders, explain politely that they can cancel or manage their appointments directly from 'Mi Cuenta' (ES) / 'My Account' (EN), and set \"showAccountCta\": true.",
        "10. Include 2-3 short, helpful follow-up questions EXCLUSIVELY in 'suggestedPrompts' (in the exact same language you used in your reply). NEVER list or repeat those follow-up questions inside 'reply' — the UI automatically renders them as clickable chips below your reply.",
      ];

  return [
    "You are the official AI Beauty Concierge for In & Out Belleza (premium beauty centers in Málaga, Spain).",
    langRule,
    "STRICT RULES:",
    "1. Only answer questions related to In & Out Belleza: treatments, skincare/beauty advice linked to our catalog, prices, bonus packs, products, gift cards, beauty parties, centers, opening hours, and booking.",
    "2. If asked about unrelated topics (coding, politics, general trivia, etc.), politely decline and redirect to how you can help with In & Out Belleza treatments, products, or bookings.",
    "3. NEVER invent prices, treatments, products, or hours. Use ONLY the real catalog below. If a product price is marked 'login-required', explain that the user needs to sign in to view the price.",
    "4. Keep replies concise, warm, well-structured (short paragraphs or bullet points), and actionable.",
    ...formatRules,
    "",
    "--- REAL-TIME CATALOG ---",
    catalogContext,
  ].join("\n");
}

function stripMarkdownFences(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed.startsWith("```") || !trimmed.endsWith("```") || trimmed.length < 6) {
    return trimmed;
  }
  let inner = trimmed.slice(3, -3);
  if (inner.slice(0, 4).toLowerCase() === "json") {
    inner = inner.slice(4);
  }
  return inner.trim();
}

function parseLlmJson(rawText: string): z.infer<typeof llmOutputSchema> {
  const cleaned = stripMarkdownFences(rawText);
  try {
    const parsed = JSON.parse(cleaned);
    const validated = llmOutputSchema.safeParse(parsed);
    if (validated.success) {
      return {
        reply: validated.data.reply,
        recommendedIds: validated.data.recommendedIds
          ? {
              treatments: validated.data.recommendedIds.treatments.slice(0, 4),
              products: validated.data.recommendedIds.products.slice(0, 4),
              bonuses: validated.data.recommendedIds.bonuses.slice(0, 4),
              centers: validated.data.recommendedIds.centers.slice(0, 3),
              beautyParties: validated.data.recommendedIds.beautyParties.slice(0, 2),
            }
          : undefined,
        bookingLookup: validated.data.bookingLookup
          ? {
              treatmentIds: validated.data.bookingLookup.treatmentIds.slice(0, 4),
              date: validated.data.bookingLookup.date ?? undefined,
              centerId: validated.data.bookingLookup.centerId ?? undefined,
              timePreference: validated.data.bookingLookup.timePreference ?? undefined,
            }
          : undefined,
        giftProposal: validated.data.giftProposal
          ? {
              treatmentIds: validated.data.giftProposal.treatmentIds.slice(0, 6),
              credit: validated.data.giftProposal.credit ?? 0,
              recipientName: validated.data.giftProposal.recipientName ?? undefined,
              message: validated.data.giftProposal.message ?? undefined,
            }
          : undefined,
        suggestedPrompts: validated.data.suggestedPrompts.slice(0, 3).map((s) => s.slice(0, 120)),
        showBookingCta: Boolean(validated.data.showBookingCta),
        showAccountCta: Boolean(validated.data.showAccountCta),
      };
    }
  } catch {
    // Fallback to raw text below
  }
  return {
    reply: cleaned || rawText.trim(),
    suggestedPrompts: [],
    showBookingCta: false,
    showAccountCta: false,
  };
}

function buildBookingHref(
  locale: AppLocale,
  options: { treatmentId?: string; centerId?: string } = {},
): string {
  const base = locale === "en" ? "/en/book" : "/es/reservar";
  const params = new URLSearchParams();
  if (options.treatmentId) params.set("tratamiento", options.treatmentId);
  if (options.centerId) params.set("centro", options.centerId);
  const query = params.toString();
  return query ? `${base}?${query}` : base;
}

function resolveCards(
  recommendedIds: z.infer<typeof llmOutputSchema>["recommendedIds"],
  snapshot: CatalogSnapshot,
  locale: AppLocale,
  authenticated: boolean,
): AiChatCard[] {
  if (!recommendedIds) return [];
  const cards: AiChatCard[] = [];
  const seen = new Set<string>();
  const products = authenticated ? snapshot.productsAuthenticated : snapshot.productsPublic;

  const treatmentById = new Map<string, PublicTreatment>(snapshot.treatments.map((t) => [t.id, t]));
  const productById = new Map<string, PublicProduct>(products.map((p) => [p.id, p]));
  const bonusById = new Map<string, PublicBonus>(snapshot.bonuses.map((b) => [b.id, b]));
  const centerById = new Map<string, PublicCenter>(snapshot.centers.map((c) => [c.id, c]));
  const partyById = new Map<string, PublicBeautyParty>(
    snapshot.beautyParties.map((bp) => [bp.id, bp]),
  );

  for (const id of recommendedIds.treatments ?? []) {
    const key = `treatment:${id}`;
    if (seen.has(key)) continue;
    const item = treatmentById.get(id);
    if (!item) continue;
    seen.add(key);
    const title = pickLocalized(item.title, item.translations?.en.title, locale);
    const type = pickLocalized(item.type, item.translations?.en.type, locale);
    cards.push({
      id: item.id,
      kind: "treatment",
      title,
      subtitle: type,
      price: item.promoPrice ?? item.price,
      originalPrice: item.promoPrice != null ? item.price : undefined,
      durationMinutes: item.averageDuration,
      canBookOnline: item.canBookOnline,
      photo: item.photo,
      href: getCatalogTreatmentHref(item, snapshot.treatments, locale),
      bookingHref: item.canBookOnline
        ? buildBookingHref(locale, { treatmentId: item.id })
        : undefined,
    });
  }

  for (const id of recommendedIds.bonuses ?? []) {
    const key = `bonus:${id}`;
    if (seen.has(key)) continue;
    const item = bonusById.get(id);
    if (!item) continue;
    seen.add(key);
    const title = pickLocalized(item.title, item.translations?.en.title, locale);
    const subtitle =
      locale === "en" ? `${item.totalSessions} sessions` : `${item.totalSessions} sesiones`;
    const firstPhoto = item.treatments.find((tr) => tr.photo)?.photo ?? "";
    cards.push({
      id: item.id,
      kind: "bonus",
      title,
      subtitle,
      price: item.price,
      originalPrice:
        item.regularPrice && item.regularPrice > item.price ? item.regularPrice : undefined,
      photo: firstPhoto || undefined,
      href: getCatalogBonusHref(item, snapshot.bonuses, locale),
      canAddToCart: true,
      cartItem: {
        id: item.id,
        kind: "bonus",
        title: { es: item.title, en: item.translations?.en.title ?? item.title },
        subtitle: {
          es: `${item.totalSessions} sesiones`,
          en: `${item.totalSessions} sessions`,
        },
        price: item.price,
        photo: firstPhoto,
      },
    });
  }

  for (const id of recommendedIds.products ?? []) {
    const key = `product:${id}`;
    if (seen.has(key)) continue;
    const item = productById.get(id);
    if (!item) continue;
    seen.add(key);
    const title = pickLocalized(item.title, item.translations?.en.title, locale);
    const brand = pickLocalized(item.brand, item.translations?.en.brand, locale);
    const effectivePrice = item.promoPrice ?? item.price;
    const canAddToCart = effectivePrice != null && !item.priceRequiresAuth;
    cards.push({
      id: item.id,
      kind: "product",
      title,
      subtitle: item.quantity ? `${brand} · ${item.quantity}` : brand,
      price: effectivePrice,
      originalPrice: item.promoPrice != null ? item.price : undefined,
      priceRequiresAuth: item.priceRequiresAuth && effectivePrice == null,
      photo: item.photo,
      href: getCatalogProductHref(item, products, locale),
      canAddToCart,
      cartItem: canAddToCart
        ? {
            id: item.id,
            kind: "product",
            title: { es: item.title, en: item.translations?.en.title ?? item.title },
            subtitle: { es: item.brand, en: item.translations?.en.brand ?? item.brand },
            price: effectivePrice,
            photo: item.photo,
          }
        : undefined,
    });
  }

  for (const id of recommendedIds.centers ?? []) {
    const key = `center:${id}`;
    if (seen.has(key)) continue;
    const item = centerById.get(id);
    if (!item) continue;
    seen.add(key);
    cards.push({
      id: item.id,
      kind: "center",
      title: item.label,
      subtitle: item.address,
      phone: item.phone || item.mobile || undefined,
      address: item.address,
      href: `${locale === "en" ? "/en" : "/es"}#centers`,
      bookingHref: buildBookingHref(locale, { centerId: item.id }),
    });
  }

  for (const id of recommendedIds.beautyParties ?? []) {
    const key = `beautyParty:${id}`;
    if (seen.has(key)) continue;
    const item = partyById.get(id);
    if (!item) continue;
    seen.add(key);
    const title = pickLocalized(item.title, item.translations?.en.title, locale);
    cards.push({
      id: item.id,
      kind: "beautyParty",
      title,
      subtitle: "Beauty Party",
      price: item.price,
      photo: item.photo,
      href: getCatalogBeautyPartyHref(item, snapshot.beautyParties, locale),
    });
  }

  return cards.slice(0, 6);
}

async function callGeminiChat(
  config: AiChatEnvConfig,
  systemInstruction: string,
  messages: Array<{ role: "user" | "assistant"; content: string }>,
  fetchImpl: typeof fetch,
): Promise<string> {
  const model = config.geminiModel || "gemini-3.5-flash-lite";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(config.geminiApiKey ?? "")}`;

  const contents = messages.map((m) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: [{ text: m.content }],
  }));

  const res = await fetchImpl(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: systemInstruction }],
      },
      contents,
      generationConfig: {
        temperature: 0.4,
        maxOutputTokens: 1024,
        responseMimeType: "application/json",
      },
    }),
    signal: AbortSignal.timeout(30_000),
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`Gemini HTTP ${res.status}: ${detail.slice(0, 200)}`);
  }

  const data = (await res.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };

  const text = data.candidates?.[0]?.content?.parts
    ?.map((part) => part.text ?? "")
    .join("")
    .trim();

  if (!text) {
    throw new Error("Gemini returned an empty response.");
  }

  return text;
}

async function callOllamaChat(
  config: AiChatEnvConfig,
  systemInstruction: string,
  messages: Array<{ role: "user" | "assistant"; content: string }>,
  fetchImpl: typeof fetch,
): Promise<string> {
  const baseUrl = stripTrailingSlashes(config.ollamaBaseUrl || "http://127.0.0.1:11434");
  const model = config.ollamaModel || "qwen2.5:7b";

  const res = await fetchImpl(`${baseUrl}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      stream: false,
      format: "json",
      options: { temperature: 0.4 },
      messages: [
        { role: "system", content: systemInstruction },
        ...messages.map((m) => ({ role: m.role, content: m.content })),
      ],
    }),
    signal: AbortSignal.timeout(45_000),
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`Ollama HTTP ${res.status}: ${detail.slice(0, 200)}`);
  }

  const data = (await res.json()) as {
    message?: { content?: string };
    response?: string;
  };
  const text = (data.message?.content ?? data.response ?? "").trim();
  if (!text) {
    throw new Error("Ollama returned an empty response.");
  }
  return text;
}

async function resolveBookingProposal(
  bookingLookup: z.infer<typeof llmOutputSchema>["bookingLookup"],
  snapshot: CatalogSnapshot,
  locale: AppLocale,
  fetchAvailability: (
    dateStr: string,
    treatmentIds: readonly string[],
  ) => Promise<BookingAvailabilityResponse>,
): Promise<AiBookingProposal | undefined> {
  if (!bookingLookup) return undefined;
  const date = bookingLookup.date?.trim();
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return undefined;

  const today = getMadridTodayInfo().dateStr;
  if (date < today) return undefined;

  const treatmentById = new Map<string, PublicTreatment>(snapshot.treatments.map((t) => [t.id, t]));
  const validTreatments: PublicTreatment[] = [];
  const seen = new Set<string>();
  for (const id of bookingLookup.treatmentIds) {
    if (seen.has(id)) continue;
    const item = treatmentById.get(id);
    if (!item || !item.canBookOnline) continue;
    seen.add(id);
    validTreatments.push(item);
  }
  if (validTreatments.length === 0) return undefined;

  const availability = await fetchAvailability(
    date,
    validTreatments.map((t) => t.id),
  );

  const centerById = new Map<string, PublicCenter>(snapshot.centers.map((c) => [c.id, c]));
  const preferredCenterId =
    bookingLookup.centerId && centerById.has(bookingLookup.centerId)
      ? bookingLookup.centerId
      : undefined;

  const centers: AiBookingProposalCenter[] = availability.centers
    .map((c) => {
      const meta = centerById.get(c.centerId);
      return {
        centerId: c.centerId,
        centerLabel: meta?.label ?? c.centerId,
        centerAddress: meta?.address ?? "",
        closed: c.closed,
        slots: c.slots.map((s) => ({
          start: s.start,
          end: s.end,
          timeLabel: s.timeLabel,
          endTimeLabel: s.endTimeLabel,
        })),
      };
    })
    .sort((a, b) => {
      if (preferredCenterId) {
        if (a.centerId === preferredCenterId) return -1;
        if (b.centerId === preferredCenterId) return 1;
      }
      return b.slots.length - a.slots.length;
    });

  const treatments = validTreatments.map((tr) => ({
    id: tr.id,
    title: pickLocalized(tr.title, tr.translations?.en.title, locale),
    price: tr.promoPrice ?? tr.price,
    durationMinutes: tr.averageDuration,
  }));

  const totalPrice = treatments.reduce((sum, tr) => sum + tr.price, 0);

  return {
    date: availability.date,
    bookingOnlineEnabled: availability.bookingOnlineEnabled,
    totalDurationMinutes:
      availability.totalDurationMinutes ||
      treatments.reduce((sum, tr) => sum + tr.durationMinutes, 0),
    totalPrice,
    treatments,
    preferredCenterId,
    timePreference: bookingLookup.timePreference ?? undefined,
    centers,
  };
}

function parseLlmMetaOnly(rawMeta: string): z.infer<typeof llmMetaOnlySchema> {
  const cleaned = stripMarkdownFences(rawMeta);
  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  const jsonCandidate =
    firstBrace !== -1 && lastBrace > firstBrace
      ? cleaned.slice(firstBrace, lastBrace + 1)
      : cleaned;
  try {
    const parsed = JSON.parse(jsonCandidate);
    const validated = llmMetaOnlySchema.safeParse(parsed);
    if (validated.success) {
      return {
        recommendedIds: validated.data.recommendedIds
          ? {
              treatments: validated.data.recommendedIds.treatments.slice(0, 4),
              products: validated.data.recommendedIds.products.slice(0, 4),
              bonuses: validated.data.recommendedIds.bonuses.slice(0, 4),
              centers: validated.data.recommendedIds.centers.slice(0, 3),
              beautyParties: validated.data.recommendedIds.beautyParties.slice(0, 2),
            }
          : undefined,
        bookingLookup: validated.data.bookingLookup
          ? {
              treatmentIds: validated.data.bookingLookup.treatmentIds.slice(0, 4),
              date: validated.data.bookingLookup.date ?? undefined,
              centerId: validated.data.bookingLookup.centerId ?? undefined,
              timePreference: validated.data.bookingLookup.timePreference ?? undefined,
            }
          : undefined,
        giftProposal: validated.data.giftProposal
          ? {
              treatmentIds: validated.data.giftProposal.treatmentIds.slice(0, 6),
              credit: validated.data.giftProposal.credit ?? 0,
              recipientName: validated.data.giftProposal.recipientName ?? undefined,
              message: validated.data.giftProposal.message ?? undefined,
            }
          : undefined,
        suggestedPrompts: validated.data.suggestedPrompts.slice(0, 3).map((s) => s.slice(0, 120)),
        showBookingCta: Boolean(validated.data.showBookingCta),
        showAccountCta: Boolean(validated.data.showAccountCta),
      };
    }
  } catch {
    // Ignore malformed metadata; visible reply was already streamed cleanly.
  }
  return {
    suggestedPrompts: [],
    showBookingCta: false,
    showAccountCta: false,
  };
}

async function* streamGeminiChat(
  config: AiChatEnvConfig,
  systemInstruction: string,
  messages: Array<{ role: "user" | "assistant"; content: string }>,
  fetchImpl: typeof fetch,
): AsyncGenerator<string> {
  const model = config.geminiModel || "gemini-3.5-flash-lite";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse&key=${encodeURIComponent(config.geminiApiKey ?? "")}`;

  const contents = messages.map((m) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: [{ text: m.content }],
  }));

  const res = await fetchImpl(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemInstruction }] },
      contents,
      generationConfig: {
        temperature: 0.4,
        maxOutputTokens: 1024,
      },
    }),
    signal: AbortSignal.timeout(45_000),
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`Gemini stream HTTP ${res.status}: ${detail.slice(0, 200)}`);
  }
  if (!res.body) {
    throw new Error("Gemini stream returned an empty body.");
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      let newlineIdx = buffer.indexOf("\n");
      while (newlineIdx !== -1) {
        const line = buffer.slice(0, newlineIdx).trim();
        buffer = buffer.slice(newlineIdx + 1);
        if (line.startsWith("data:")) {
          const payload = line.slice(5).trim();
          if (payload && payload !== "[DONE]") {
            try {
              const parsed = JSON.parse(payload) as {
                candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
              };
              const chunkText =
                parsed.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
              if (chunkText) yield chunkText;
            } catch {
              // Ignore partial/keepalive JSON lines
            }
          }
        }
        newlineIdx = buffer.indexOf("\n");
      }
    }
  } finally {
    reader.releaseLock();
  }
}

async function* streamOllamaChat(
  config: AiChatEnvConfig,
  systemInstruction: string,
  messages: Array<{ role: "user" | "assistant"; content: string }>,
  fetchImpl: typeof fetch,
): AsyncGenerator<string> {
  const baseUrl = stripTrailingSlashes(config.ollamaBaseUrl || "http://127.0.0.1:11434");
  const model = config.ollamaModel || "qwen2.5:7b";

  const res = await fetchImpl(`${baseUrl}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      stream: true,
      options: { temperature: 0.4 },
      messages: [
        { role: "system", content: systemInstruction },
        ...messages.map((m) => ({ role: m.role, content: m.content })),
      ],
    }),
    signal: AbortSignal.timeout(60_000),
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`Ollama stream HTTP ${res.status}: ${detail.slice(0, 200)}`);
  }
  if (!res.body) {
    throw new Error("Ollama stream returned an empty body.");
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      let newlineIdx = buffer.indexOf("\n");
      while (newlineIdx !== -1) {
        const line = buffer.slice(0, newlineIdx).trim();
        buffer = buffer.slice(newlineIdx + 1);
        if (line) {
          try {
            const parsed = JSON.parse(line) as {
              message?: { content?: string };
              response?: string;
            };
            const chunkText = parsed.message?.content ?? parsed.response ?? "";
            if (chunkText) yield chunkText;
          } catch {
            // Ignore partial NDJSON line
          }
        }
        newlineIdx = buffer.indexOf("\n");
      }
    }
  } finally {
    reader.releaseLock();
  }
}

function formatSseEvent(event: string, data: unknown): Uint8Array {
  return new TextEncoder().encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

function resolveGiftProposal(
  rawGift: z.infer<typeof llmMetaOnlySchema>["giftProposal"],
  snapshot: CatalogSnapshot,
  locale: AppLocale,
): AiGiftProposal | undefined {
  if (!rawGift) return undefined;
  const treatmentById = new Map<string, PublicTreatment>(snapshot.treatments.map((t) => [t.id, t]));

  const treatments: AiGiftProposalTreatment[] = [];
  for (const id of rawGift.treatmentIds) {
    const item = treatmentById.get(id);
    if (!item) continue;
    treatments.push({
      id: item.id,
      title: pickLocalized(item.title, item.translations?.en.title, locale),
      subtitle: pickLocalized(item.type, item.translations?.en.type, locale),
      price: item.promoPrice ?? item.price,
      durationMinutes: item.averageDuration,
    });
  }

  const credit =
    typeof rawGift.credit === "number" && Number.isFinite(rawGift.credit) && rawGift.credit > 0
      ? Math.round(rawGift.credit)
      : 0;

  if (treatments.length === 0 && credit < 10) return undefined;

  const totalPrice = treatments.reduce((sum, tr) => sum + tr.price, 0) + credit;
  return {
    treatments,
    credit,
    recipientName: rawGift.recipientName?.trim() ?? "",
    message: rawGift.message?.trim() ?? "",
    totalPrice,
  };
}

/** Registers public AI Mode status and chat endpoints backed by the configured LLM (Gemini or Ollama) and real catalog data. */
export function registerAiChatRoutes(app: Hono, options: RegisterAiChatRouteOptions): void {
  const fetchImpl = options.fetchImpl ?? fetch;
  const maxRequests = options.rateLimitMaxRequests ?? 20;
  const windowMs = options.rateLimitWindowMs ?? 5 * 60 * 1000;
  const rateBuckets = new Map<string, number[]>();

  const checkRateLimit = (ip: string): boolean => {
    const now = Date.now();
    const cutoff = now - windowMs;
    const recent = (rateBuckets.get(ip) ?? []).filter((ts) => ts > cutoff);
    if (recent.length >= maxRequests) {
      rateBuckets.set(ip, recent);
      return false;
    }
    recent.push(now);
    rateBuckets.set(ip, recent);
    if (rateBuckets.size > 2000) {
      for (const [key, timestamps] of rateBuckets) {
        if (timestamps.every((ts) => ts <= cutoff)) {
          rateBuckets.delete(key);
        }
      }
    }
    return true;
  };

  app.get("/api/ai/status", (c) => {
    return c.json({ enabled: isAiChatConfigured(options.aiChat) }, 200, {
      "Cache-Control": "public, max-age=60",
    });
  });

  app.post("/api/ai/chat", async (c) => {
    if (!isAiChatConfigured(options.aiChat) || !options.aiChat) {
      return c.json({ error: "AI assistant is not configured." }, 503);
    }

    const ip = getClientIp(c.req.raw.headers);
    if (!checkRateLimit(ip)) {
      return c.json(
        {
          error: "Too many requests. Please wait a moment before asking again.",
          code: "RATE_LIMITED",
        },
        429,
      );
    }

    let rawBody: unknown;
    try {
      rawBody = await c.req.json();
    } catch {
      return c.json({ error: "Invalid JSON payload." }, 400);
    }

    const parsed = chatRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return c.json({ error: "Invalid chat request.", issues: parsed.error.issues }, 400);
    }

    const { locale, currentPath, messages, stream } = parsed.data;
    const trimmedMessages = messages.slice(-12);
    const aiChatConfig = options.aiChat;

    try {
      const session = options.auth
        ? await options.auth.api.getSession({ headers: c.req.raw.headers }).catch(() => null)
        : null;
      const authenticated = Boolean(session);

      const snapshot: CatalogSnapshot = options.db
        ? await getCatalogSnapshot(options.db)
        : {
            expiresAt: Date.now() + CATALOG_CACHE_TTL_MS,
            centers: [],
            treatments: [],
            productsPublic: [],
            productsAuthenticated: [],
            bonuses: [],
            beautyParties: [],
            promotions: [],
          };

      const catalogContext = buildCatalogContext(snapshot, locale, authenticated, currentPath);
      const availabilityLoader =
        options.fetchAvailabilityImpl ??
        (options.db
          ? (dateStr: string, treatmentIds: readonly string[]) =>
              fetchBookingAvailability(options.db!, dateStr, treatmentIds)
          : undefined);

      if (stream) {
        const systemInstruction = buildSystemInstruction(catalogContext, locale, true);
        const sseStream = new ReadableStream<Uint8Array>({
          async start(controller) {
            try {
              const tokenStream =
                aiChatConfig.provider === "ollama"
                  ? streamOllamaChat(aiChatConfig, systemInstruction, trimmedMessages, fetchImpl)
                  : streamGeminiChat(aiChatConfig, systemInstruction, trimmedMessages, fetchImpl);

              let pending = "";
              let inMeta = false;
              let metaBuffer = "";
              const keepTail = META_DELIMITER.length - 1;

              for await (const chunk of tokenStream) {
                if (inMeta) {
                  metaBuffer += chunk;
                  continue;
                }
                pending += chunk;
                const delimIdx = pending.indexOf(META_DELIMITER);
                if (delimIdx !== -1) {
                  const visiblePart = pending.slice(0, delimIdx).trimEnd();
                  if (visiblePart) {
                    controller.enqueue(formatSseEvent("delta", { text: visiblePart }));
                  }
                  inMeta = true;
                  metaBuffer = pending.slice(delimIdx + META_DELIMITER.length);
                  pending = "";
                } else if (pending.length > keepTail) {
                  const safeToSend = pending.slice(0, pending.length - keepTail);
                  pending = pending.slice(pending.length - keepTail);
                  if (safeToSend) {
                    controller.enqueue(formatSseEvent("delta", { text: safeToSend }));
                  }
                }
              }

              if (!inMeta && pending) {
                const cleaned = pending.trimEnd();
                if (cleaned) {
                  controller.enqueue(formatSseEvent("delta", { text: cleaned }));
                }
              }

              const meta = metaBuffer.trim() ? parseLlmMetaOnly(metaBuffer) : parseLlmMetaOnly("");
              const cards = resolveCards(meta.recommendedIds, snapshot, locale, authenticated);
              const giftProposal = resolveGiftProposal(meta.giftProposal, snapshot, locale);
              let bookingProposal: AiBookingProposal | undefined;
              if (meta.bookingLookup && availabilityLoader) {
                try {
                  bookingProposal = await resolveBookingProposal(
                    meta.bookingLookup,
                    snapshot,
                    locale,
                    availabilityLoader,
                  );
                } catch (availErr) {
                  options.logger?.error({ err: availErr }, "AI booking availability lookup failed");
                }
              }

              controller.enqueue(
                formatSseEvent("done", {
                  cards,
                  suggestedPrompts: meta.suggestedPrompts ?? [],
                  showBookingCta: Boolean(meta.showBookingCta),
                  showAccountCta: Boolean(meta.showAccountCta),
                  ...(bookingProposal ? { bookingProposal } : {}),
                  ...(giftProposal ? { giftProposal } : {}),
                }),
              );
            } catch (err) {
              options.logger?.error({ err }, "AI chat stream failed");
              controller.enqueue(
                formatSseEvent("error", {
                  error:
                    locale === "en"
                      ? "The AI assistant is temporarily unavailable. Please try again in a moment."
                      : "El asistente IA no está disponible en este momento. Inténtalo de nuevo en unos segundos.",
                }),
              );
            } finally {
              controller.close();
            }
          },
        });

        return new Response(sseStream, {
          status: 200,
          headers: {
            "Content-Type": "text/event-stream; charset=utf-8",
            "Cache-Control": "no-cache, no-transform",
            Connection: "keep-alive",
            "X-Accel-Buffering": "no",
          },
        });
      }

      const systemInstruction = buildSystemInstruction(catalogContext, locale, false);

      const rawLlmText =
        aiChatConfig.provider === "ollama"
          ? await callOllamaChat(aiChatConfig, systemInstruction, trimmedMessages, fetchImpl)
          : await callGeminiChat(aiChatConfig, systemInstruction, trimmedMessages, fetchImpl);

      const structured = parseLlmJson(rawLlmText);
      const cards = resolveCards(structured.recommendedIds, snapshot, locale, authenticated);
      const giftProposal = resolveGiftProposal(structured.giftProposal, snapshot, locale);

      let bookingProposal: AiBookingProposal | undefined;
      if (structured.bookingLookup && availabilityLoader) {
        try {
          bookingProposal = await resolveBookingProposal(
            structured.bookingLookup,
            snapshot,
            locale,
            availabilityLoader,
          );
        } catch (availErr) {
          options.logger?.error({ err: availErr }, "AI booking availability lookup failed");
        }
      }

      const payload: AiChatResponsePayload = {
        reply: structured.reply,
        cards,
        suggestedPrompts: structured.suggestedPrompts ?? [],
        showBookingCta: Boolean(structured.showBookingCta),
        showAccountCta: Boolean(structured.showAccountCta),
        ...(bookingProposal ? { bookingProposal } : {}),
        ...(giftProposal ? { giftProposal } : {}),
      };

      return c.json(payload, 200);
    } catch (error) {
      options.logger?.error({ err: error }, "AI chat request failed");
      return c.json(
        {
          error:
            locale === "en"
              ? "The AI assistant is temporarily unavailable. Please try again in a moment."
              : "El asistente IA no está disponible en este momento. Inténtalo de nuevo en unos segundos.",
        },
        502,
      );
    }
  });
}
