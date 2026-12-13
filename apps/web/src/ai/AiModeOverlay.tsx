import { useCart } from "@in-and-out/customer-ui/desktop/cartStore";
import { useLocale, type Locale } from "@in-and-out/customer-ui/desktop/i18n";
import {
  formatEuroPrice,
  getAccountBasePath,
  getBookingHref,
} from "@in-and-out/customer-ui/desktop/treatmentHelpers";
import { useLocaleSwitch } from "@in-and-out/customer-ui/desktop/useLocaleSwitch";
import { AiAppleIcon, InOutLogo } from "@in-and-out/ui";
import { useLocation, useNavigate } from "@solidjs/router";
import {
  createEffect,
  createSignal,
  For,
  onCleanup,
  onMount,
  Show,
  type Accessor,
  type Setter,
} from "solid-js";
import { AiBookingCard, type AiBookingProposal } from "./AiBookingCard";
import { saveAiOAuthResume } from "./aiOAuthResume";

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
  suggestedPrompts?: string[];
  showBookingCta?: boolean;
  showAccountCta?: boolean;
  streaming?: boolean;
  error?: boolean;
}

export interface AiModeOverlayProps {
  open: boolean;
  apiBaseUrl: string;
  messages: Accessor<AiChatMessage[]>;
  setMessages: Setter<AiChatMessage[]>;
  onClose: () => void;
  onExited: () => void;
}

const STARTER_PROMPTS: Record<Locale, readonly string[]> = {
  es: [
    "Quiero reservar una cita para mañana",
    "¿Qué tratamiento facial me recomiendas para dar luminosidad?",
    "¿Qué bonos y packs tienen mejor ahorro?",
    "Horarios y direcciones de los centros en Málaga",
  ],
  en: [
    "I'd like to book an appointment for tomorrow",
    "Which facial treatment do you recommend for glowing skin?",
    "What bonus packs offer the best value?",
    "Opening hours and addresses of your centers in Málaga",
  ],
};

function resolveCardPhoto(photo: string | undefined, apiBaseUrl: string): string | null {
  const trimmed = photo?.trim();
  if (!trimmed) return null;
  if (
    trimmed.startsWith("http://") ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("/assets/")
  ) {
    return trimmed;
  }
  if (
    trimmed.startsWith("/google/drive/") ||
    trimmed.startsWith("/uploads/") ||
    trimmed.startsWith("/wp-uploads/")
  ) {
    const base = apiBaseUrl.trim().replace(/\/+$/, "");
    return base ? `${base}${trimmed}` : trimmed;
  }
  return null;
}

function getKindBadge(kind: AiChatCard["kind"], locale: Locale): string {
  if (locale === "en") {
    switch (kind) {
      case "treatment":
        return "Treatment";
      case "product":
        return "Product";
      case "bonus":
        return "Bonus Pack";
      case "center":
        return "Center";
      case "beautyParty":
        return "Beauty Party";
    }
  }
  switch (kind) {
    case "treatment":
      return "Tratamiento";
    case "product":
      return "Producto";
    case "bonus":
      return "Bono";
    case "center":
      return "Centro";
    case "beautyParty":
      return "Beauty Party";
  }
}

function renderInlineBold(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return (
    <For each={parts}>
      {(part) =>
        part.startsWith("**") && part.endsWith("**") && part.length > 4 ? (
          <strong class="font-semibold text-white">{part.slice(2, -2)}</strong>
        ) : (
          part
        )
      }
    </For>
  );
}

function FormattedReply(props: { text: string }) {
  const blocks = () => props.text.split(/\n{2,}/).filter((b) => b.trim().length > 0);
  return (
    <div class="space-y-2.5">
      <For each={blocks()}>
        {(block) => {
          const lines = block
            .split("\n")
            .map((l) => l.trim())
            .filter(Boolean);
          const isList = lines.length > 0 && lines.every((l) => /^[-*•]\s+/.test(l));
          if (isList) {
            return (
              <ul class="space-y-1.5 pl-4">
                <For each={lines}>
                  {(line) => (
                    <li class="list-disc marker:text-[#d3ff00]">
                      {renderInlineBold(line.replace(/^[-*•]\s+/, ""))}
                    </li>
                  )}
                </For>
              </ul>
            );
          }
          return (
            <p class="leading-relaxed">
              <For each={lines}>
                {(line, lineIdx) => (
                  <>
                    <Show when={lineIdx() > 0}>
                      <br />
                    </Show>
                    {renderInlineBold(line)}
                  </>
                )}
              </For>
            </p>
          );
        }}
      </For>
    </div>
  );
}

/** Client-only full-screen AI Mode concierge overlay for `apps/web`. */
export function AiModeOverlay(props: AiModeOverlayProps) {
  const { locale } = useLocale();
  const switchLocale = useLocaleSwitch();
  const cart = useCart();
  const navigate = useNavigate();
  const location = useLocation();

  const [input, setInput] = createSignal("");
  const [sending, setSending] = createSignal(false);
  const [addedIds, setAddedIds] = createSignal<Record<string, boolean>>({});
  const [entered, setEntered] = createSignal(false);
  const [portalOrigin, setPortalOrigin] = createSignal<{ x: string; y: string }>({
    x: "82%",
    y: "2.25rem",
  });
  const [reducedMotion, setReducedMotion] = createSignal(false);

  let scrollRef: HTMLDivElement | undefined;
  let inputRef: HTMLTextAreaElement | undefined;
  let exitTimer: number | undefined;

  const isEn = () => locale() === "en";

  const measureTriggerOrigin = () => {
    const trigger = document.querySelector<HTMLElement>('header button[aria-label="AI Mode"]');
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      setPortalOrigin({
        x: `${Math.round(rect.left + rect.width / 2)}px`,
        y: `${Math.round(rect.top + rect.height / 2)}px`,
      });
    }
  };

  const scrollToBottom = () => {
    requestAnimationFrame(() => {
      if (scrollRef) {
        scrollRef.scrollTop = scrollRef.scrollHeight;
      }
    });
  };

  onMount(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    setReducedMotion(
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false,
    );
    measureTriggerOrigin();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && props.open) {
        props.onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);

    onCleanup(() => {
      if (exitTimer !== undefined) window.clearTimeout(exitTimer);
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    });
  });

  createEffect(() => {
    if (props.open) {
      if (exitTimer !== undefined) {
        window.clearTimeout(exitTimer);
        exitTimer = undefined;
      }
      measureTriggerOrigin();
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setEntered(true);
          inputRef?.focus();
        });
      });
    } else {
      measureTriggerOrigin();
      setEntered(false);
      const durationMs = reducedMotion() ? 60 : 420;
      exitTimer = window.setTimeout(() => {
        props.onExited();
      }, durationMs);
    }
  });

  createEffect(() => {
    // Re-scroll whenever messages or loading state changes.
    props.messages();
    sending();
    scrollToBottom();
  });

  const navigateAndClose = (href: string) => {
    props.onClose();
    if (href.includes("#")) {
      window.location.assign(href);
      return;
    }
    navigate(href);
  };

  const handleAddCardToCart = (card: AiChatCard) => {
    if (!card.cartItem) return;
    const resolvedPhoto = resolveCardPhoto(card.cartItem.photo, props.apiBaseUrl) ?? "";
    cart.addItem({
      id: card.cartItem.id,
      kind: card.cartItem.kind,
      title: card.cartItem.title,
      subtitle: card.cartItem.subtitle,
      price: card.cartItem.price,
      image: resolvedPhoto,
    });
    const key = `${card.kind}:${card.id}`;
    setAddedIds((prev) => ({ ...prev, [key]: true }));
    window.setTimeout(() => {
      setAddedIds((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }, 1800);
  };

  const sendMessage = async (rawText?: string) => {
    const text = (rawText ?? input()).trim();
    if (!text || sending()) return;

    const userMsg: AiChatMessage = {
      id: `u-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      role: "user",
      content: text,
    };

    const nextHistory = [...props.messages(), userMsg];
    props.setMessages(nextHistory);
    setInput("");
    setSending(true);

    const assistantId = `a-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    let assistantInserted = false;

    const upsertAssistant = (updater: (prevMsg: AiChatMessage) => AiChatMessage) => {
      props.setMessages((prev) => {
        if (!assistantInserted) {
          assistantInserted = true;
          const base: AiChatMessage = {
            id: assistantId,
            role: "assistant",
            content: "",
            streaming: true,
          };
          return [...prev, updater(base)];
        }
        return prev.map((m) => (m.id === assistantId ? updater(m) : m));
      });
    };

    try {
      const apiBase = props.apiBaseUrl.trim().replace(/\/+$/, "");
      const endpoint = apiBase ? `${apiBase}/api/ai/chat` : "/api/ai/chat";
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "text/event-stream, application/json",
        },
        credentials: "include",
        body: JSON.stringify({
          locale: locale(),
          currentPath: location.pathname,
          stream: true,
          messages: nextHistory
            .filter((m) => !m.error)
            .slice(-12)
            .map((m) => ({ role: m.role, content: m.content })),
        }),
      });

      const contentType = response.headers.get("content-type") ?? "";
      if (!response.ok) {
        const errData = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(
          errData.error ||
            (isEn()
              ? "Something went wrong. Please try again."
              : "Algo ha salido mal. Inténtalo de nuevo."),
        );
      }

      if (contentType.includes("text/event-stream") && response.body) {
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let currentEvent = "message";

        try {
          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });

            let sepIdx = buffer.indexOf("\n\n");
            while (sepIdx !== -1) {
              const rawBlock = buffer.slice(0, sepIdx);
              buffer = buffer.slice(sepIdx + 2);
              currentEvent = "message";
              let dataStr = "";

              for (const line of rawBlock.split("\n")) {
                if (line.startsWith("event:")) {
                  currentEvent = line.slice(6).trim();
                } else if (line.startsWith("data:")) {
                  dataStr += line.slice(5).trim();
                }
              }

              if (dataStr) {
                const eventPayload = JSON.parse(dataStr) as {
                  text?: string;
                  cards?: AiChatCard[];
                  bookingProposal?: AiBookingProposal;
                  suggestedPrompts?: string[];
                  showBookingCta?: boolean;
                  showAccountCta?: boolean;
                  error?: string;
                };

                if (currentEvent === "delta" && eventPayload.text) {
                  const deltaText = eventPayload.text;
                  upsertAssistant((m) => ({
                    ...m,
                    content: m.content + deltaText,
                    streaming: true,
                  }));
                } else if (currentEvent === "done") {
                  upsertAssistant((m) => ({
                    ...m,
                    streaming: false,
                    cards: Array.isArray(eventPayload.cards) ? eventPayload.cards : [],
                    bookingProposal: eventPayload.bookingProposal,
                    suggestedPrompts: Array.isArray(eventPayload.suggestedPrompts)
                      ? eventPayload.suggestedPrompts
                      : [],
                    showBookingCta: Boolean(eventPayload.showBookingCta),
                    showAccountCta: Boolean(eventPayload.showAccountCta),
                  }));
                } else if (currentEvent === "error") {
                  throw new Error(
                    eventPayload.error ||
                      (isEn()
                        ? "The AI assistant is temporarily unavailable."
                        : "El asistente IA no está disponible en este momento."),
                  );
                }
              }

              sepIdx = buffer.indexOf("\n\n");
            }
          }
        } finally {
          reader.releaseLock();
        }

        if (assistantInserted) {
          upsertAssistant((m) => ({ ...m, streaming: false }));
        } else {
          throw new Error(
            isEn()
              ? "The AI assistant returned an empty response."
              : "El asistente IA devolvió una respuesta vacía.",
          );
        }
      } else {
        const data = (await response.json().catch(() => ({}))) as {
          reply?: string;
          cards?: AiChatCard[];
          bookingProposal?: AiBookingProposal;
          suggestedPrompts?: string[];
          showBookingCta?: boolean;
          showAccountCta?: boolean;
          error?: string;
        };

        if (!data.reply) {
          throw new Error(
            data.error ||
              (isEn()
                ? "Something went wrong. Please try again."
                : "Algo ha salido mal. Inténtalo de nuevo."),
          );
        }

        upsertAssistant(() => ({
          id: assistantId,
          role: "assistant",
          content: data.reply!,
          streaming: false,
          cards: Array.isArray(data.cards) ? data.cards : [],
          bookingProposal: data.bookingProposal,
          suggestedPrompts: Array.isArray(data.suggestedPrompts) ? data.suggestedPrompts : [],
          showBookingCta: Boolean(data.showBookingCta),
          showAccountCta: Boolean(data.showAccountCta),
        }));
      }
    } catch (error) {
      const fallback =
        error instanceof Error && error.message
          ? error.message
          : isEn()
            ? "Could not reach the AI assistant right now."
            : "No se ha podido conectar con el asistente IA en este momento.";
      if (assistantInserted) {
        upsertAssistant((m) => ({
          ...m,
          content: m.content || fallback,
          streaming: false,
          error: !m.content,
        }));
      } else {
        props.setMessages((prev) => [
          ...prev,
          {
            id: `e-${Date.now()}`,
            role: "assistant",
            content: fallback,
            error: true,
          },
        ]);
      }
    } finally {
      setSending(false);
      inputRef?.focus();
    }
  };

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void sendMessage();
    }
  };

  const hasMessages = () => props.messages().length > 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="In&Out AI Mode"
      class={`fixed inset-0 z-50 flex flex-col bg-[#0d0e0d] text-[#eeeeee] ${
        entered() ? "pointer-events-auto" : "pointer-events-none"
      }`}
      style={{
        "background-image":
          "radial-gradient(ellipse 70% 45% at 50% -10%, rgba(211,255,0,0.13), transparent 65%), radial-gradient(ellipse 50% 40% at 85% 100%, rgba(86,171,41,0.14), transparent 70%)",
        "clip-path": reducedMotion()
          ? undefined
          : entered()
            ? `circle(155% at ${portalOrigin().x} ${portalOrigin().y})`
            : `circle(0% at ${portalOrigin().x} ${portalOrigin().y})`,
        opacity: entered() ? "1" : "0",
        transition: reducedMotion()
          ? "opacity 120ms ease"
          : entered()
            ? "clip-path 480ms cubic-bezier(0.22, 1, 0.36, 1), opacity 260ms ease-out"
            : "clip-path 380ms cubic-bezier(0.4, 0, 0.2, 1), opacity 280ms ease-in 80ms",
        "will-change": "clip-path, opacity",
      }}
    >
      <div
        class="flex min-h-0 flex-1 flex-col"
        style={{
          transform: reducedMotion()
            ? undefined
            : entered()
              ? "translate3d(0, 0, 0) scale(1)"
              : "translate3d(0, 14px, 0) scale(0.985)",
          opacity: entered() ? "1" : "0",
          transition: reducedMotion()
            ? "opacity 120ms ease"
            : entered()
              ? "transform 440ms cubic-bezier(0.22, 1, 0.36, 1) 60ms, opacity 320ms ease-out 60ms"
              : "transform 260ms cubic-bezier(0.4, 0, 1, 1), opacity 200ms ease-in",
        }}
      >
      {/* Top Bar */}
      <header class="flex h-16 shrink-0 items-center justify-between gap-1.5 border-b border-white/10 bg-[#111111]/85 px-2 backdrop-blur-md sm:gap-3 sm:px-6">
        <div class="flex min-w-0 items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={props.onClose}
            aria-label={isEn() ? "Exit AI Mode" : "Volver a la web"}
            title={isEn() ? "Exit AI Mode" : "Volver a la web"}
            class="cursor-pointer transition-opacity hover:opacity-85"
          >
            <InOutLogo tone="light" size="sm" />
          </button>
          <span class="hidden items-center gap-1.5 rounded-full border border-[#d3ff00]/45 bg-[#d3ff00]/12 px-2.5 py-0.5 text-[11px] font-bold tracking-wider text-[#d3ff00] uppercase sm:inline-flex">
            <AiAppleIcon class="h-3.5 w-3.5" />
            AI Mode
          </span>
        </div>

        <div class="flex shrink-0 items-center gap-1 sm:gap-2">
          <div
            class="relative inline-grid h-8 shrink-0 grid-cols-2 items-center rounded-xl border border-white/15 bg-white/5 p-0.5 text-[11px] font-semibold sm:h-9 sm:text-xs"
            role="group"
            aria-label="Language switcher"
          >
            <span
              aria-hidden="true"
              class="pointer-events-none absolute top-0.5 bottom-0.5 left-0.5 w-[calc(50%-2px)] rounded-lg bg-[#56ab29] transition-transform duration-250 ease-[cubic-bezier(0.22,1,0.36,1)]"
              style={{
                transform: locale() === "en" ? "translate3d(100%, 0, 0)" : "translate3d(0, 0, 0)",
              }}
            />
            <button
              type="button"
              onClick={() => switchLocale("es")}
              aria-pressed={locale() === "es"}
              class={`relative z-10 cursor-pointer rounded-lg px-1.5 py-1 whitespace-nowrap transition-colors sm:px-2 ${
                locale() === "es" ? "text-white" : "text-stone-300 hover:text-white"
              }`}
            >
              ES
            </button>
            <button
              type="button"
              onClick={() => switchLocale("en")}
              aria-pressed={locale() === "en"}
              class={`relative z-10 cursor-pointer rounded-lg px-1.5 py-1 whitespace-nowrap transition-colors sm:px-2 ${
                locale() === "en" ? "text-white" : "text-stone-300 hover:text-white"
              }`}
            >
              EN
            </button>
          </div>

          <Show when={hasMessages()}>
            <button
              type="button"
              onClick={() => props.setMessages([])}
              aria-label={isEn() ? "New chat" : "Nueva consulta"}
              title={isEn() ? "New chat" : "Nueva consulta"}
              class="inline-flex h-8 w-8 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 text-xs font-medium text-stone-200 transition-colors hover:border-white/30 hover:bg-white/10 hover:text-white sm:h-9 sm:w-auto sm:px-3"
            >
              <svg
                class="h-3.5 w-3.5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                aria-hidden="true"
              >
                <path d="M12 5v14M5 12h14" />
              </svg>
              <span class="hidden sm:inline">{isEn() ? "New chat" : "Nueva consulta"}</span>
            </button>
          </Show>

          <button
            type="button"
            onClick={props.onClose}
            aria-label={isEn() ? "Exit AI Mode" : "Volver a la web"}
            title={isEn() ? "Exit AI Mode" : "Volver a la web"}
            class="inline-flex h-8 w-8 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/10 text-xs font-semibold text-white transition-colors hover:border-white/35 hover:bg-white/20 sm:h-9 sm:w-auto sm:px-3.5"
          >
            <span class="hidden sm:inline">{isEn() ? "Exit AI Mode" : "Volver a la web"}</span>
            <svg
              class="h-4 w-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              aria-hidden="true"
            >
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>
      </header>

      {/* Main viewport */}
      <div ref={scrollRef} class="flex-1 overflow-y-auto px-2 py-4 sm:px-6 sm:py-6">
        <div class="mx-auto flex min-h-full max-w-3xl flex-col">
          <Show
            when={hasMessages()}
            fallback={
              <div class="my-auto flex flex-col items-center py-8 text-center">
                <div class="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl border border-[#d3ff00]/40 bg-[#d3ff00]/12 text-[#d3ff00] shadow-[0_0_32px_rgba(211,255,0,0.18)]">
                  <AiAppleIcon class="h-9 w-9" />
                </div>

                <h1 class="text-2xl font-bold tracking-tight text-white sm:text-4xl">
                  {isEn() ? "How can we pamper you today?" : "¿En qué podemos cuidarte hoy?"}
                </h1>
                <p class="mt-3 max-w-xl text-sm text-stone-300 sm:text-base">
                  {isEn()
                    ? "Ask about treatments, prices, bonus packs, skincare products, or our beauty centers in Málaga."
                    : "Pregúntame sobre tratamientos, precios, bonos, cosmética, horarios o nuestros centros en Málaga."}
                </p>

                <div class="mt-8 grid w-full max-w-2xl grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <For each={STARTER_PROMPTS[locale()]}>
                    {(prompt) => (
                      <button
                        type="button"
                        onClick={() => void sendMessage(prompt)}
                        class="group flex cursor-pointer items-start justify-between gap-3 rounded-2xl border border-white/12 bg-white/5 p-4 text-left text-sm text-stone-200 transition-all hover:border-[#d3ff00]/50 hover:bg-white/10 hover:text-white"
                      >
                        <span>{prompt}</span>
                        <span class="mt-0.5 shrink-0 text-[#d3ff00] opacity-60 transition-transform group-hover:translate-x-0.5 group-hover:opacity-100">
                          →
                        </span>
                      </button>
                    )}
                  </For>
                </div>
              </div>
            }
          >
            <div class="flex flex-col gap-6 pb-4">
              <For each={props.messages()}>
                {(msg, idx) => (
                  <div
                    class={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}
                  >
                    <div
                      class={`max-w-[88%] rounded-2xl px-4 py-3 text-sm leading-relaxed sm:max-w-[82%] sm:text-[15px] ${
                        msg.role === "user"
                          ? "rounded-br-sm bg-[#56ab29] font-medium whitespace-pre-wrap text-white shadow-md"
                          : msg.error
                            ? "rounded-bl-sm border border-red-400/35 bg-red-950/40 whitespace-pre-wrap text-red-200"
                            : "rounded-bl-sm border border-white/12 bg-white/6 text-stone-100"
                      }`}
                    >
                      <Show
                        when={msg.role === "assistant" && !msg.error}
                        fallback={msg.content}
                      >
                        <FormattedReply text={msg.content} />
                        <Show when={msg.streaming}>
                          <span
                            aria-hidden="true"
                            class="mt-1 inline-block h-3.5 w-1.5 animate-pulse rounded-xs bg-[#d3ff00] align-middle"
                          />
                        </Show>
                      </Show>
                    </div>

                    {/* Interactive catalog cards */}
                    <Show when={msg.role === "assistant" && msg.cards && msg.cards.length > 0}>
                      <div class="mt-3 grid w-full grid-cols-1 gap-3 sm:grid-cols-2">
                        <For each={msg.cards}>
                          {(card) => {
                            const imgSrc = resolveCardPhoto(card.photo, props.apiBaseUrl);
                            const isAdded = () => Boolean(addedIds()[`${card.kind}:${card.id}`]);
                            return (
                              <div class="flex flex-col justify-between overflow-hidden rounded-2xl border border-white/12 bg-[#161816] transition-colors hover:border-[#d3ff00]/45">
                                <div class="flex gap-3 p-3.5">
                                  <Show
                                    when={imgSrc}
                                    fallback={
                                      <div class="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-white/8 text-[#d3ff00]">
                                        <svg
                                          class="h-6 w-6"
                                          viewBox="0 0 24 24"
                                          fill="none"
                                          stroke="currentColor"
                                          stroke-width="1.8"
                                          aria-hidden="true"
                                        >
                                          <path d="M12 21s-6-5.33-6-10a6 6 0 1 1 12 0c0 4.67-6 10-6 10Z" />
                                          <circle cx="12" cy="11" r="2" />
                                        </svg>
                                      </div>
                                    }
                                  >
                                    {(src) => (
                                      <img
                                        src={src()}
                                        alt={card.title}
                                        loading="lazy"
                                        class="h-16 w-16 shrink-0 rounded-xl object-cover"
                                      />
                                    )}
                                  </Show>

                                  <div class="min-w-0 flex-1">
                                    <span class="inline-block rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold tracking-wider text-[#d3ff00] uppercase">
                                      {getKindBadge(card.kind, locale())}
                                    </span>
                                    <h3 class="mt-1 truncate text-sm font-semibold text-white">
                                      {card.title}
                                    </h3>
                                    <p class="truncate text-xs text-stone-400">{card.subtitle}</p>

                                    <div class="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
                                      <Show when={card.price != null}>
                                        <span class="font-bold text-[#d3ff00]">
                                          {formatEuroPrice(card.price!)}
                                        </span>
                                      </Show>
                                      <Show when={card.originalPrice != null}>
                                        <span class="text-stone-500 line-through">
                                          {formatEuroPrice(card.originalPrice!)}
                                        </span>
                                      </Show>
                                      <Show when={card.priceRequiresAuth}>
                                        <span class="text-stone-400 italic">
                                          {isEn() ? "Sign in for price" : "Inicia sesión para ver precio"}
                                        </span>
                                      </Show>
                                      <Show when={card.durationMinutes}>
                                        {(mins) => (
                                          <span class="text-stone-400">· {mins()} min</span>
                                        )}
                                      </Show>
                                    </div>
                                  </div>
                                </div>

                                <div class="flex items-center gap-2 border-t border-white/8 bg-white/[0.03] px-3.5 py-2.5">
                                  <button
                                    type="button"
                                    onClick={() => navigateAndClose(card.href)}
                                    class="flex-1 cursor-pointer rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-center text-xs font-medium text-stone-200 transition-colors hover:border-white/30 hover:bg-white/10 hover:text-white"
                                  >
                                    {isEn() ? "View" : "Ver detalle"}
                                  </button>

                                  <Show when={card.bookingHref}>
                                    {(bookingUrl) => (
                                      <button
                                        type="button"
                                        onClick={() => navigateAndClose(bookingUrl())}
                                        class="flex-1 cursor-pointer rounded-lg bg-[#56ab29] px-2.5 py-1.5 text-center text-xs font-semibold text-white transition-colors hover:bg-[#3f821c]"
                                      >
                                        {isEn() ? "Book" : "Reservar"}
                                      </button>
                                    )}
                                  </Show>

                                  <Show when={card.canAddToCart && card.cartItem}>
                                    <button
                                      type="button"
                                      onClick={() => handleAddCardToCart(card)}
                                      class={`flex-1 cursor-pointer rounded-lg px-2.5 py-1.5 text-center text-xs font-semibold transition-colors ${
                                        isAdded()
                                          ? "bg-[#d3ff00] text-[#111111]"
                                          : "bg-[#56ab29] text-white hover:bg-[#3f821c]"
                                      }`}
                                    >
                                      {isAdded()
                                        ? isEn()
                                          ? "Added ✓"
                                          : "Añadido ✓"
                                        : isEn()
                                          ? "Add to bag"
                                          : "Añadir"}
                                    </button>
                                  </Show>
                                </div>
                              </div>
                            );
                          }}
                        </For>
                      </div>
                    </Show>

                    {/* Live booking slot picker & in-chat confirmation */}
                    <Show when={msg.role === "assistant" && msg.bookingProposal}>
                      {(proposal) => (
                        <AiBookingCard
                          proposal={proposal()}
                          onNavigate={navigateAndClose}
                          onPrepareOAuthResume={(pending) =>
                            saveAiOAuthResume(props.messages(), pending)
                          }
                        />
                      )}
                    </Show>

                    {/* Optional quick account button (e.g. for cancellations / managing appointments) */}
                    <Show when={msg.role === "assistant" && msg.showAccountCta}>
                      <button
                        type="button"
                        onClick={() => navigateAndClose(getAccountBasePath(locale()))}
                        class="mt-3 inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#d3ff00]/45 bg-[#d3ff00]/14 px-4 py-2 text-xs font-semibold text-[#d3ff00] transition-colors hover:border-[#d3ff00] hover:bg-[#d3ff00]/22"
                      >
                        <span>{isEn() ? "Go to My Account" : "Ir a Mi Cuenta"}</span>
                        <span>→</span>
                      </button>
                    </Show>

                    {/* Optional quick booking button */}
                    <Show
                      when={
                        msg.role === "assistant" &&
                        msg.showBookingCta &&
                        !msg.bookingProposal &&
                        !(msg.cards?.some((c) => c.bookingHref))
                      }
                    >
                      <button
                        type="button"
                        onClick={() => navigateAndClose(getBookingHref(locale()))}
                        class="mt-3 inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#56ab29] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#3f821c]"
                      >
                        <span>{isEn() ? "Book an appointment" : "Pedir cita online"}</span>
                        <span>→</span>
                      </button>
                    </Show>

                    {/* Follow-up chips on latest assistant message */}
                    <Show
                      when={
                        msg.role === "assistant" &&
                        idx() === props.messages().length - 1 &&
                        !sending() &&
                        msg.suggestedPrompts &&
                        msg.suggestedPrompts.length > 0
                      }
                    >
                      <div class="mt-3 flex flex-wrap gap-2">
                        <For each={msg.suggestedPrompts}>
                          {(prompt) => (
                            <button
                              type="button"
                              onClick={() => void sendMessage(prompt)}
                              class="cursor-pointer rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-stone-200 transition-colors hover:border-[#d3ff00]/50 hover:bg-white/10 hover:text-white"
                            >
                              {prompt}
                            </button>
                          )}
                        </For>
                      </div>
                    </Show>
                  </div>
                )}
              </For>

              {/* Thinking indicator (shown only until first streamed token arrives) */}
              <Show
                when={
                  sending() && !props.messages()[props.messages().length - 1]?.streaming
                }
              >
                <div class="flex items-start">
                  <div class="inline-flex items-center gap-2 rounded-2xl rounded-bl-sm border border-white/12 bg-white/6 px-4 py-3 text-xs text-stone-300">
                    <span class="flex gap-1">
                      <span class="h-1.5 w-1.5 animate-bounce rounded-full bg-[#d3ff00] [animation-delay:0ms]" />
                      <span class="h-1.5 w-1.5 animate-bounce rounded-full bg-[#d3ff00] [animation-delay:150ms]" />
                      <span class="h-1.5 w-1.5 animate-bounce rounded-full bg-[#d3ff00] [animation-delay:300ms]" />
                    </span>
                    <span>{isEn() ? "Thinking…" : "Pensando…"}</span>
                  </div>
                </div>
              </Show>
            </div>
          </Show>
        </div>
      </div>

      {/* Bottom Composer */}
      <div class="shrink-0 border-t border-white/10 bg-[#111111]/90 px-2 py-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom))] backdrop-blur-md sm:px-6 sm:py-3">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void sendMessage();
          }}
          class="mx-auto flex max-w-3xl items-end gap-2 rounded-2xl border border-white/15 bg-white/8 p-2 transition-colors focus-within:border-[#d3ff00]/60 focus-within:bg-white/10"
        >
          <textarea
            ref={inputRef}
            rows={1}
            value={input()}
            onInput={(event) => setInput(event.currentTarget.value)}
            onKeyDown={handleKeyDown}
            disabled={sending()}
            maxLength={1000}
            placeholder={
              isEn()
                ? "Ask anything about In&Out Belleza…"
                : "Pregunta lo que quieras sobre In&Out Belleza…"
            }
            class="max-h-32 min-h-10 flex-1 resize-none bg-transparent px-2.5 py-2 text-sm text-white placeholder-stone-400 focus:outline-none disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={sending() || !input().trim()}
            aria-label={isEn() ? "Send message" : "Enviar mensaje"}
            class="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-[#d3ff00] text-[#111111] transition-all hover:bg-[#e1ff4d] disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-stone-500"
          >
            <svg
              class="h-4 w-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2.2"
              aria-hidden="true"
            >
              <path d="M5 12h14M13 5l7 7-7 7" />
            </svg>
          </button>
        </form>
        <p class="mx-auto mt-1.5 max-w-3xl text-center text-[11px] text-stone-500">
          {isEn()
            ? "AI Mode uses live catalog data from In&Out Belleza."
            : "AI Mode utiliza datos reales del catálogo de In&Out Belleza."}
        </p>
      </div>
      </div>
    </div>
  );
}
