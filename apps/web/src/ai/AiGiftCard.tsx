import { useCart } from "@in-and-out/customer-ui/desktop/cartStore";
import { COPY, useLocale } from "@in-and-out/customer-ui/desktop/i18n";
import { formatEuroPrice, getGiftBasePath } from "@in-and-out/customer-ui/desktop/treatmentHelpers";
import { createMemo, createSignal, For, Show, untrack } from "solid-js";

export interface AiGiftProposalTreatment {
  id: string;
  title: string;
  subtitle: string;
  price: number;
  durationMinutes: number;
}

export interface AiGiftProposal {
  treatments: AiGiftProposalTreatment[];
  credit: number;
  recipientName: string;
  message: string;
  totalPrice: number;
}

export interface AiGiftCardProps {
  proposal: AiGiftProposal;
  onNavigate: (href: string) => void;
}

const CREDIT_PRESETS = [0, 25, 50, 75, 100] as const;

/** Interactive Gift Card ("Regala Belleza") builder inside AI Mode, wired directly to `useCart()`. */
export function AiGiftCard(props: AiGiftCardProps) {
  const { locale } = useLocale();
  const cart = useCart();

  const initialProposal = untrack(() => props.proposal);
  const [treatments, setTreatments] = createSignal<AiGiftProposalTreatment[]>([
    ...initialProposal.treatments,
  ]);
  const [credit, setCredit] = createSignal<number>(initialProposal.credit);
  const [recipientName, setRecipientName] = createSignal<string>(initialProposal.recipientName);
  const [message, setMessage] = createSignal<string>(initialProposal.message);
  const [addedToCart, setAddedToCart] = createSignal(false);

  const isEn = () => locale() === "en";

  const treatmentsTotal = createMemo(() => treatments().reduce((sum, item) => sum + item.price, 0));
  const totalPrice = createMemo(() => treatmentsTotal() + credit());
  const canSubmit = createMemo(() => treatments().length > 0 || credit() >= 10);

  const removeTreatment = (index: number) => {
    setTreatments((prev) => prev.filter((_, i) => i !== index));
    setAddedToCart(false);
  };

  const handleCustomizeInGiftPage = () => {
    cart.setGiftDraft({
      activeStep: 2,
      treatmentIds: treatments().map((t) => t.id),
      credit: credit(),
      name: recipientName().trim(),
      message: message().trim(),
    });
    props.onNavigate(getGiftBasePath(locale()));
  };

  const handleAddGiftToCart = () => {
    if (!canSubmit()) return;
    const recipient =
      recipientName().trim() ||
      (isEn() ? COPY.giftPage.defaultRecipient.en : COPY.giftPage.defaultRecipient.es);

    const sessions = treatments().length;
    const buildSummary = (lang: "es" | "en") => {
      const parts: string[] = [];
      if (sessions > 0) {
        parts.push(
          `${sessions} ${sessions === 1 ? COPY.giftPage.sessionSingle[lang] : COPY.giftPage.sessionPlural[lang]}`,
        );
      }
      if (credit() > 0) {
        parts.push(`${COPY.giftPage.cartCreditLabel[lang]} ${formatEuroPrice(credit())}`);
      }
      return parts.join(" · ") || COPY.gift.previewLabel[lang];
    };

    const uniqueId = `gift-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    cart.addItem(
      {
        id: uniqueId,
        kind: "gift",
        title: {
          es: `${COPY.giftPage.cartGiftPrefix.es} ${recipient}`,
          en: `${COPY.giftPage.cartGiftPrefix.en} ${recipient}`,
        },
        subtitle: {
          es: buildSummary("es"),
          en: buildSummary("en"),
        },
        price: totalPrice(),
        image: "/assets/images/promo-editorial.jpg",
        giftConfig: {
          name: recipient,
          treatmentIds: treatments().map((t) => t.id),
          credit: credit(),
          message: message().trim() || undefined,
        },
      },
      false,
    );
    setAddedToCart(true);
  };

  const checkoutPath = () => (isEn() ? "/en/checkout" : "/es/cesta");

  return (
    <div class="mt-4 w-full overflow-hidden rounded-2xl border border-[#d3ff00]/30 bg-[#151815] shadow-[0_12px_32px_rgba(0,0,0,0.4)]">
      {/* Luxury mini Gift Card preview header */}
      <div class="relative overflow-hidden border-b border-white/10 bg-gradient-to-br from-[#191d19] via-[#111311] to-[#0a0b0a] px-4 py-4 sm:px-5">
        <div
          aria-hidden="true"
          class="pointer-events-none absolute -top-12 -right-10 h-32 w-32 rounded-full bg-[#56ab29]/25 blur-2xl"
        />
        <div
          aria-hidden="true"
          class="pointer-events-none absolute -bottom-10 left-8 h-24 w-24 rounded-full bg-[#feaeff]/12 blur-2xl"
        />

        <div class="relative flex items-start justify-between gap-3">
          <div class="min-w-0">
            <span class="inline-flex items-center gap-1.5 rounded-full border border-[#d3ff00]/35 bg-[#d3ff00]/10 px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-[#d3ff00] uppercase">
              ✦ {isEn() ? "Gift Card · Regala Belleza" : "Tarjeta Regalo · Regala Belleza"}
            </span>
            <h3 class="mt-2 truncate text-base font-semibold text-white">
              {recipientName().trim()
                ? `${isEn() ? "For" : "Para"} ${recipientName().trim()}`
                : isEn()
                  ? "Custom Beauty Gift Card"
                  : "Tarjeta Regalo Personalizada"}
            </h3>
            <Show when={message().trim()}>
              <p class="mt-1 line-clamp-2 text-xs text-stone-300 italic">“{message().trim()}”</p>
            </Show>
          </div>

          <div class="shrink-0 text-right">
            <span class="block text-[10px] tracking-wider text-stone-400 uppercase">Total</span>
            <span class="text-xl font-bold text-[#d3ff00] tabular-nums">
              {formatEuroPrice(totalPrice())}
            </span>
          </div>
        </div>
      </div>

      <div class="space-y-4 p-4 sm:p-5">
        {/* Included treatments */}
        <Show when={treatments().length > 0}>
          <div>
            <p class="mb-2 text-[11px] font-semibold tracking-wider text-stone-400 uppercase">
              {isEn() ? "Included treatments" : "Tratamientos incluidos"}
            </p>
            <div class="space-y-1.5">
              <For each={treatments()}>
                {(item, idx) => (
                  <div class="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs">
                    <div class="min-w-0">
                      <p class="truncate font-medium text-white">{item.title}</p>
                      <p class="truncate text-[11px] text-stone-400">
                        {item.subtitle} · {item.durationMinutes} min
                      </p>
                    </div>
                    <div class="flex shrink-0 items-center gap-2">
                      <span class="font-semibold text-[#d3ff00] tabular-nums">
                        {formatEuroPrice(item.price)}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeTreatment(idx())}
                        aria-label={isEn() ? "Remove treatment" : "Quitar tratamiento"}
                        class="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-lg text-stone-400 transition-colors hover:bg-white/10 hover:text-white"
                      >
                        ×
                      </button>
                    </div>
                  </div>
                )}
              </For>
            </div>
          </div>
        </Show>

        {/* Flexible credit selector */}
        <div>
          <p class="mb-2 text-[11px] font-semibold tracking-wider text-stone-400 uppercase">
            {isEn() ? "Flexible credit balance" : "Saldo libre adicional"}
          </p>
          <div class="flex flex-wrap items-center gap-1.5">
            <For each={CREDIT_PRESETS}>
              {(amount) => (
                <button
                  type="button"
                  onClick={() => {
                    setCredit(amount);
                    setAddedToCart(false);
                  }}
                  class={`cursor-pointer rounded-lg border px-2.5 py-1.5 text-xs font-semibold tabular-nums transition-colors ${
                    credit() === amount
                      ? "border-[#d3ff00] bg-[#d3ff00] text-[#111111]"
                      : "border-white/12 bg-white/5 text-stone-200 hover:border-white/30 hover:bg-white/10"
                  }`}
                >
                  {amount === 0 ? (isEn() ? "None" : "Sin saldo") : `${amount} €`}
                </button>
              )}
            </For>
            <input
              type="number"
              min={0}
              max={2000}
              step={5}
              value={credit()}
              onInput={(e) => {
                const parsed = Number(e.currentTarget.value);
                setCredit(
                  Number.isFinite(parsed) && parsed >= 0 ? Math.min(2000, Math.round(parsed)) : 0,
                );
                setAddedToCart(false);
              }}
              aria-label={isEn() ? "Custom credit EUR" : "Saldo personalizado en euros"}
              class="h-8 w-20 rounded-lg border border-white/15 bg-black/30 px-2 text-xs text-white focus:border-[#d3ff00] focus:outline-none"
            />
          </div>
        </div>

        {/* Recipient & dedication inputs */}
        <div class="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <label class="block">
            <span class="mb-1 block text-[11px] font-medium text-stone-400">
              {isEn() ? "Recipient name" : "Nombre de quien lo recibe"}
            </span>
            <input
              type="text"
              maxLength={80}
              value={recipientName()}
              onInput={(e) => {
                setRecipientName(e.currentTarget.value);
                setAddedToCart(false);
              }}
              placeholder={isEn() ? "e.g. Laura" : "Ej. Laura"}
              class="w-full rounded-xl border border-white/12 bg-black/30 px-3 py-2 text-xs text-white placeholder-stone-500 focus:border-[#d3ff00]/60 focus:outline-none"
            />
          </label>
          <label class="block">
            <span class="mb-1 block text-[11px] font-medium text-stone-400">
              {isEn() ? "Dedication message" : "Dedicatoria"}
            </span>
            <input
              type="text"
              maxLength={240}
              value={message()}
              onInput={(e) => {
                setMessage(e.currentTarget.value);
                setAddedToCart(false);
              }}
              placeholder={
                isEn() ? "Enjoy your beauty moment!" : "¡Disfruta de tu momento de belleza!"
              }
              class="w-full rounded-xl border border-white/12 bg-black/30 px-3 py-2 text-xs text-white placeholder-stone-500 focus:border-[#d3ff00]/60 focus:outline-none"
            />
          </label>
        </div>

        {/* Actions */}
        <Show
          when={!addedToCart()}
          fallback={
            <div class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#56ab29]/50 bg-[#56ab29]/15 p-3">
              <span class="text-xs font-semibold text-[#d3ff00]">
                ✓ {isEn() ? "Gift card added to your bag!" : "¡Tarjeta regalo añadida a tu cesta!"}
              </span>
              <button
                type="button"
                onClick={() => props.onNavigate(checkoutPath())}
                class="cursor-pointer rounded-xl bg-[#56ab29] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#3f821c]"
              >
                {isEn() ? "Go to checkout →" : "Finalizar compra →"}
              </button>
            </div>
          }
        >
          <div class="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={handleCustomizeInGiftPage}
              class="flex-1 cursor-pointer rounded-xl border border-white/15 bg-white/5 px-3 py-2.5 text-center text-xs font-medium text-stone-200 transition-colors hover:border-white/30 hover:bg-white/10 hover:text-white"
            >
              {isEn() ? "Customize more →" : "Personalizar más →"}
            </button>
            <button
              type="button"
              disabled={!canSubmit()}
              onClick={handleAddGiftToCart}
              class="flex-1 cursor-pointer rounded-xl bg-gradient-to-r from-[#56ab29] to-[#469120] px-3.5 py-2.5 text-center text-xs font-bold text-white shadow-[0_6px_18px_rgba(86,171,41,0.25)] transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45"
            >
              {isEn()
                ? `Add gift (${formatEuroPrice(totalPrice())})`
                : `Añadir regalo (${formatEuroPrice(totalPrice())})`}
            </button>
          </div>
        </Show>
      </div>
    </div>
  );
}
