import type { Locale } from "@in-and-out/customer-ui/desktop/i18n";
import {
  getAccountBasePath,
  getBookingHref,
} from "@in-and-out/customer-ui/desktop/treatmentHelpers";
import { AiAppleIcon } from "@in-and-out/ui";
import { For, Show, type Accessor } from "solid-js";
import { AiBookingCard } from "../AiBookingCard";
import { AiGiftCard } from "../AiGiftCard";
import type { AiChatCard, AiChatMessage } from "../aiChatTypes";
import type { PendingAiBooking } from "../aiOAuthResume";
import { AiCardsCarousel } from "./AiCardsCarousel";
import { AiFormattedReply } from "./AiFormattedReply";

export interface AiConversationThreadProps {
  messages: Accessor<AiChatMessage[]>;
  apiBaseUrl: string;
  locale: Locale;
  isEn: boolean;
  sending: boolean;
  addedIds: Accessor<Record<string, boolean>>;
  onNavigate: (href: string) => void;
  onAddToCart: (card: AiChatCard) => void;
  onSelectPrompt: (prompt: string) => void;
  onRetry: (messageId: string) => void;
  onPrepareOAuthResume: (pending: PendingAiBooking) => void;
}

function AiMessageBubble(props: {
  message: AiChatMessage;
  isEn: boolean;
  canRetry: boolean;
  onRetry: () => void;
}) {
  return (
    <Show
      when={props.message.role === "user"}
      fallback={
        <div class="w-full max-w-[66ch]">
          <div class="mb-2 flex items-center gap-2">
            <span class="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-[#56ab29]/25 bg-white/85 shadow-2xs">
              <AiAppleIcon class="h-4 w-4" />
            </span>
            <span class="text-[11px] font-semibold tracking-[0.14em] text-[#2d6912] uppercase">
              In&amp;Out Concierge
            </span>
          </div>

          <Show
            when={!props.message.error}
            fallback={
              <div class="rounded-2xl border border-rose-500/30 bg-rose-50/92 px-4 py-3 text-sm leading-relaxed text-rose-900 shadow-xs backdrop-blur-sm">
                <p class="whitespace-pre-wrap">{props.message.content}</p>
                <Show when={props.canRetry}>
                  <div class="mt-3">
                    <button
                      type="button"
                      onClick={() => props.onRetry()}
                      class="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-rose-600/30 bg-white/90 px-3.5 py-1.5 text-xs font-semibold text-rose-800 transition-colors hover:border-rose-600 hover:bg-rose-600 hover:text-white"
                    >
                      <svg
                        class="h-3.5 w-3.5"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="2"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M21 12a9 9 0 1 1-2.64-6.36" />
                        <path d="M21 3v6h-6" />
                      </svg>
                      <span>{props.isEn ? "Try again" : "Reintentar"}</span>
                    </button>
                  </div>
                </Show>
              </div>
            }
          >
            <div class="rounded-2xl border border-[#1c2e16]/10 border-l-[3px] border-l-[#56ab29] bg-white/82 px-4 py-3.5 text-[15.5px] shadow-xs backdrop-blur-md sm:px-5 sm:text-[16px]">
              <AiFormattedReply text={props.message.content} />
              <Show when={props.message.streaming}>
                <span
                  aria-hidden="true"
                  class="mt-1 inline-block h-4 w-1.5 animate-pulse rounded-xs bg-[#56ab29] align-middle"
                />
              </Show>
            </div>
          </Show>
        </div>
      }
    >
      <div class="max-w-[86%] rounded-2xl rounded-br-sm bg-gradient-to-br from-[#5cb82c] to-[#3f821c] px-4 py-3 text-[15px] leading-snug font-medium whitespace-pre-wrap text-white shadow-[0_8px_22px_rgba(63,130,28,0.24)] ring-1 ring-[#2d6912]/20 sm:max-w-[78%]">
        {props.message.content}
      </div>
    </Show>
  );
}

function AiSuggestedPromptsRow(props: {
  prompts: string[];
  hasCards: boolean;
  onSelectPrompt: (prompt: string) => void;
}) {
  const baseDelay = () => (props.hasCards ? 180 : 80);

  return (
    <div class="mt-4 flex flex-wrap gap-2 pl-4 sm:pl-5">
      <For each={props.prompts}>
        {(prompt, promptIdx) => (
          <button
            type="button"
            onClick={() => props.onSelectPrompt(prompt)}
            class="ai-stagger-item group inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#1c2e16]/12 bg-white/80 px-3.5 py-2 text-xs font-medium text-[#142010] shadow-2xs backdrop-blur-md transition-all hover:border-[#56ab29]/60 hover:bg-white hover:shadow-xs"
            style={{ "animation-delay": `${baseDelay() + promptIdx() * 75}ms` }}
          >
            <span class="text-[#2d6912] transition-transform group-hover:translate-x-0.5">↳</span>
            <span>{prompt}</span>
          </button>
        )}
      </For>
    </div>
  );
}

function AiMessageCtas(props: {
  message: AiChatMessage;
  locale: Locale;
  isEn: boolean;
  onNavigate: (href: string) => void;
}) {
  const showBookingButton = () =>
    Boolean(props.message.showBookingCta) &&
    !props.message.bookingProposal &&
    !props.message.cards?.some((card) => card.bookingHref);

  return (
    <>
      <Show when={props.message.showAccountCta}>
        <div class="ai-stagger-item mt-4 pl-4 sm:pl-5" style={{ "animation-delay": "90ms" }}>
          <button
            type="button"
            onClick={() => props.onNavigate(getAccountBasePath(props.locale))}
            class="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#56ab29]/35 bg-white/85 px-4 py-2.5 text-xs font-semibold text-[#2d6912] shadow-xs backdrop-blur-md transition-all hover:border-[#56ab29] hover:bg-white hover:shadow-sm"
          >
            <span>{props.isEn ? "Go to My Account" : "Ir a Mi Cuenta"}</span>
            <span>→</span>
          </button>
        </div>
      </Show>

      <Show when={showBookingButton()}>
        <div class="ai-stagger-item mt-4 pl-4 sm:pl-5" style={{ "animation-delay": "90ms" }}>
          <button
            type="button"
            onClick={() => props.onNavigate(getBookingHref(props.locale))}
            class="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-gradient-to-r from-[#56ab29] to-[#469120] px-4 py-2.5 text-xs font-semibold text-white shadow-[0_6px_18px_rgba(86,171,41,0.25)] transition-all hover:brightness-110"
          >
            <span>{props.isEn ? "Book an appointment" : "Pedir cita online"}</span>
            <span>→</span>
          </button>
        </div>
      </Show>
    </>
  );
}

function AiAssistantAttachments(props: {
  message: AiChatMessage;
  isLatest: boolean;
  sending: boolean;
  apiBaseUrl: string;
  locale: Locale;
  isEn: boolean;
  addedIds: Accessor<Record<string, boolean>>;
  onNavigate: (href: string) => void;
  onAddToCart: (card: AiChatCard) => void;
  onSelectPrompt: (prompt: string) => void;
  onPrepareOAuthResume: (pending: PendingAiBooking) => void;
}) {
  const showFollowUps = () =>
    props.isLatest &&
    !props.sending &&
    Boolean(props.message.suggestedPrompts && props.message.suggestedPrompts.length > 0);

  return (
    <>
      <Show when={props.message.cards && props.message.cards.length > 0}>
        <AiCardsCarousel
          cards={props.message.cards!}
          apiBaseUrl={props.apiBaseUrl}
          locale={props.locale}
          isEn={props.isEn}
          addedIds={props.addedIds}
          onNavigate={(href) => props.onNavigate(href)}
          onAddToCart={(card) => props.onAddToCart(card)}
        />
      </Show>

      <Show when={props.message.giftProposal}>
        {(gift) => (
          <div class="ai-stagger-item w-full pl-0 sm:pl-5" style={{ "animation-delay": "70ms" }}>
            <AiGiftCard proposal={gift()} onNavigate={(href) => props.onNavigate(href)} />
          </div>
        )}
      </Show>

      <Show when={props.message.bookingProposal}>
        {(proposal) => (
          <div class="ai-stagger-item w-full" style={{ "animation-delay": "60ms" }}>
            <AiBookingCard
              proposal={proposal()}
              onNavigate={(href) => props.onNavigate(href)}
              onPrepareOAuthResume={(pending) => props.onPrepareOAuthResume(pending)}
            />
          </div>
        )}
      </Show>

      <AiMessageCtas
        message={props.message}
        locale={props.locale}
        isEn={props.isEn}
        onNavigate={(href) => props.onNavigate(href)}
      />

      <Show when={showFollowUps()}>
        <AiSuggestedPromptsRow
          prompts={props.message.suggestedPrompts!}
          hasCards={(props.message.cards?.length ?? 0) > 0}
          onSelectPrompt={(prompt) => props.onSelectPrompt(prompt)}
        />
      </Show>
    </>
  );
}

function AiThinkingIndicator(props: { isEn: boolean }) {
  return (
    <div class="flex items-center gap-2.5 py-1">
      <span class="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-[#56ab29]/25 bg-white/85 shadow-2xs">
        <AiAppleIcon motion="thinking" class="h-4 w-4" />
      </span>
      <div class="inline-flex items-center gap-2 text-xs font-medium text-[#283823]">
        <span class="flex gap-1">
          <span class="h-1.5 w-1.5 animate-bounce rounded-full bg-[#56ab29] [animation-delay:0ms]" />
          <span class="h-1.5 w-1.5 animate-bounce rounded-full bg-[#56ab29] [animation-delay:150ms]" />
          <span class="h-1.5 w-1.5 animate-bounce rounded-full bg-[#56ab29] [animation-delay:300ms]" />
        </span>
        <span>{props.isEn ? "Thinking…" : "Pensando…"}</span>
      </div>
    </div>
  );
}

/** Scrollable conversation message list including interactive catalog, gift, and booking cards. */
export function AiConversationThread(props: AiConversationThreadProps) {
  const showThinking = () => {
    const list = props.messages();
    return props.sending && !list[list.length - 1]?.streaming;
  };

  return (
    <div class="flex flex-col gap-7 pb-6 sm:gap-8">
      <For each={props.messages()}>
        {(msg, idx) => (
          <div class={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}>
            <AiMessageBubble
              message={msg}
              isEn={props.isEn}
              canRetry={idx() === props.messages().length - 1 && !props.sending}
              onRetry={() => props.onRetry(msg.id)}
            />
            <Show when={msg.role === "assistant"}>
              <AiAssistantAttachments
                message={msg}
                isLatest={idx() === props.messages().length - 1}
                sending={props.sending}
                apiBaseUrl={props.apiBaseUrl}
                locale={props.locale}
                isEn={props.isEn}
                addedIds={props.addedIds}
                onNavigate={(href) => props.onNavigate(href)}
                onAddToCart={(card) => props.onAddToCart(card)}
                onSelectPrompt={(prompt) => props.onSelectPrompt(prompt)}
                onPrepareOAuthResume={(pending) => props.onPrepareOAuthResume(pending)}
              />
            </Show>
          </div>
        )}
      </For>

      <Show when={showThinking()}>
        <AiThinkingIndicator isEn={props.isEn} />
      </Show>
    </div>
  );
}
