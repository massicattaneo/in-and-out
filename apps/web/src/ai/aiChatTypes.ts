import { stripTrailingSlashes } from "@in-and-out/domain";
import type { AiBookingProposal } from "./AiBookingCard";
import type { AiGiftProposal } from "./AiGiftCard";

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

export interface AiChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  cards?: AiChatCard[];
  bookingProposal?: AiBookingProposal;
  giftProposal?: AiGiftProposal;
  suggestedPrompts?: string[];
  showBookingCta?: boolean;
  showAccountCta?: boolean;
  streaming?: boolean;
  error?: boolean;
}

const DIRECT_PHOTO_PREFIXES = ["http://", "https://", "/assets/"] as const;
const API_PHOTO_PREFIXES = ["/google/drive/", "/uploads/", "/wp-uploads/"] as const;

export function resolveAiCardPhoto(photo: string | undefined, apiBaseUrl: string): string | null {
  const trimmed = photo?.trim();
  if (!trimmed) return null;
  if (DIRECT_PHOTO_PREFIXES.some((prefix) => trimmed.startsWith(prefix))) {
    return trimmed;
  }
  if (API_PHOTO_PREFIXES.some((prefix) => trimmed.startsWith(prefix))) {
    const base = stripTrailingSlashes(apiBaseUrl.trim());
    return base ? `${base}${trimmed}` : trimmed;
  }
  return null;
}
