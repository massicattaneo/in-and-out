import { formatEuroPrice } from "@in-and-out/customer-ui/desktop/treatmentHelpers";
import { For, Show } from "solid-js";
import type { AiGiftProposalTreatment } from "./AiGiftCard";

const CREDIT_PRESETS = [0, 25, 50, 75, 100] as const;

export function GiftCardPreviewHeader(props: {
  isEn: boolean;
  recipientName: string;
  message: string;
  totalPrice: number;
}) {
  const trimmedRecipient = () => props.recipientName.trim();
  const trimmedMessage = () => props.message.trim();

  return (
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
            ✦ {props.isEn ? "Gift Card · Regala Belleza" : "Tarjeta Regalo · Regala Belleza"}
          </span>
          <h3 class="mt-2 truncate text-base font-semibold text-white">
            {trimmedRecipient()
              ? `${props.isEn ? "For" : "Para"} ${trimmedRecipient()}`
              : props.isEn
                ? "Custom Beauty Gift Card"
                : "Tarjeta Regalo Personalizada"}
          </h3>
          <Show when={trimmedMessage()}>
            <p class="mt-1 line-clamp-2 text-xs text-stone-300 italic">“{trimmedMessage()}”</p>
          </Show>
        </div>

        <div class="shrink-0 text-right">
          <span class="block text-[10px] tracking-wider text-stone-400 uppercase">Total</span>
          <span class="text-xl font-bold text-[#d3ff00] tabular-nums">
            {formatEuroPrice(props.totalPrice)}
          </span>
        </div>
      </div>
    </div>
  );
}

export function GiftIncludedTreatments(props: {
  isEn: boolean;
  treatments: AiGiftProposalTreatment[];
  onRemove: (index: number) => void;
}) {
  return (
    <Show when={props.treatments.length > 0}>
      <div>
        <p class="mb-2 text-[11px] font-semibold tracking-wider text-stone-400 uppercase">
          {props.isEn ? "Included treatments" : "Tratamientos incluidos"}
        </p>
        <div class="space-y-1.5">
          <For each={props.treatments}>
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
                    onClick={() => props.onRemove(idx())}
                    aria-label={props.isEn ? "Remove treatment" : "Quitar tratamiento"}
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
  );
}

export function GiftCreditSelector(props: {
  isEn: boolean;
  credit: number;
  onCreditChange: (amount: number) => void;
}) {
  const handleCustomInput = (rawValue: string) => {
    const parsed = Number(rawValue);
    const sanitized =
      Number.isFinite(parsed) && parsed >= 0 ? Math.min(2000, Math.round(parsed)) : 0;
    props.onCreditChange(sanitized);
  };

  return (
    <div>
      <p class="mb-2 text-[11px] font-semibold tracking-wider text-stone-400 uppercase">
        {props.isEn ? "Flexible credit balance" : "Saldo libre adicional"}
      </p>
      <div class="flex flex-wrap items-center gap-1.5">
        <For each={CREDIT_PRESETS}>
          {(amount) => (
            <button
              type="button"
              onClick={() => props.onCreditChange(amount)}
              class={`cursor-pointer rounded-lg border px-2.5 py-1.5 text-xs font-semibold tabular-nums transition-colors ${
                props.credit === amount
                  ? "border-[#d3ff00] bg-[#d3ff00] text-[#111111]"
                  : "border-white/12 bg-white/5 text-stone-200 hover:border-white/30 hover:bg-white/10"
              }`}
            >
              {amount === 0 ? (props.isEn ? "None" : "Sin saldo") : `${amount} €`}
            </button>
          )}
        </For>
        <input
          type="number"
          min={0}
          max={2000}
          step={5}
          value={props.credit}
          onInput={(e) => handleCustomInput(e.currentTarget.value)}
          aria-label={props.isEn ? "Custom credit EUR" : "Saldo personalizado en euros"}
          class="h-8 w-20 rounded-lg border border-white/15 bg-black/30 px-2 text-xs text-white focus:border-[#d3ff00] focus:outline-none"
        />
      </div>
    </div>
  );
}

export function GiftDedicationFields(props: {
  isEn: boolean;
  recipientName: string;
  message: string;
  onRecipientChange: (value: string) => void;
  onMessageChange: (value: string) => void;
}) {
  return (
    <div class="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
      <label class="block">
        <span class="mb-1 block text-[11px] font-medium text-stone-400">
          {props.isEn ? "Recipient name" : "Nombre de quien lo recibe"}
        </span>
        <input
          type="text"
          maxLength={80}
          value={props.recipientName}
          onInput={(e) => props.onRecipientChange(e.currentTarget.value)}
          placeholder={props.isEn ? "e.g. Laura" : "Ej. Laura"}
          class="w-full rounded-xl border border-white/12 bg-black/30 px-3 py-2 text-xs text-white placeholder-stone-500 focus:border-[#d3ff00]/60 focus:outline-none"
        />
      </label>
      <label class="block">
        <span class="mb-1 block text-[11px] font-medium text-stone-400">
          {props.isEn ? "Dedication message" : "Dedicatoria"}
        </span>
        <input
          type="text"
          maxLength={240}
          value={props.message}
          onInput={(e) => props.onMessageChange(e.currentTarget.value)}
          placeholder={
            props.isEn ? "Enjoy your beauty moment!" : "¡Disfruta de tu momento de belleza!"
          }
          class="w-full rounded-xl border border-white/12 bg-black/30 px-3 py-2 text-xs text-white placeholder-stone-500 focus:border-[#d3ff00]/60 focus:outline-none"
        />
      </label>
    </div>
  );
}

export function GiftCardActions(props: {
  isEn: boolean;
  addedToCart: boolean;
  canSubmit: boolean;
  totalPrice: number;
  onCustomize: () => void;
  onAddToCart: () => void;
  onGoToCheckout: () => void;
}) {
  return (
    <Show
      when={!props.addedToCart}
      fallback={
        <div class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#56ab29]/50 bg-[#56ab29]/15 p-3">
          <span class="text-xs font-semibold text-[#d3ff00]">
            ✓ {props.isEn ? "Gift card added to your bag!" : "¡Tarjeta regalo añadida a tu cesta!"}
          </span>
          <button
            type="button"
            onClick={() => props.onGoToCheckout()}
            class="cursor-pointer rounded-xl bg-[#56ab29] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#3f821c]"
          >
            {props.isEn ? "Go to checkout →" : "Finalizar compra →"}
          </button>
        </div>
      }
    >
      <div class="flex flex-wrap items-center gap-2 pt-1">
        <button
          type="button"
          onClick={() => props.onCustomize()}
          class="flex-1 cursor-pointer rounded-xl border border-white/15 bg-white/5 px-3 py-2.5 text-center text-xs font-medium text-stone-200 transition-colors hover:border-white/30 hover:bg-white/10 hover:text-white"
        >
          {props.isEn ? "Customize more →" : "Personalizar más →"}
        </button>
        <button
          type="button"
          disabled={!props.canSubmit}
          onClick={() => props.onAddToCart()}
          class="flex-1 cursor-pointer rounded-xl bg-gradient-to-r from-[#56ab29] to-[#469120] px-3.5 py-2.5 text-center text-xs font-bold text-white shadow-[0_6px_18px_rgba(86,171,41,0.25)] transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45"
        >
          {props.isEn
            ? `Add gift (${formatEuroPrice(props.totalPrice)})`
            : `Añadir regalo (${formatEuroPrice(props.totalPrice)})`}
        </button>
      </div>
    </Show>
  );
}
