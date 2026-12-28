import { useCart } from "@in-and-out/customer-ui/desktop/cartStore";
import { COPY, useLocale } from "@in-and-out/customer-ui/desktop/i18n";
import { formatEuroPrice, getGiftBasePath } from "@in-and-out/customer-ui/desktop/treatmentHelpers";
import { createMemo, createSignal, untrack } from "solid-js";
import {
  GiftCardActions,
  GiftCardPreviewHeader,
  GiftCreditSelector,
  GiftDedicationFields,
  GiftIncludedTreatments,
} from "./AiGiftCardSections";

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

interface GiftCartItemDraft {
  treatments: AiGiftProposalTreatment[];
  credit: number;
  recipientName: string;
  message: string;
  totalPrice: number;
  isEn: boolean;
}

function formatGiftSummary(sessions: number, credit: number, lang: "es" | "en"): string {
  const parts: string[] = [];
  if (sessions > 0) {
    const unit =
      sessions === 1 ? COPY.giftPage.sessionSingle[lang] : COPY.giftPage.sessionPlural[lang];
    parts.push(`${sessions} ${unit}`);
  }
  if (credit > 0) {
    parts.push(`${COPY.giftPage.cartCreditLabel[lang]} ${formatEuroPrice(credit)}`);
  }
  return parts.join(" · ") || COPY.gift.previewLabel[lang];
}

function buildGiftCartItem(draft: GiftCartItemDraft) {
  const recipient =
    draft.recipientName.trim() ||
    (draft.isEn ? COPY.giftPage.defaultRecipient.en : COPY.giftPage.defaultRecipient.es);
  const sessions = draft.treatments.length;
  const uniqueId = `gift-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  return {
    id: uniqueId,
    kind: "gift" as const,
    title: {
      es: `${COPY.giftPage.cartGiftPrefix.es} ${recipient}`,
      en: `${COPY.giftPage.cartGiftPrefix.en} ${recipient}`,
    },
    subtitle: {
      es: formatGiftSummary(sessions, draft.credit, "es"),
      en: formatGiftSummary(sessions, draft.credit, "en"),
    },
    price: draft.totalPrice,
    image: "/assets/images/promo-editorial.jpg",
    giftConfig: {
      name: recipient,
      treatmentIds: draft.treatments.map((t) => t.id),
      credit: draft.credit,
      message: draft.message.trim() || undefined,
    },
  };
}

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

  const handleCreditChange = (amount: number) => {
    setCredit(amount);
    setAddedToCart(false);
  };

  const handleRecipientChange = (value: string) => {
    setRecipientName(value);
    setAddedToCart(false);
  };

  const handleMessageChange = (value: string) => {
    setMessage(value);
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
    cart.addItem(
      buildGiftCartItem({
        treatments: treatments(),
        credit: credit(),
        recipientName: recipientName(),
        message: message(),
        totalPrice: totalPrice(),
        isEn: isEn(),
      }),
      false,
    );
    setAddedToCart(true);
  };

  const checkoutPath = () => (isEn() ? "/en/checkout" : "/es/cesta");

  return (
    <div class="mt-4 w-full overflow-hidden rounded-2xl border border-[#1c2e16]/12 bg-white/94 text-[#142010] shadow-[0_12px_30px_rgba(20,32,16,0.1)] backdrop-blur-md">
      <GiftCardPreviewHeader
        isEn={isEn()}
        recipientName={recipientName()}
        message={message()}
        totalPrice={totalPrice()}
      />

      <div class="space-y-4 p-4 sm:p-5">
        <GiftIncludedTreatments
          isEn={isEn()}
          treatments={treatments()}
          onRemove={removeTreatment}
        />

        <GiftCreditSelector isEn={isEn()} credit={credit()} onCreditChange={handleCreditChange} />

        <GiftDedicationFields
          isEn={isEn()}
          recipientName={recipientName()}
          message={message()}
          onRecipientChange={handleRecipientChange}
          onMessageChange={handleMessageChange}
        />

        <GiftCardActions
          isEn={isEn()}
          addedToCart={addedToCart()}
          canSubmit={canSubmit()}
          totalPrice={totalPrice()}
          onCustomize={handleCustomizeInGiftPage}
          onAddToCart={handleAddGiftToCart}
          onGoToCheckout={() => props.onNavigate(checkoutPath())}
        />
      </div>
    </div>
  );
}
