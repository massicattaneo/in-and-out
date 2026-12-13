import { RouterContext } from "@solidjs/router";
import { batch, useContext } from "solid-js";
import { useCustomerPlatform } from "../CustomerHomePage";
import { useAuth } from "./authStore";
import { useBeautyParties } from "./beautyPartiesStore";
import { useBonuses } from "./bonusesStore";
import { persistPreferredLocale, useLocale, type Locale } from "./i18n";
import { useProducts } from "./productsStore";
import { buildAlternateLocalePath } from "./treatmentHelpers";
import { useTreatments } from "./treatmentsStore";

/** Returns a handler that switches the active locale, persists preference, syncs router URL, and updates signed-in user profile locale. */
export function useLocaleSwitch(): (next: Locale) => void {
  const { setLocale } = useLocale();
  const auth = useAuth();
  const platform = useCustomerPlatform();
  const { treatments } = useTreatments();
  const { products } = useProducts();
  const { beautyParties } = useBeautyParties();
  const { bonuses } = useBonuses();
  const router = useContext(RouterContext);

  return (next: Locale) => {
    persistPreferredLocale(next);
    batch(() => {
      setLocale(next);
      if (router) {
        const currentFull = `${router.location.pathname}${router.location.search}${router.location.hash}`;
        const nextPath = buildAlternateLocalePath(
          router.location.pathname,
          router.location.search,
          router.location.hash,
          next,
          treatments(),
          products(),
          beautyParties(),
          bonuses(),
        );
        if (nextPath !== currentFull) {
          router.navigatorFactory()(nextPath);
        }
      }
    });

    const currentUser = auth.user();
    const client = platform().apiClient;
    if (auth.authenticated() && currentUser && currentUser.preferredLocale !== next) {
      auth.setAuthenticatedUser({ ...currentUser, preferredLocale: next });
      const updateMutate = client?.account?.updateProfile?.mutate;
      if (typeof updateMutate === "function") {
        void updateMutate({
          name: currentUser.name,
          surname: currentUser.surname ?? "",
          phone: currentUser.phone ?? "",
          preferredLocale: next,
          notifications: currentUser.notifications ?? undefined,
        }).catch(() => {
          // Keep local preference even if background profile sync fails.
        });
      }
    }
  };
}
