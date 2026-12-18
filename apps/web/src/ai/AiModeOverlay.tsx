import { stripTrailingSlashes } from "@in-and-out/domain";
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
import { AiGiftCard, type AiGiftProposal } from "./AiGiftCard";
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
  giftProposal?: AiGiftProposal;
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
    const base = stripTrailingSlashes(apiBaseUrl.trim());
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

function renderInlineMarkdown(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);
  return (
    <For each={parts}>
      {(part) => {
        if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
          return <strong class="font-semibold text-white">{part.slice(2, -2)}</strong>;
        }
        if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
          return <em class="text-stone-200 italic">{part.slice(1, -1)}</em>;
        }
        return part;
      }}
    </For>
  );
}

function FormattedReply(props: { text: string }) {
  const blocks = () => props.text.split(/\n{2,}/).filter((b) => b.trim().length > 0);
  return (
    <div class="space-y-3.5">
      <For each={blocks()}>
        {(block) => {
          const rawLines = block.split("\n").filter((l) => l.trim().length > 0);
          if (rawLines.length === 1 && /^#{1,3}\s+/.test(rawLines[0]!.trim())) {
            return (
              <h3 class="pt-1 text-base font-semibold tracking-tight text-[#e8ff75]">
                {renderInlineMarkdown(rawLines[0]!.trim().replace(/^#{1,3}\s+/, ""))}
              </h3>
            );
          }
          const isList = rawLines.length > 0 && rawLines.every((l) => /^\s*[-*•]\s+/.test(l));
          if (isList) {
            const hasNested = rawLines.some((l) => /^\s{2,}[-*•]\s+/.test(l));
            return (
              <ul class={hasNested ? "space-y-1.5" : "space-y-2"}>
                <For each={rawLines}>
                  {(rawLine, idx) => {
                    const isSubItem = /^\s{2,}[-*•]\s+/.test(rawLine);
                    const content = rawLine.trim().replace(/^[-*•]\s+/, "");
                    return (
                      <li
                        class={
                          isSubItem
                            ? "pl-4 text-[14.5px] leading-[1.65] text-stone-300"
                            : hasNested
                              ? `${idx() > 0 ? "pt-2.5" : ""} leading-[1.65] text-white`
                              : "flex items-start gap-2.5 leading-[1.7] text-stone-100/95"
                        }
                      >
                        <Show when={!isSubItem && !hasNested}>
                          <span aria-hidden="true" class="shrink-0 text-[#d3ff00]/75 select-none">
                            —
                          </span>
                        </Show>
                        <span class="min-w-0 flex-1">{renderInlineMarkdown(content)}</span>
                      </li>
                    );
                  }}
                </For>
              </ul>
            );
          }
          return (
            <p class="leading-[1.72] text-stone-100/95">
              <For each={rawLines}>
                {(line, lineIdx) => (
                  <>
                    <Show when={lineIdx() > 0}>
                      <br />
                    </Show>
                    {renderInlineMarkdown(line.trim())}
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

function AiCardsCarousel(props: {
  cards: AiChatCard[];
  apiBaseUrl: string;
  locale: Locale;
  isEn: boolean;
  addedIds: Accessor<Record<string, boolean>>;
  onNavigate: (href: string) => void;
  onAddToCart: (card: AiChatCard) => void;
}) {
  let trackRef: HTMLDivElement | undefined;
  const isMulti = () => props.cards.length > 1;

  const scrollTrack = (direction: -1 | 1) => {
    trackRef?.scrollBy({ left: direction * 312, behavior: "smooth" });
  };

  return (
    <div class="mt-4 w-full pl-0 sm:pl-5">
      <Show when={isMulti()}>
        <div
          class="ai-stagger-item mb-2 flex items-center justify-between px-1"
          style={{ "animation-delay": "20ms" }}
        >
          <span class="text-[11px] font-medium tracking-wide text-stone-400">
            {props.cards.length} {props.isEn ? "recommendations" : "recomendaciones"}
          </span>
          <div class="hidden items-center gap-1 sm:flex">
            <button
              type="button"
              onClick={() => scrollTrack(-1)}
              aria-label={props.isEn ? "Scroll left" : "Desplazar izquierda"}
              class="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-white/12 bg-white/5 text-stone-300 transition-colors hover:border-[#d3ff00]/50 hover:bg-white/10 hover:text-white"
            >
              ‹
            </button>
            <button
              type="button"
              onClick={() => scrollTrack(1)}
              aria-label={props.isEn ? "Scroll right" : "Desplazar derecha"}
              class="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-white/12 bg-white/5 text-stone-300 transition-colors hover:border-[#d3ff00]/50 hover:bg-white/10 hover:text-white"
            >
              ›
            </button>
          </div>
        </div>
      </Show>

      <div
        ref={trackRef}
        class={
          isMulti()
            ? "flex snap-x snap-mandatory [scrollbar-width:thin] [scrollbar-color:rgba(211,255,0,0.28)_transparent] gap-3 overflow-x-auto pb-2"
            : "flex"
        }
      >
        <For each={props.cards}>
          {(card, cardIdx) => {
            const imgSrc = resolveCardPhoto(card.photo, props.apiBaseUrl);
            const isAdded = () => Boolean(props.addedIds()[`${card.kind}:${card.id}`]);
            return (
              <div
                class={`ai-stagger-item flex flex-col justify-between overflow-hidden rounded-2xl border border-white/12 bg-[#161916]/95 shadow-[0_10px_28px_rgba(0,0,0,0.32)] transition-all hover:border-[#d3ff00]/45 ${
                  isMulti() ? "w-[272px] shrink-0 snap-start sm:w-[300px]" : "w-full max-w-sm"
                }`}
                style={{ "animation-delay": `${40 + cardIdx() * 85}ms` }}
              >
                <div class="flex gap-3 p-3.5">
                  <Show
                    when={imgSrc}
                    fallback={
                      <div class="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-white/8 text-[#d3ff00]">
                        <Show
                          when={card.kind === "center"}
                          fallback={<AiAppleIcon class="h-8 w-8" />}
                        >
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
                        </Show>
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
                      {getKindBadge(card.kind, props.locale)}
                    </span>
                    <h3 class="mt-1 truncate text-sm font-semibold text-white">{card.title}</h3>
                    <p class="truncate text-xs text-stone-400">{card.subtitle}</p>

                    <div class="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
                      <Show when={card.price != null}>
                        <span class="font-bold text-[#d3ff00]">{formatEuroPrice(card.price!)}</span>
                      </Show>
                      <Show when={card.originalPrice != null}>
                        <span class="text-stone-500 line-through">
                          {formatEuroPrice(card.originalPrice!)}
                        </span>
                      </Show>
                      <Show when={card.priceRequiresAuth}>
                        <span class="text-stone-400 italic">
                          {props.isEn ? "Sign in for price" : "Inicia sesión para ver precio"}
                        </span>
                      </Show>
                      <Show when={card.durationMinutes}>
                        {(mins) => <span class="text-stone-400">· {mins()} min</span>}
                      </Show>
                    </div>
                  </div>
                </div>

                <div class="flex items-center gap-2 border-t border-white/8 bg-white/[0.03] px-3.5 py-2.5">
                  <button
                    type="button"
                    onClick={() => props.onNavigate(card.href)}
                    class="flex-1 cursor-pointer rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-center text-xs font-medium text-stone-200 transition-colors hover:border-white/30 hover:bg-white/10 hover:text-white"
                  >
                    {props.isEn ? "View" : "Ver detalle"}
                  </button>

                  <Show when={card.bookingHref}>
                    {(bookingUrl) => (
                      <button
                        type="button"
                        onClick={() => props.onNavigate(bookingUrl())}
                        class="flex-1 cursor-pointer rounded-lg bg-[#56ab29] px-2.5 py-1.5 text-center text-xs font-semibold text-white transition-colors hover:bg-[#3f821c]"
                      >
                        {props.isEn ? "Book" : "Reservar"}
                      </button>
                    )}
                  </Show>

                  <Show when={card.canAddToCart && card.cartItem}>
                    <button
                      type="button"
                      onClick={() => props.onAddToCart(card)}
                      class={`flex-1 cursor-pointer rounded-lg px-2.5 py-1.5 text-center text-xs font-semibold transition-colors ${
                        isAdded()
                          ? "bg-[#d3ff00] text-[#111111]"
                          : "bg-[#56ab29] text-white hover:bg-[#3f821c]"
                      }`}
                    >
                      {isAdded()
                        ? props.isEn
                          ? "Added ✓"
                          : "Añadido ✓"
                        : props.isEn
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
    setReducedMotion(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false);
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

  let lastPathname = location.pathname;
  let ignoreNextLocaleNav = false;

  const handleLocaleSwitch = (nextLocale: "es" | "en") => {
    if (locale() === nextLocale) return;
    ignoreNextLocaleNav = true;
    switchLocale(nextLocale);
  };

  createEffect(() => {
    const currentPath = location.pathname;
    if (currentPath !== lastPathname) {
      lastPathname = currentPath;
      if (ignoreNextLocaleNav) {
        ignoreNextLocaleNav = false;
        return;
      }
      if (props.open) {
        props.onClose();
      }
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
      const apiBase = stripTrailingSlashes(props.apiBaseUrl.trim());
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
                  giftProposal?: AiGiftProposal;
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
                    giftProposal: eventPayload.giftProposal,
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
          giftProposal?: AiGiftProposal;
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
          giftProposal: data.giftProposal,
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
              onClick={() => props.onClose()}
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
                onClick={() => handleLocaleSwitch("es")}
                aria-pressed={locale() === "es"}
                class={`relative z-10 cursor-pointer rounded-lg px-1.5 py-1 whitespace-nowrap transition-colors sm:px-2 ${
                  locale() === "es" ? "text-white" : "text-stone-300 hover:text-white"
                }`}
              >
                ES
              </button>
              <button
                type="button"
                onClick={() => handleLocaleSwitch("en")}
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
              onClick={() => props.onClose()}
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
                <div class="my-auto flex flex-col items-center py-3 text-center sm:py-8">
                  <div class="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-[#d3ff00]/40 bg-[#d3ff00]/12 text-[#d3ff00] shadow-[0_0_32px_rgba(211,255,0,0.18)] sm:mb-5 sm:h-16 sm:w-16">
                    <AiAppleIcon class="h-7 w-7 sm:h-9 sm:w-9" />
                  </div>

                  <h1 class="text-2xl font-bold tracking-tight text-white sm:text-4xl">
                    {isEn() ? "How can we pamper you today?" : "¿En qué podemos cuidarte hoy?"}
                  </h1>
                  <p class="mt-2 max-w-xl text-sm text-stone-300 sm:mt-3 sm:text-base">
                    {isEn()
                      ? "Ask about treatments, prices, bonus packs, skincare products, or our beauty centers in Málaga."
                      : "Pregúntame sobre tratamientos, precios, bonos, cosmética, horarios o nuestros centros en Málaga."}
                  </p>

                  <div class="mt-5 grid w-full max-w-2xl grid-cols-1 gap-2 sm:mt-8 sm:grid-cols-2 sm:gap-2.5">
                    <For each={STARTER_PROMPTS[locale()]}>
                      {(prompt) => (
                        <button
                          type="button"
                          onClick={() => void sendMessage(prompt)}
                          class="group flex cursor-pointer items-start justify-between gap-3 rounded-2xl border border-white/12 bg-white/5 px-3.5 py-3 text-left text-sm text-stone-200 transition-all hover:border-[#d3ff00]/50 hover:bg-white/10 hover:text-white sm:p-4"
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
              <div class="flex flex-col gap-7 pb-6 sm:gap-8">
                <For each={props.messages()}>
                  {(msg, idx) => (
                    <div
                      class={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}
                    >
                      <Show
                        when={msg.role === "user"}
                        fallback={
                          <div class="w-full max-w-[66ch]">
                            {/* Editorial Concierge header */}
                            <div class="mb-2 flex items-center gap-2">
                              <span class="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-[#d3ff00]/30 bg-[#d3ff00]/10">
                                <AiAppleIcon class="h-4 w-4" />
                              </span>
                              <span class="text-[11px] font-semibold tracking-[0.14em] text-[#d3ff00]/90 uppercase">
                                In&amp;Out Concierge
                              </span>
                            </div>

                            <Show
                              when={!msg.error}
                              fallback={
                                <div class="rounded-2xl border border-red-400/35 bg-red-950/40 px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap text-red-200">
                                  {msg.content}
                                </div>
                              }
                            >
                              <div class="border-l-2 border-[#d3ff00]/35 pl-4 text-[15.5px] sm:pl-5 sm:text-[16px]">
                                <FormattedReply text={msg.content} />
                                <Show when={msg.streaming}>
                                  <span
                                    aria-hidden="true"
                                    class="mt-1 inline-block h-4 w-1.5 animate-pulse rounded-xs bg-[#d3ff00] align-middle"
                                  />
                                </Show>
                              </div>
                            </Show>
                          </div>
                        }
                      >
                        <div class="max-w-[86%] rounded-2xl rounded-br-sm bg-gradient-to-br from-[#5cb82c] to-[#3f821c] px-4 py-3 text-[15px] leading-snug font-medium whitespace-pre-wrap text-white shadow-[0_8px_24px_rgba(86,171,41,0.22)] ring-1 ring-white/15 sm:max-w-[78%]">
                          {msg.content}
                        </div>
                      </Show>

                      {/* Interactive catalog cards (horizontal carousel when multiple) */}
                      <Show when={msg.role === "assistant" && msg.cards && msg.cards.length > 0}>
                        <AiCardsCarousel
                          cards={msg.cards!}
                          apiBaseUrl={props.apiBaseUrl}
                          locale={locale()}
                          isEn={isEn()}
                          addedIds={addedIds}
                          onNavigate={navigateAndClose}
                          onAddToCart={handleAddCardToCart}
                        />
                      </Show>

                      {/* Interactive Gift Card ("Regala Belleza") builder */}
                      <Show when={msg.role === "assistant" && msg.giftProposal}>
                        {(gift) => (
                          <div
                            class="ai-stagger-item w-full pl-0 sm:pl-5"
                            style={{ "animation-delay": "70ms" }}
                          >
                            <AiGiftCard proposal={gift()} onNavigate={navigateAndClose} />
                          </div>
                        )}
                      </Show>

                      {/* Live booking slot picker & in-chat confirmation */}
                      <Show when={msg.role === "assistant" && msg.bookingProposal}>
                        {(proposal) => (
                          <div class="ai-stagger-item w-full" style={{ "animation-delay": "60ms" }}>
                            <AiBookingCard
                              proposal={proposal()}
                              onNavigate={navigateAndClose}
                              onPrepareOAuthResume={(pending) =>
                                saveAiOAuthResume(props.messages(), pending)
                              }
                            />
                          </div>
                        )}
                      </Show>

                      {/* Optional quick account button (e.g. for cancellations / managing appointments) */}
                      <Show when={msg.role === "assistant" && msg.showAccountCta}>
                        <div
                          class="ai-stagger-item mt-4 pl-4 sm:pl-5"
                          style={{ "animation-delay": "90ms" }}
                        >
                          <button
                            type="button"
                            onClick={() => navigateAndClose(getAccountBasePath(locale()))}
                            class="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#d3ff00]/45 bg-[#d3ff00]/14 px-4 py-2.5 text-xs font-semibold text-[#d3ff00] transition-all hover:border-[#d3ff00] hover:bg-[#d3ff00]/22 hover:shadow-[0_0_20px_rgba(211,255,0,0.18)]"
                          >
                            <span>{isEn() ? "Go to My Account" : "Ir a Mi Cuenta"}</span>
                            <span>→</span>
                          </button>
                        </div>
                      </Show>

                      {/* Optional quick booking button */}
                      <Show
                        when={
                          msg.role === "assistant" &&
                          msg.showBookingCta &&
                          !msg.bookingProposal &&
                          !msg.cards?.some((c) => c.bookingHref)
                        }
                      >
                        <div
                          class="ai-stagger-item mt-4 pl-4 sm:pl-5"
                          style={{ "animation-delay": "90ms" }}
                        >
                          <button
                            type="button"
                            onClick={() => navigateAndClose(getBookingHref(locale()))}
                            class="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-gradient-to-r from-[#56ab29] to-[#469120] px-4 py-2.5 text-xs font-semibold text-white shadow-[0_6px_18px_rgba(86,171,41,0.25)] transition-all hover:brightness-110"
                          >
                            <span>{isEn() ? "Book an appointment" : "Pedir cita online"}</span>
                            <span>→</span>
                          </button>
                        </div>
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
                        <div class="mt-4 flex flex-wrap gap-2 pl-4 sm:pl-5">
                          <For each={msg.suggestedPrompts}>
                            {(prompt, promptIdx) => {
                              const cardsBaseDelay = (msg.cards?.length ?? 0) > 0 ? 180 : 80;
                              return (
                                <button
                                  type="button"
                                  onClick={() => void sendMessage(prompt)}
                                  class="ai-stagger-item group inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.07] px-3.5 py-2 text-xs font-medium text-stone-100 transition-all hover:border-[#d3ff00]/55 hover:bg-white/12 hover:text-white"
                                  style={{
                                    "animation-delay": `${cardsBaseDelay + promptIdx() * 75}ms`,
                                  }}
                                >
                                  <span class="text-[#d3ff00]/80 transition-transform group-hover:translate-x-0.5">
                                    ↳
                                  </span>
                                  <span>{prompt}</span>
                                </button>
                              );
                            }}
                          </For>
                        </div>
                      </Show>
                    </div>
                  )}
                </For>

                {/* Thinking indicator (shown only until first streamed token arrives) */}
                <Show when={sending() && !props.messages()[props.messages().length - 1]?.streaming}>
                  <div class="flex items-center gap-2.5 py-1">
                    <span class="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-[#d3ff00]/30 bg-[#d3ff00]/10">
                      <AiAppleIcon class="h-4 w-4" />
                    </span>
                    <div class="inline-flex items-center gap-2 text-xs font-medium text-stone-300">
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
        <div class="shrink-0 bg-gradient-to-t from-[#0d0e0d] via-[#0d0e0d]/95 to-transparent px-2 pt-2 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:px-6 sm:pb-4">
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void sendMessage();
            }}
            class="mx-auto flex max-w-3xl items-end gap-2 rounded-3xl border border-white/15 bg-[#171a17]/95 p-2 pl-4 shadow-[0_12px_36px_rgba(0,0,0,0.45)] backdrop-blur-md transition-all focus-within:border-[#d3ff00]/55 focus-within:shadow-[0_0_0_3px_rgba(211,255,0,0.1)]"
          >
            <textarea
              ref={inputRef}
              rows={1}
              value={input()}
              onInput={(event) => setInput(event.currentTarget.value)}
              onKeyDown={handleKeyDown}
              disabled={sending()}
              maxLength={1000}
              placeholder={isEn() ? "Ask about In&Out Belleza…" : "Pregunta sobre In&Out Belleza…"}
              class="max-h-32 min-h-10 flex-1 resize-none bg-transparent py-2 text-base leading-6 text-white placeholder-stone-400 focus:outline-none disabled:opacity-60 sm:text-[15px]"
            />
            <button
              type="submit"
              disabled={sending() || !input().trim()}
              aria-label={isEn() ? "Send message" : "Enviar mensaje"}
              class="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#d3ff00] text-[#111111] shadow-[0_0_16px_rgba(211,255,0,0.28)] transition-all hover:scale-105 hover:bg-[#e1ff4d] disabled:scale-100 disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-stone-500 disabled:shadow-none"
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
