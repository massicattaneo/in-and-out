import {
  createContext,
  createMemo,
  createSignal,
  useContext,
  type Accessor,
  type ParentProps,
} from "solid-js";
import type { LocalizedText } from "./i18n";

export type CartItemKind = "product" | "treatment" | "bonus" | "gift";

export interface CartItem {
  id: string;
  kind: CartItemKind;
  title: LocalizedText;
  subtitle?: LocalizedText;
  price: number;
  image?: string;
  quantity: number;
}

interface CartContextValue {
  items: Accessor<CartItem[]>;
  isOpen: Accessor<boolean>;
  totalCount: Accessor<number>;
  subtotal: Accessor<number>;
  lastAddedId: Accessor<string | null>;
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
  lastAddedId: () => null,
  openDrawer: () => {},
  closeDrawer: () => {},
  addItem: () => {},
  updateQuantity: () => {},
  removeItem: () => {},
});

/** Manages shopping bag items and slide-over drawer state for the desktop web experience. */
export function CartProvider(props: ParentProps<{ initialItems?: CartItem[] }>) {
  const [items, setItems] = createSignal<CartItem[]>(props.initialItems ?? []);
  const [isOpen, setIsOpen] = createSignal(false);
  const [lastAddedId, setLastAddedId] = createSignal<string | null>(null);

  const totalCount = createMemo(() => items().reduce((sum, item) => sum + item.quantity, 0));
  const subtotal = createMemo(() =>
    items().reduce((sum, item) => sum + item.price * item.quantity, 0),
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
    lastAddedId,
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
