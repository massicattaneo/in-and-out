import { useCart } from "@in-and-out/customer-ui/desktop/cartStore";
import { useLocale } from "@in-and-out/customer-ui/desktop/i18n";
import { BotanicalSageBackdrop } from "@in-and-out/customer-ui/desktop/PageHeroBanner";
import { useLocaleSwitch } from "@in-and-out/customer-ui/desktop/useLocaleSwitch";
import { useLocation, useNavigate } from "@solidjs/router";
import { createEffect, createSignal, Show, type Accessor, type Setter } from "solid-js";
import { resolveAiCardPhoto, type AiChatCard, type AiChatMessage } from "./aiChatTypes";
import { saveAiOAuthResume } from "./aiOAuthResume";
import { createAiChatSender } from "./createAiChatSender";
import {
  buildOverlayBackdropStyle,
  buildOverlayContentStyle,
  createOverlayPortalMotion,
} from "./createOverlayPortalMotion";
import { AiChatComposer } from "./overlay/AiChatComposer";
import { AiConversationThread } from "./overlay/AiConversationThread";
import { AiOverlayHeader } from "./overlay/AiOverlayHeader";
import { AiQuotaLimitModal } from "./overlay/AiQuotaLimitModal";
import { AiWelcomeState } from "./overlay/AiWelcomeState";

export type { AiChatCard, AiChatMessage };

export interface AiModeOverlayProps {
  open: boolean;
  apiBaseUrl: string;
  messages: Accessor<AiChatMessage[]>;
  setMessages: Setter<AiChatMessage[]>;
  onClose: () => void;
  onExited: () => void;
  onQuotaExceeded?: (disabledUntil?: string) => void;
  onAiDisabled?: () => void;
  quotaModalOpen?: boolean;
  quotaLimitUntil?: string | null;
  onDismissQuotaModal?: () => void;
}

function buildCartItemFromAiCard(card: AiChatCard, apiBaseUrl: string) {
  if (!card.cartItem) return null;
  return {
    id: card.cartItem.id,
    kind: card.cartItem.kind,
    title: card.cartItem.title,
    subtitle: card.cartItem.subtitle,
    price: card.cartItem.price,
    image: resolveAiCardPhoto(card.cartItem.photo, apiBaseUrl) ?? "",
  };
}

function scheduleAddedBadgeClear(setAddedIds: Setter<Record<string, boolean>>, key: string): void {
  if (typeof window === "undefined") return;
  window.setTimeout(() => {
    setAddedIds((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }, 1800);
}

/** Client-only full-screen AI Mode concierge overlay for `apps/web`. */
export function AiModeOverlay(props: AiModeOverlayProps) {
  const { locale } = useLocale();
  const switchLocale = useLocaleSwitch();
  const cart = useCart();
  const navigate = useNavigate();
  const location = useLocation();

  const [addedIds, setAddedIds] = createSignal<Record<string, boolean>>({});
  let scrollRef: HTMLDivElement | undefined;
  let inputRef: HTMLTextAreaElement | undefined;

  const isEn = () => locale() === "en";
  const hasMessages = () => props.messages().length > 0;

  const motion = createOverlayPortalMotion({
    isOpen: () => props.open,
    pathname: () => location.pathname,
    onClose: () => props.onClose(),
    onExited: () => props.onExited(),
    onEntered: () => inputRef?.focus({ preventScroll: true }),
  });

  const sender = createAiChatSender({
    apiBaseUrl: () => props.apiBaseUrl,
    locale,
    pathname: () => location.pathname,
    messages: () => props.messages(),
    setMessages: ((value) => props.setMessages(value)) as Setter<AiChatMessage[]>,
    onAfterSend: () => inputRef?.focus({ preventScroll: true }),
    onQuotaExceeded: (disabledUntil) => props.onQuotaExceeded?.(disabledUntil),
    onAiDisabled: () => props.onAiDisabled?.(),
  });

  const scrollToBottom = () => {
    if (typeof requestAnimationFrame === "undefined") return;
    requestAnimationFrame(() => {
      if (scrollRef) {
        scrollRef.scrollTop = scrollRef.scrollHeight;
      }
    });
  };

  createEffect(() => {
    props.messages();
    sender.sending();
    scrollToBottom();
  });

  const handleLocaleSwitch = (nextLocale: "es" | "en") => {
    if (locale() === nextLocale) return;
    motion.markLocaleNavigation();
    switchLocale(nextLocale);
  };

  const navigateAndClose = (href: string) => {
    props.onClose();
    if (href.includes("#")) {
      if (typeof window !== "undefined") {
        window.location.assign(href);
      }
      return;
    }
    navigate(href);
  };

  const handleAddCardToCart = (card: AiChatCard) => {
    const item = buildCartItemFromAiCard(card, props.apiBaseUrl);
    if (!item) return;
    cart.addItem(item);
    const key = `${card.kind}:${card.id}`;
    setAddedIds((prev) => ({ ...prev, [key]: true }));
    scheduleAddedBadgeClear(setAddedIds, key);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="In&Out AI Mode"
      class={`fixed inset-0 z-50 flex flex-col bg-[#ebf4e7] text-[#142010] ${
        motion.entered() ? "pointer-events-auto" : "pointer-events-none"
      }`}
      style={buildOverlayBackdropStyle({
        entered: motion.entered(),
        reducedMotion: motion.reducedMotion(),
        origin: motion.portalOrigin(),
      })}
    >
      <div
        class="relative flex min-h-0 flex-1 flex-col"
        style={buildOverlayContentStyle({
          entered: motion.entered(),
          reducedMotion: motion.reducedMotion(),
        })}
      >
        <AiOverlayHeader
          locale={locale()}
          isEn={isEn()}
          hasMessages={hasMessages()}
          onSwitchLocale={handleLocaleSwitch}
          onResetMessages={() => props.setMessages([])}
          onClose={() => props.onClose()}
        />

        <div class="relative flex min-h-0 flex-1 flex-col overflow-hidden">
          <BotanicalSageBackdrop foliageClass="max-w-[55%]" />

          <div
            ref={scrollRef}
            class="relative flex-1 overflow-y-auto overscroll-y-contain px-2 py-4 sm:px-6 sm:py-6"
          >
            <div class="mx-auto flex min-h-full max-w-3xl flex-col">
              <Show
                when={hasMessages()}
                fallback={
                  <AiWelcomeState
                    locale={locale()}
                    isEn={isEn()}
                    onSelectPrompt={(prompt) => void sender.sendMessage(prompt)}
                  />
                }
              >
                <AiConversationThread
                  messages={() => props.messages()}
                  apiBaseUrl={props.apiBaseUrl}
                  locale={locale()}
                  isEn={isEn()}
                  sending={sender.sending()}
                  addedIds={addedIds}
                  onNavigate={navigateAndClose}
                  onAddToCart={handleAddCardToCart}
                  onSelectPrompt={(prompt) => void sender.sendMessage(prompt)}
                  onRetry={(messageId) => void sender.retryMessage(messageId)}
                  onPrepareOAuthResume={(pending) => saveAiOAuthResume(props.messages(), pending)}
                />
              </Show>
            </div>
          </div>

          <AiChatComposer
            isEn={isEn()}
            input={sender.input()}
            sending={sender.sending() || Boolean(props.quotaModalOpen)}
            onInput={sender.setInput}
            onKeyDown={sender.handleKeyDown}
            onSubmit={() => void sender.sendMessage()}
            onInputRef={(el) => {
              inputRef = el;
            }}
          />
        </div>

        <AiQuotaLimitModal
          open={Boolean(props.quotaModalOpen)}
          locale={locale()}
          disabledUntil={props.quotaLimitUntil}
          onAcknowledge={() => (props.onDismissQuotaModal ?? props.onClose)()}
        />
      </div>
    </div>
  );
}
