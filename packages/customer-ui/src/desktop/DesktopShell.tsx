import type { ParentProps } from "solid-js";
import { CartDrawer } from "./CartDrawer";
import { CartProvider } from "./cartStore";
import { DesktopFooter } from "./DesktopFooter";
import { DesktopHeader } from "./DesktopHeader";
import { LocaleProvider, type Locale } from "./i18n";
import { MobileBottomBar } from "./MobileBottomBar";

export interface DesktopShellProps extends ParentProps {
  initialLocale?: Locale;
  onBookClick?: () => void;
  onAccountClick?: () => void;
  onCheckoutClick?: () => void;
}

/** Root desktop web layout combining locale context, cart state, sticky header, main viewport, footer, mobile bottom bar, and slide-over bag. */
export function DesktopShell(props: DesktopShellProps) {
  return (
    <LocaleProvider initialLocale={props.initialLocale}>
      <CartProvider>
        <div
          id="top"
          class="flex min-h-dvh flex-col bg-[#eeeeee] pb-[calc(4.25rem+env(safe-area-inset-bottom))] text-[#111111] lg:pb-0"
        >
          <DesktopHeader onBookClick={props.onBookClick} onAccountClick={props.onAccountClick} />
          <main class="flex-1">{props.children}</main>
          <DesktopFooter />
          <MobileBottomBar onBookClick={props.onBookClick} onAccountClick={props.onAccountClick} />
          <CartDrawer onCheckoutClick={props.onCheckoutClick} />
        </div>
      </CartProvider>
    </LocaleProvider>
  );
}
