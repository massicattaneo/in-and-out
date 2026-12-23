import {
  llmMetaOnlySchema,
  llmOutputSchema,
  type LlmMetaOutput,
  type LlmStructuredOutput,
} from "./contracts.js";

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

function normalizeRecommendedIds(
  recommendedIds: LlmMetaOutput["recommendedIds"],
): LlmMetaOutput["recommendedIds"] {
  if (!recommendedIds) return undefined;
  return {
    treatments: recommendedIds.treatments.slice(0, 4),
    products: recommendedIds.products.slice(0, 4),
    bonuses: recommendedIds.bonuses.slice(0, 4),
    centers: recommendedIds.centers.slice(0, 3),
    beautyParties: recommendedIds.beautyParties.slice(0, 2),
  };
}

function normalizeBookingLookup(
  bookingLookup: LlmMetaOutput["bookingLookup"],
): LlmMetaOutput["bookingLookup"] {
  if (!bookingLookup) return undefined;
  return {
    treatmentIds: bookingLookup.treatmentIds.slice(0, 4),
    date: bookingLookup.date ?? undefined,
    centerId: bookingLookup.centerId ?? undefined,
    timePreference: bookingLookup.timePreference ?? undefined,
  };
}

function normalizeGiftProposalInput(
  giftProposal: LlmMetaOutput["giftProposal"],
): LlmMetaOutput["giftProposal"] {
  if (!giftProposal) return undefined;
  return {
    treatmentIds: giftProposal.treatmentIds.slice(0, 6),
    credit: giftProposal.credit ?? 0,
    recipientName: giftProposal.recipientName ?? undefined,
    message: giftProposal.message ?? undefined,
  };
}

function normalizeLlmMeta(meta: LlmMetaOutput): LlmMetaOutput {
  return {
    recommendedIds: normalizeRecommendedIds(meta.recommendedIds),
    bookingLookup: normalizeBookingLookup(meta.bookingLookup),
    giftProposal: normalizeGiftProposalInput(meta.giftProposal),
    suggestedPrompts: meta.suggestedPrompts.slice(0, 3).map((s) => s.slice(0, 120)),
    showBookingCta: Boolean(meta.showBookingCta),
    showAccountCta: Boolean(meta.showAccountCta),
  };
}

function extractJsonObjectSlice(cleaned: string): string {
  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return cleaned.slice(firstBrace, lastBrace + 1);
  }
  return cleaned;
}

export function parseLlmJson(rawText: string): LlmStructuredOutput {
  const cleaned = stripMarkdownFences(rawText);
  try {
    const parsed: unknown = JSON.parse(cleaned);
    const validated = llmOutputSchema.safeParse(parsed);
    if (validated.success) {
      return {
        reply: validated.data.reply,
        ...normalizeLlmMeta(validated.data),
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

export function parseLlmMetaOnly(rawMeta: string): LlmMetaOutput {
  const cleaned = stripMarkdownFences(rawMeta);
  const jsonCandidate = extractJsonObjectSlice(cleaned);
  try {
    const parsed: unknown = JSON.parse(jsonCandidate);
    const validated = llmMetaOnlySchema.safeParse(parsed);
    if (validated.success) {
      return normalizeLlmMeta(validated.data);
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
