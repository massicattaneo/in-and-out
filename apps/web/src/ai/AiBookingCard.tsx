import { AuthModal } from "@in-and-out/customer-ui/desktop/AuthModal";
import { formatEuroPrice } from "@in-and-out/customer-ui/desktop/treatmentHelpers";
import { Show } from "solid-js";
import { Portal } from "solid-js/web";
import { clearAiOAuthResume, type PendingAiBooking } from "./aiOAuthResume";
import {
  AiBookingCardHeader,
  AiBookingCenterTabs,
  AiBookingConfirmationBar,
  AiBookingSlotsPanel,
} from "./bookingCard/AiBookingAvailabilitySections";
import { AiBookingConfirmedView } from "./bookingCard/AiBookingConfirmedView";
import {
  formatReadableDate,
  type AiBookingProposal,
  type AiBookingProposalCenter,
  type AiBookingProposalSlot,
} from "./bookingCard/aiBookingSchedule";
import { createAiBookingState } from "./bookingCard/createAiBookingState";

export type { AiBookingProposal, AiBookingProposalCenter, AiBookingProposalSlot };

export interface AiBookingCardProps {
  proposal: AiBookingProposal;
  onNavigate: (href: string) => void;
  onPrepareOAuthResume?: (pending: PendingAiBooking) => void;
}

/** Interactive live availability & in-chat booking confirmation card for AI Mode. */
export function AiBookingCard(props: AiBookingCardProps) {
  const state = createAiBookingState({
    initialProposal: () => props.proposal,
    onPrepareOAuthResume: (pending) => props.onPrepareOAuthResume?.(pending),
  });

  const redirectTarget = () =>
    typeof window !== "undefined" ? `${window.location.pathname}${window.location.search}` : "/es";

  const authModalSummary = () => {
    const slot = state.selectedSlot();
    const center = state.activeCenter();
    if (!slot || !center) return null;
    return {
      treatmentsLabel: state.treatmentsSummary(),
      centerLabel: center.centerLabel,
      dateTimeLabel: `${formatReadableDate(state.proposal().date, state.locale())} · ${slot.timeLabel}`,
      priceLabel: formatEuroPrice(state.proposal().totalPrice),
    };
  };

  return (
    <div class="mt-3 w-full overflow-hidden rounded-2xl border border-[#1c2e16]/12 bg-white/94 text-[#142010] shadow-[0_12px_30px_rgba(20,32,16,0.1)] backdrop-blur-md">
      <Show
        when={!state.confirmed()}
        fallback={
          <AiBookingConfirmedView
            confirmed={state.confirmed()!}
            date={state.proposal().date}
            locale={state.locale()}
            onNavigate={(href) => props.onNavigate(href)}
          />
        }
      >
        <AiBookingCardHeader
          treatmentsSummary={state.treatmentsSummary()}
          totalDurationMinutes={state.proposal().totalDurationMinutes}
          totalPrice={state.proposal().totalPrice}
          date={state.proposal().date}
          todayStr={state.todayStr}
          loadingDate={state.loadingDate()}
          locale={state.locale()}
          onChangeDate={(targetDate) => void state.loadAvailabilityForDate(targetDate)}
        />

        <AiBookingCenterTabs
          centers={state.proposal().centers}
          activeCenterId={state.activeCenter()?.centerId}
          onSelectCenter={(centerId) => state.selectCenter(centerId)}
        />

        <div class="p-4">
          <AiBookingSlotsPanel
            loadingDate={state.loadingDate()}
            bookingOnlineEnabled={state.proposal().bookingOnlineEnabled}
            activeCenter={state.activeCenter()}
            selectedSlot={state.selectedSlot()}
            timePreference={state.proposal().timePreference}
            date={state.proposal().date}
            locale={state.locale()}
            onSelectSlot={(slot) => state.selectSlot(slot)}
            onCheckNextDay={(nextDate) => void state.loadAvailabilityForDate(nextDate)}
          />

          <Show when={state.errorMsg()}>
            {(msg) => (
              <p class="mt-3 rounded-xl border border-rose-500/30 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                {msg()}
              </p>
            )}
          </Show>

          <Show when={state.selectedSlot() && state.activeCenter()}>
            <AiBookingConfirmationBar
              centerLabel={state.activeCenter()!.centerLabel}
              date={state.proposal().date}
              slot={state.selectedSlot()!}
              treatmentsSummary={state.treatmentsSummary()}
              totalPrice={state.proposal().totalPrice}
              confirming={state.confirming()}
              authenticated={state.auth.authenticated()}
              locale={state.locale()}
              onConfirm={state.handleConfirmClick}
            />
          </Show>
        </div>
      </Show>

      {/* Inline AuthModal mounted via Portal so transform/overflow ancestors never clip it */}
      <Show when={state.authModalOpen()}>
        <Portal>
          <div class="relative z-[70]">
            <AuthModal
              open={state.authModalOpen()}
              onClose={() => {
                clearAiOAuthResume();
                state.setAuthModalOpen(false);
              }}
              onAuthenticated={() => {
                clearAiOAuthResume();
                state.setAuthModalOpen(false);
                void state.executeBooking();
              }}
              redirectTarget={redirectTarget()}
              summary={authModalSummary()}
            />
          </div>
        </Portal>
      </Show>
    </div>
  );
}
