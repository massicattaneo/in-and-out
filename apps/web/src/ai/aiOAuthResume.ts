import type { AiChatMessage } from "./AiModeOverlay";

const RESUME_KEY = "inout_ai_oauth_resume_v1";
const PENDING_BOOKING_KEY = "inout_ai_oauth_pending_booking_v1";
const TTL_MS = 10 * 60 * 1000;

export interface PendingAiBooking {
  date: string;
  centerId: string;
  slotStart: number;
  treatmentIds: string[];
}

interface StoredResumePayload {
  messages: AiChatMessage[];
  pendingBooking?: PendingAiBooking;
  savedAt: number;
}

interface StoredPendingBooking extends PendingAiBooking {
  savedAt: number;
}

/** Saves the current AI chat + optional pending booking before a full-page OAuth redirect. */
export function saveAiOAuthResume(
  messages: readonly AiChatMessage[],
  pendingBooking?: PendingAiBooking,
): void {
  if (typeof window === "undefined") return;
  try {
    const payload: StoredResumePayload = {
      messages: messages.slice(-24).map((m) => ({ ...m, streaming: false })),
      pendingBooking,
      savedAt: Date.now(),
    };
    window.sessionStorage.setItem(RESUME_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota or private-mode errors.
  }
}

/** Clears any staged OAuth resume data (called on inline auth completion or modal cancel). */
export function clearAiOAuthResume(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(RESUME_KEY);
    window.sessionStorage.removeItem(PENDING_BOOKING_KEY);
  } catch {
    // Ignore storage errors.
  }
}

/**
 * One-shot consumer called when `apps/web` mounts after an OAuth redirect.
 * Restores messages and stages any pending booking for `AiBookingCard` to finish once auth resolves.
 */
export function consumeAiOAuthResumeForApp(): { messages: AiChatMessage[] } | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(RESUME_KEY);
    if (!raw) return null;
    window.sessionStorage.removeItem(RESUME_KEY);

    const parsed = JSON.parse(raw) as Partial<StoredResumePayload>;
    if (!parsed || typeof parsed.savedAt !== "number" || Date.now() - parsed.savedAt > TTL_MS) {
      return null;
    }

    if (parsed.pendingBooking) {
      const staged: StoredPendingBooking = {
        ...parsed.pendingBooking,
        savedAt: parsed.savedAt,
      };
      window.sessionStorage.setItem(PENDING_BOOKING_KEY, JSON.stringify(staged));
    }

    return {
      messages: Array.isArray(parsed.messages) ? parsed.messages : [],
    };
  } catch {
    return null;
  }
}

function isValidStoredPendingBooking(
  parsed: Partial<StoredPendingBooking> | null | undefined,
): parsed is StoredPendingBooking {
  return Boolean(
    parsed &&
    typeof parsed.savedAt === "number" &&
    Date.now() - parsed.savedAt <= TTL_MS &&
    typeof parsed.date === "string" &&
    typeof parsed.centerId === "string" &&
    typeof parsed.slotStart === "number" &&
    Array.isArray(parsed.treatmentIds),
  );
}

function hasMatchingTreatments(stored: readonly string[], expected: readonly string[]): boolean {
  return stored.length === expected.length && stored.every((id, index) => id === expected[index]);
}

/** One-shot consumer called by `AiBookingCard` once `auth.authenticated()` becomes true after OAuth return. */
export function consumePendingAiBooking(
  date: string,
  treatmentIds: readonly string[],
): PendingAiBooking | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(PENDING_BOOKING_KEY);
    if (!raw) return null;

    const parsed = JSON.parse(raw) as Partial<StoredPendingBooking> | null;
    if (!isValidStoredPendingBooking(parsed)) {
      window.sessionStorage.removeItem(PENDING_BOOKING_KEY);
      return null;
    }

    if (parsed.date !== date || !hasMatchingTreatments(parsed.treatmentIds, treatmentIds)) {
      return null;
    }

    window.sessionStorage.removeItem(PENDING_BOOKING_KEY);
    return {
      date: parsed.date,
      centerId: parsed.centerId,
      slotStart: parsed.slotStart,
      treatmentIds: parsed.treatmentIds,
    };
  } catch {
    return null;
  }
}
