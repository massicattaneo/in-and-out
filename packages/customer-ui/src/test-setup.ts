import { beforeEach } from "vitest";
import { FEEDBACK_DISMISSED_STORAGE_KEY } from "./desktop/AppointmentFeedbackModal";
import { CART_ITEMS_STORAGE_KEY } from "./desktop/cartStore";
import { PREFERRED_LOCALE_COOKIE_NAME, PREFERRED_LOCALE_STORAGE_KEY } from "./desktop/i18n";
import { WELCOME_PRIVACY_STORAGE_KEY } from "./desktop/WelcomePrivacyModal";

// Default existing page/component tests to an already-accepted welcome state;
// WelcomePrivacyModal.test.tsx clears these keys to verify first-access behavior.
beforeEach(() => {
  if (typeof window !== "undefined") {
    window.localStorage.setItem(
      WELCOME_PRIVACY_STORAGE_KEY,
      JSON.stringify({ accepted: true, locale: "es" }),
    );
    window.localStorage.removeItem(PREFERRED_LOCALE_STORAGE_KEY);
    window.localStorage.removeItem(FEEDBACK_DISMISSED_STORAGE_KEY);
    window.localStorage.removeItem(CART_ITEMS_STORAGE_KEY);
  }
  if (typeof document !== "undefined") {
    document.cookie = `${PREFERRED_LOCALE_COOKIE_NAME}=; path=/; max-age=0`;
  }
});
