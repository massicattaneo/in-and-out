import { calculateBonusBundlePricing, type AppliedBonusDiscount } from "@in-and-out/domain/pricing";
import {
  createContext,
  createMemo,
  createSignal,
  onMount,
  useContext,
  type Accessor,
  type ParentProps,
  type Setter,
} from "solid-js";
import { isServer } from "solid-js/web";
import { useBonuses } from "./bonusesStore";
import type { LocalizedText } from "./i18n";

export type CartItemKind = "product" | "treatment" | "bonus" | "gift" | "beautyParty";

export interface GiftCartConfig {
  name: string;
  treatmentIds: string[];
  credit: number;
  message?: string;
}

export interface GiftDraft {
  activeStep: number;
  treatmentIds: string[];
  credit: number;
  name: string;
  message: string;
}

export const EMPTY_GIFT_DRAFT: GiftDraft = {
  activeStep: 0,
  treatmentIds: [],
  credit: 0,
  name: "",
  message: "",
};

const GIFT_DRAFT_STORAGE_KEY = "inandout.create-gift";

export interface CartItem {
  id: string;
  kind: CartItemKind;
  title: LocalizedText;
  subtitle?: LocalizedText;
  price: number;
  originalPrice?: number;
  appliedBonuses?: AppliedBonusDiscount[];
  image?: string;
  quantity: number;
  giftConfig?: GiftCartConfig;
}

interface CartContextValue {
  items: Accessor<CartItem[]>;
  isOpen: Accessor<boolean>;
  totalCount: Accessor<number>;
  subtotal: Accessor<number>;
  bundleDiscount: Accessor<number>;
  appliedBonuses: Accessor<AppliedBonusDiscount[]>;
  total: Accessor<number>;
  lastAddedId: Accessor<string | null>;
  giftDraft: Accessor<GiftDraft>;
  setGiftDraft: Setter<GiftDraft>;
  resetGiftDraft: () => void;
  openDrawer: () => void;
  closeDrawer: () => void;
  addItem: (item: Omit<CartItem, "quantity">, openOnAdd?: boolean) => void;
  updateQuantity: (id: string, delta: number) => void;
  removeItem: (id: string) => void;
}

const CartContext = createContext<CartContextValue>({
  items: () => [],
  isOpen: () => false,
  totalCount: () => 0,
  subtotal: () => 0,
  bundleDiscount: () => 0,
  appliedBonuses: () => [],
  total: () => 0,
  lastAddedId: () => null,
  giftDraft: () => EMPTY_GIFT_DRAFT,
  setGiftDraft: () => EMPTY_GIFT_DRAFT,
  resetGiftDraft: () => {},
  openDrawer: () => {},
  closeDrawer: () => {},
  addItem: () => {},
  updateQuantity: () => {},
  removeItem: () => {},
});

function persistGiftDraft(draft: GiftDraft) {
  if (isServer || typeof window === "undefined") return;
  try {
    window.localStorage.setItem(GIFT_DRAFT_STORAGE_KEY, JSON.stringify(draft));
  } catch {
    // Ignore storage quota or private browsing errors.
  }
}

/** Manages shopping bag items, slide-over drawer state, and gift card builder draft. */
export function CartProvider(
  props: ParentProps<{ initialItems?: CartItem[]; initialGiftDraft?: GiftDraft }>,
) {
  const { bonuses } = useBonuses();
  const [items, setItems] = createSignal<CartItem[]>(props.initialItems ?? []);
  const [isOpen, setIsOpen] = createSignal(false);
  const [lastAddedId, setLastAddedId] = createSignal<string | null>(null);
  const [giftDraft, setGiftDraftSignal] = createSignal<GiftDraft>(
    props.initialGiftDraft ?? { ...EMPTY_GIFT_DRAFT },
  );

  onMount(() => {
    if (isServer || typeof window === "undefined" || props.initialGiftDraft) return;
    try {
      const raw = window.localStorage.getItem(GIFT_DRAFT_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<GiftDraft> & { cart?: unknown };
      const treatmentIds = Array.isArray(parsed.treatmentIds)
        ? parsed.treatmentIds.filter((id): id is string => typeof id === "string")
        : Array.isArray(parsed.cart)
          ? parsed.cart.filter((id): id is string => typeof id === "string")
          : [];
      setGiftDraftSignal({
        activeStep:
          typeof parsed.activeStep === "number" && parsed.activeStep >= 0 && parsed.activeStep <= 2
            ? parsed.activeStep
            : 0,
        treatmentIds,
        credit: typeof parsed.credit === "number" && parsed.credit >= 0 ? parsed.credit : 0,
        name: typeof parsed.name === "string" ? parsed.name : "",
        message: typeof parsed.message === "string" ? parsed.message : "",
      });
    } catch {
      // Ignore malformed stored drafts.
    }
  });

  const setGiftDraft: Setter<GiftDraft> = (updater) => {
    const next =
      typeof updater === "function"
        ? (updater as (prev: GiftDraft) => GiftDraft)(giftDraft())
        : updater;
    setGiftDraftSignal(next);
    persistGiftDraft(next);
    return next;
  };

  const resetGiftDraft = () => {
    const fresh: GiftDraft = { ...EMPTY_GIFT_DRAFT, treatmentIds: [] };
    setGiftDraftSignal(fresh);
    persistGiftDraft(fresh);
  };

  const totalCount = createMemo(() => items().reduce((sum, item) => sum + item.quantity, 0));
  const subtotal = createMemo(
    () =>
      Math.round(items().reduce((sum, item) => sum + item.price * item.quantity, 0) * 100) / 100,
  );
  const treatmentBundlePricing = createMemo(() =>
    calculateBonusBundlePricing(
      items()
        .filter((item) => item.kind === "treatment")
        .map((item) => ({ id: item.id, unitPrice: item.price, quantity: item.quantity })),
      bonuses(),
    ),
  );
  const bundleDiscount = createMemo(() => treatmentBundlePricing().discount);
  const appliedBonuses = createMemo(() => treatmentBundlePricing().appliedBonuses);
  const total = createMemo(
    () => Math.round(Math.max(0, subtotal() - bundleDiscount()) * 100) / 100,
  );

  const addItem = (incoming: Omit<CartItem, "quantity">, openOnAdd = true) => {
    setItems((prev) => {
      const existing = prev.find((entry) => entry.id === incoming.id);
      if (existing) {
        return prev.map((entry) =>
          entry.id === incoming.id ? { ...entry, quantity: entry.quantity + 1 } : entry,
        );
      }
      return [...prev, { ...incoming, quantity: 1 }];
    });
    setLastAddedId(incoming.id);
    if (openOnAdd) {
      setIsOpen(true);
    }
  };

  const updateQuantity = (id: string, delta: number) => {
    setItems((prev) =>
      prev
        .map((entry) => (entry.id === id ? { ...entry, quantity: entry.quantity + delta } : entry))
        .filter((entry) => entry.quantity > 0),
    );
  };

  const removeItem = (id: string) => {
    setItems((prev) => prev.filter((entry) => entry.id !== id));
  };

  const value: CartContextValue = {
    items,
    isOpen,
    totalCount,
    subtotal,
    bundleDiscount,
    appliedBonuses,
    total,
    lastAddedId,
    giftDraft,
    setGiftDraft,
    resetGiftDraft,
    openDrawer: () => setIsOpen(true),
    closeDrawer: () => setIsOpen(false),
    addItem,
    updateQuantity,
    removeItem,
  };

  return <CartContext.Provider value={value}>{props.children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  return useContext(CartContext);
}
