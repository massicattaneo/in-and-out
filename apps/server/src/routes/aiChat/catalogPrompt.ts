import type {
  AppLocale,
  PublicBeautyParty,
  PublicBonus,
  PublicCenter,
  PublicProduct,
  PublicPromotion,
  PublicTreatment,
} from "@in-and-out/domain";
import type { Db } from "mongodb";
import { listPublicBeautyParties } from "../../repositories/beautyParties.js";
import { listPublicBonuses } from "../../repositories/bonuses.js";
import { listPublicCenters } from "../../repositories/centers.js";
import { listHomeHighlights } from "../../repositories/highlights.js";
import { listPublicProducts } from "../../repositories/products.js";
import { listPublicTreatments } from "../../repositories/treatments.js";
import {
  CATALOG_CACHE_TTL_MS,
  META_DELIMITER,
  getMadridTodayCalendar,
  pickLocalized,
  truncateText,
  type CatalogSnapshot,
} from "./contracts.js";

const DAY_NAMES_ES = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"] as const;
const DAY_NAMES_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

const catalogCacheByDb = new WeakMap<Db, CatalogSnapshot>();

export function createEmptyCatalogSnapshot(nowMs = Date.now()): CatalogSnapshot {
  return {
    expiresAt: nowMs + CATALOG_CACHE_TTL_MS,
    centers: [],
    treatments: [],
    productsPublic: [],
    productsAuthenticated: [],
    bonuses: [],
    beautyParties: [],
    promotions: [],
  };
}

export async function getCatalogSnapshot(db: Db): Promise<CatalogSnapshot> {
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

function formatCenterHours(center: PublicCenter, locale: AppLocale): string {
  const dayNames = locale === "en" ? DAY_NAMES_EN : DAY_NAMES_ES;
  if (!center.weeklyHours.length) return locale === "en" ? "Ask center" : "Consultar";
  return center.weeklyHours
    .map((h) => `${dayNames[h.dayOfWeek] ?? h.dayOfWeek} ${h.open}-${h.close}`)
    .join(", ");
}

function formatCentersSection(centers: readonly PublicCenter[], locale: AppLocale): string {
  return centers
    .map(
      (c) =>
        `- [${c.id}] ${c.label} | ${c.address} | Tel: ${c.phone || c.mobile} | ${formatCenterHours(c, locale)}`,
    )
    .join("\n");
}

function formatTreatmentsSection(
  treatments: readonly PublicTreatment[],
  locale: AppLocale,
): string {
  return treatments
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
}

function formatBonusesSection(bonuses: readonly PublicBonus[], locale: AppLocale): string {
  return bonuses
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
}

function formatProductPrice(product: PublicProduct): string {
  if (product.price == null) return "login-required";
  if (product.promoPrice != null) {
    return `${product.promoPrice}€ (promo, reg ${product.price}€)`;
  }
  return `${product.price}€`;
}

function formatProductsSection(products: readonly PublicProduct[], locale: AppLocale): string {
  return products
    .slice(0, 120)
    .map((p) => {
      const title = pickLocalized(p.title, p.translations?.en.title, locale);
      const brand = pickLocalized(p.brand, p.translations?.en.brand, locale);
      const quantitySuffix = p.quantity ? ` (${p.quantity})` : "";
      return `- [${p.id}] ${brand} - ${title}${quantitySuffix} | ${formatProductPrice(p)}`;
    })
    .join("\n");
}

function formatBeautyPartiesSection(
  beautyParties: readonly PublicBeautyParty[],
  locale: AppLocale,
): string {
  return beautyParties
    .map((bp) => {
      const title = pickLocalized(bp.title, bp.translations?.en.title, locale);
      const desc = truncateText(
        pickLocalized(bp.description, bp.translations?.en.description, locale),
        100,
      );
      return `- [${bp.id}] ${title} | ${bp.price}€${desc ? ` | ${desc}` : ""}`;
    })
    .join("\n");
}

function formatPromotionsSection(
  promotions: readonly PublicPromotion[],
  locale: AppLocale,
): string {
  return promotions
    .map((pr) => {
      const title = pickLocalized(pr.title, pr.translations?.en.title, locale);
      const desc = truncateText(
        pickLocalized(pr.description, pr.translations?.en.description, locale),
        100,
      );
      return `- ${title}${pr.discountPercent ? ` (-${pr.discountPercent}%)` : ""}${desc ? `: ${desc}` : ""}`;
    })
    .join("\n");
}

export function buildCatalogContext(
  snapshot: CatalogSnapshot,
  locale: AppLocale,
  authenticated: boolean,
  currentPath?: string,
): string {
  const products = authenticated ? snapshot.productsAuthenticated : snapshot.productsPublic;
  const today = getMadridTodayCalendar();

  return [
    `Today in Málaga (Europe/Madrid): ${today.label}`,
    `Current user locale: ${locale === "en" ? "English (en)" : "Spanish (es)"}`,
    currentPath ? `User is currently browsing: ${currentPath}` : "",
    "",
    "CENTERS (Málaga, Spain):",
    formatCentersSection(snapshot.centers, locale) || "(none)",
    "",
    "ACTIVE PROMOTIONS:",
    formatPromotionsSection(snapshot.promotions, locale) || "(none)",
    "",
    "TREATMENTS:",
    formatTreatmentsSection(snapshot.treatments, locale) || "(none)",
    "",
    "BONUS PACKS (BONOS):",
    formatBonusesSection(snapshot.bonuses, locale) || "(none)",
    "",
    "PRODUCTS:",
    formatProductsSection(products, locale) || "(none)",
    "",
    "BEAUTY PARTIES:",
    formatBeautyPartiesSection(snapshot.beautyParties, locale) || "(none)",
    "",
    "GIFT CARDS: Available online at /es/regala-belleza (ES) or /en/gift-beauty (EN).",
  ]
    .filter(Boolean)
    .join("\n");
}

function buildStreamFormatRules(): string[] {
  return [
    "5. Write your natural, helpful response directly in plain text / light Markdown (use **bold** and - bullet lists). Do NOT wrap your reply in JSON.",
    `6. Immediately after your response, on a new line, output the exact marker ${META_DELIMITER} followed by a single compact JSON object with this shape:`,
    '{"recommendedIds":{"treatments":["id"],"products":["id"],"bonuses":["id"],"centers":["id"],"beautyParties":["id"]},"bookingLookup":{"treatmentIds":["TRT-1"],"date":"YYYY-MM-DD","centerId":"optional-center-id","timePreference":"morning|afternoon|evening|any"},"giftProposal":{"treatmentIds":["TRT-1"],"credit":0,"recipientName":"optional","message":"short warm dedication"},"suggestedPrompts":["short follow-up 1","short follow-up 2"],"showBookingCta":true,"showAccountCta":false}',
    `7. NEVER write bracketed IDs like [TAR-35] or [TRT-1] inside the visible text before ${META_DELIMITER} — mention only human-readable names and put IDs exclusively inside the JSON after ${META_DELIMITER}.`,
    "8. LIVE BOOKING: If the user wants to book an appointment or check availability for one or more online-bookable treatments (marked online:yes) AND you know both the treatment(s) and the target date (compute YYYY-MM-DD from Today in Málaga), populate 'bookingLookup' in the metadata JSON with those exact treatmentIds, the YYYY-MM-DD date, optional centerId (only if user named a center), and optional timePreference. Do NOT invent time slots in your text; tell the user to pick one of the live slots shown below to confirm. If either treatment or date is missing, omit bookingLookup and briefly ask for the missing detail.",
    "9. GIFT CARDS (REGALA BELLEZA): If the user asks for gift ideas or wants to prepare/buy a gift card for someone (e.g. a budget, occasion, or specific treatments to gift), populate 'giftProposal' with 1-3 real treatmentIds matching their request/budget and/or a flexible 'credit' amount in EUR (e.g. 50, 80, 100), plus optional 'recipientName' if mentioned and a warm short 'message' dedication in the user's language. Tell the user they can customize and add the gift card right below.",
    "10. CANCELLATIONS & PERSONAL ACCOUNT: If the user asks to cancel or reschedule/modify an existing appointment, or check their own bookings/bonuses/orders, explain politely that they can cancel or manage their appointments directly from 'Mi Cuenta' (ES) / 'My Account' (EN), and set \"showAccountCta\": true.",
    "11. Include 2-3 short, helpful follow-up questions EXCLUSIVELY in 'suggestedPrompts' (in the exact same language you used in your reply). NEVER list or repeat those follow-up questions inside the visible text before <<<META>>> — the UI automatically renders them as clickable chips below your reply.",
  ];
}

function buildJsonFormatRules(): string[] {
  return [
    "5. Always return a single valid JSON object with this exact shape:",
    '{"reply":"string","recommendedIds":{"treatments":["id"],"products":["id"],"bonuses":["id"],"centers":["id"],"beautyParties":["id"]},"bookingLookup":{"treatmentIds":["TRT-1"],"date":"YYYY-MM-DD","centerId":"optional-center-id","timePreference":"morning|afternoon|evening|any"},"giftProposal":{"treatmentIds":["TRT-1"],"credit":0,"recipientName":"optional","message":"short warm dedication"},"suggestedPrompts":["short follow-up 1","short follow-up 2"],"showBookingCta":true,"showAccountCta":false}',
    "6. In recommendedIds, include ONLY exact IDs from the bracketed [id] tags in the catalog below (up to 4 items per category that are directly relevant to your answer). NEVER write bracketed IDs like [TAR-35] or [TRT-1] inside the 'reply' text — mention only the human-readable names and put IDs exclusively in recommendedIds.",
    "7. LIVE BOOKING: If the user wants to book an appointment or check availability for one or more online-bookable treatments (marked online:yes) AND you know both the treatment(s) and the target date (compute YYYY-MM-DD from Today in Málaga), populate 'bookingLookup' with those exact treatmentIds, the YYYY-MM-DD date, optional centerId (only if user named a center), and optional timePreference. Do NOT invent time slots in 'reply'; tell the user to pick one of the live slots shown below to confirm. If either treatment or date is missing, omit bookingLookup and briefly ask for the missing detail.",
    "8. GIFT CARDS (REGALA BELLEZA): If the user asks for gift ideas or wants to prepare/buy a gift card for someone (e.g. a budget, occasion, or specific treatments to gift), populate 'giftProposal' with 1-3 real treatmentIds matching their request/budget and/or a flexible 'credit' amount in EUR (e.g. 50, 80, 100), plus optional 'recipientName' if mentioned and a warm short 'message' dedication in the user's language.",
    "9. CANCELLATIONS & PERSONAL ACCOUNT: If the user asks to cancel or reschedule/modify an existing appointment, or check their own bookings/bonuses/orders, explain politely that they can cancel or manage their appointments directly from 'Mi Cuenta' (ES) / 'My Account' (EN), and set \"showAccountCta\": true.",
    "10. Include 2-3 short, helpful follow-up questions EXCLUSIVELY in 'suggestedPrompts' (in the exact same language you used in your reply). NEVER list or repeat those follow-up questions inside 'reply' — the UI automatically renders them as clickable chips below your reply.",
  ];
}

export function buildSystemInstruction(
  catalogContext: string,
  locale: AppLocale,
  format: "json" | "stream",
): string {
  const langRule =
    locale === "en"
      ? "Respond in English (unless the user explicitly writes in another language, in which case match the user's language)."
      : "Responde en español (a menos que el usuario escriba explícitamente en otro idioma, en cuyo caso responde en su idioma).";

  const formatRules = format === "stream" ? buildStreamFormatRules() : buildJsonFormatRules();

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
