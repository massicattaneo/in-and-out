import type {
  PendingAppointmentFeedback,
  PublicReview,
  SubmitReviewInput,
} from "@in-and-out/domain";
import { createEffect, createSignal, onCleanup } from "solid-js";
import { isServer } from "solid-js/web";
import { useCustomerPlatform } from "../CustomerHomePage";
import { useAuth } from "./authStore";
import { ReviewComposerModal } from "./ReviewComposerModal";

export const FEEDBACK_DISMISSED_STORAGE_KEY = "inandout.feedback_dismissed_bookings_v1";

export interface AppointmentFeedbackModalProps {
  /** Controls whether automatic post-appointment feedback checks are enabled (defaults to true). */
  enabled?: boolean;
  /** Defers displaying the feedback modal while the first-access welcome modal is open. */
  blockedByWelcome?: boolean;
  /** Optional test/override fetcher for pending appointment feedback. */
  fetchPendingFeedback?: () => Promise<PendingAppointmentFeedback | null>;
  /** Optional test/override submitter for appointment feedback. */
  submitFeedback?: (input: SubmitReviewInput) => Promise<PublicReview>;
  /** Optional test/override dismissal callback. */
  dismissFeedback?: (bookingId: string) => Promise<{ ok: true }>;
}

function readHandledBookingIds(): Set<string> {
  if (isServer || typeof window === "undefined") return new Set();
  try {
    const raw = window.localStorage.getItem(FEEDBACK_DISMISSED_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((item): item is string => typeof item === "string"));
  } catch {
    return new Set();
  }
}

function persistHandledBookingId(bookingId: string) {
  if (isServer || typeof window === "undefined") return;
  try {
    const next = readHandledBookingIds();
    next.add(bookingId);
    const trimmed = [...next].slice(-50);
    window.localStorage.setItem(FEEDBACK_DISMISSED_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota or restricted browsing mode errors.
  }
}

/** Prompts logged-in customers for optional rating & comment after a completed appointment. */
export function AppointmentFeedbackModal(props: AppointmentFeedbackModalProps) {
  const auth = useAuth();
  const platform = useCustomerPlatform();

  const [pending, setPending] = createSignal<PendingAppointmentFeedback | null>(null);
  let checkedForUserKey = "";

  const handleSkip = () => {
    const current = pending();
    if (!current) return;
    persistHandledBookingId(current.bookingId);
    setPending(null);

    if (props.dismissFeedback) {
      void props.dismissFeedback(current.bookingId).catch(() => {});
      return;
    }
    const dismissMutate = platform().apiClient?.reviews?.dismissFeedback?.mutate;
    if (typeof dismissMutate === "function") {
      void dismissMutate({ bookingId: current.bookingId }).catch(() => {});
    }
  };

  createEffect(() => {
    if (isServer) return;
    if (props.enabled === false || props.blockedByWelcome) return;

    const isAuthed = auth.authenticated();
    const user = auth.user();
    if (!isAuthed || !user || !user.emailVerified) {
      checkedForUserKey = "";
      return;
    }

    const fetchFn =
      props.fetchPendingFeedback ?? platform().apiClient?.reviews?.pendingFeedback?.query;
    if (typeof fetchFn !== "function") return;

    const userKey = user.id;
    if (checkedForUserKey === userKey) return;
    checkedForUserKey = userKey;

    let cancelled = false;
    void fetchFn()
      .then((result) => {
        if (cancelled || !result) return;
        if (readHandledBookingIds().has(result.bookingId)) return;
        setPending(result);
      })
      .catch(() => {
        // Silently ignore background feedback prompt fetch failures.
      });

    onCleanup(() => {
      cancelled = true;
    });
  });

  return (
    <ReviewComposerModal
      open={Boolean(pending())}
      onClose={() => setPending(null)}
      onSkip={handleSkip}
      appointmentSummary={pending()}
      bookingId={pending()?.bookingId}
      submitFeedback={props.submitFeedback}
      onSubmitted={() => {
        const current = pending();
        if (current) {
          persistHandledBookingId(current.bookingId);
        }
      }}
    />
  );
}
