import { InOutLogo } from "@in-and-out/ui";
import { createSignal, For, Show, Suspense } from "solid-js";
import { useCustomerPlatform } from "../CustomerHomePage";
import { getCenterDisplayName, getCenterSectionHref, getCenterTodayHours } from "./centerHelpers";
import { useCenters } from "./centersStore";
import { COPY, useLocale } from "./i18n";
import { getBeautyPartiesBasePath } from "./beautyPartyHelpers";
import { getProductsBasePath } from "./productHelpers";
import {
  getBonusesBasePath,
  getCareersBasePath,
  getCommentsBasePath,
  getGiftBasePath,
  getLocaleBasePath,
  getNewsletterBasePath,
  getPrivacyBasePath,
  getTermsBasePath,
  getTreatmentsBasePath,
} from "./treatmentHelpers";

type FooterNewsletterState = "idle" | "submitting" | "subscribed" | "pending" | "error";

/** Full multi-column desktop footer with Málaga studios, navigation, newsletter, and legal details. */
export function DesktopFooter() {
  const platform = useCustomerPlatform();
  const { locale, t } = useLocale();
  const { centers, selectCenter } = useCenters();
  const [email, setEmail] = createSignal("");
  const [status, setStatus] = createSignal<FooterNewsletterState>("idle");

  const handleSubscribe = async (event: SubmitEvent) => {
    event.preventDefault();
    const trimmed = email().trim();
    if (!trimmed || status() === "submitting") return;

    setStatus("submitting");
    const subscribeMutation = platform().apiClient?.newsletter?.subscribe?.mutate;
    if (!subscribeMutation) {
      setStatus("pending");
      setEmail("");
      return;
    }

    try {
      const response = await subscribeMutation({
        email: trimmed,
        locale: locale(),
        source: "footer",
      });
      setStatus(response.status === "subscribed" ? "subscribed" : "pending");
      setEmail("");
    } catch {
      setStatus("error");
    }
  };

  return (
    <footer class="bg-[#111111] text-[#eeeeee]">
      <div class="mx-auto max-w-7xl px-6 py-16 xl:px-8">
        <div class="grid grid-cols-1 gap-12 md:grid-cols-2 lg:grid-cols-12">
          <div class="lg:col-span-4">
            <InOutLogo tone="light" size="md" />
            <p class="mt-4 max-w-sm text-sm leading-relaxed text-stone-400">
              {t(COPY.footer.tagline)}
            </p>
            <a
              href={getCommentsBasePath(locale())}
              class="mt-6 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-xs text-stone-200 transition-colors hover:border-[#d3ff00]/50 hover:text-white"
            >
              <span class="text-[#d3ff00]">★★★★★</span>
              <span>4.9 · Málaga</span>
            </a>
          </div>

          <div class="lg:col-span-2">
            <h3 class="text-xs font-semibold tracking-widest text-stone-400 uppercase">
              {t(COPY.footer.exploreTitle)}
            </h3>
            <ul class="mt-4 space-y-2.5 text-sm text-stone-300">
              <li>
                <a
                  href={getTreatmentsBasePath(locale())}
                  class="transition-colors hover:text-[#56ab29]"
                >
                  {t(COPY.nav.treatments)}
                </a>
              </li>
              <li>
                <a
                  href={getBonusesBasePath(locale())}
                  class="transition-colors hover:text-[#56ab29]"
                >
                  {t(COPY.nav.bonuses)}
                </a>
              </li>
              <li>
                <a
                  href={`${getLocaleBasePath(locale())}#promotions`}
                  class="transition-colors hover:text-[#56ab29]"
                >
                  {t(COPY.promos.eyebrow)}
                </a>
              </li>
              <li>
                <a
                  href={getProductsBasePath(locale())}
                  class="transition-colors hover:text-[#56ab29]"
                >
                  {t(COPY.nav.shop)}
                </a>
              </li>
              <li>
                <a href={getGiftBasePath(locale())} class="transition-colors hover:text-[#56ab29]">
                  {t(COPY.nav.gift)}
                </a>
              </li>
              <li>
                <a
                  href={getBeautyPartiesBasePath(locale())}
                  class="transition-colors hover:text-[#56ab29]"
                >
                  Beauty Parties
                </a>
              </li>
              <li>
                <a
                  href={getCommentsBasePath(locale())}
                  class="transition-colors hover:text-[#56ab29]"
                >
                  {t(COPY.nav.comments)}
                </a>
              </li>
              <li>
                <a
                  href={getCareersBasePath(locale())}
                  class="transition-colors hover:text-[#56ab29]"
                >
                  {t(COPY.nav.careers)}
                </a>
              </li>
            </ul>
          </div>

          <div class="lg:col-span-3">
            <h3 class="text-xs font-semibold tracking-widest text-stone-400 uppercase">
              {t(COPY.footer.centersTitle)}
            </h3>
            <Suspense>
              <ul class="mt-4 space-y-3 text-sm">
                <For each={centers()}>
                  {(center) => {
                    const todayHours = () => getCenterTodayHours(center, locale());
                    return (
                      <li class="text-stone-300">
                        <a
                          href={getCenterSectionHref(center.id, locale())}
                          onClick={() => selectCenter(center.id, { syncUrl: true })}
                          class="font-medium text-white hover:text-[#56ab29]"
                        >
                          {getCenterDisplayName(center)}
                        </a>
                        <div class="text-xs text-stone-400">{center.address}</div>
                        <div class="text-xs text-stone-500">
                          {center.phone}
                          <Show when={todayHours()}>{(hours) => ` · ${hours()}`}</Show>
                        </div>
                      </li>
                    );
                  }}
                </For>
              </ul>
            </Suspense>
          </div>

          <div class="lg:col-span-3">
            <h3 class="text-xs font-semibold tracking-widest text-stone-400 uppercase">
              {t(COPY.footer.newsletterTitle)}
            </h3>
            <p class="mt-4 text-xs leading-relaxed text-stone-400">
              {t(COPY.footer.newsletterDesc)}
            </p>
            <Show
              when={status() !== "subscribed" && status() !== "pending"}
              fallback={
                <div class="mt-4 rounded-xl border border-[#56ab29]/40 bg-[#56ab29]/15 px-4 py-3 text-xs font-medium text-[#d3edc4]">
                  {status() === "subscribed"
                    ? t(COPY.footer.newsletterSuccess)
                    : t(COPY.footer.newsletterPending)}
                </div>
              }
            >
              <form onSubmit={handleSubscribe} class="mt-4 flex gap-2">
                <input
                  type="email"
                  required
                  value={email()}
                  onInput={(e) => {
                    setEmail(e.currentTarget.value);
                    if (status() === "error") setStatus("idle");
                  }}
                  placeholder={t(COPY.footer.newsletterPlaceholder)}
                  class="min-w-0 flex-1 rounded-xl border border-white/15 bg-white/8 px-3.5 py-2.5 text-xs text-white placeholder:text-stone-500 focus:border-[#56ab29] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={status() === "submitting"}
                  class="shrink-0 cursor-pointer rounded-xl bg-[#56ab29] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#36671b] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {status() === "submitting"
                    ? t(COPY.footer.newsletterSubmitting)
                    : t(COPY.footer.newsletterButton)}
                </button>
              </form>
              <Show when={status() === "error"}>
                <p class="mt-2 text-xs text-rose-300" role="alert">
                  {t(COPY.footer.newsletterError)}
                </p>
              </Show>
            </Show>
            <a
              href={getNewsletterBasePath(locale())}
              class="mt-3 inline-block text-[11px] text-stone-400 underline-offset-4 transition-colors hover:text-stone-200 hover:underline"
            >
              {t(COPY.footer.newsletterManageLink)}
            </a>
          </div>
        </div>

        <div class="mt-14 flex flex-col items-start justify-between gap-4 border-t border-white/10 pt-8 text-xs text-stone-400 md:flex-row md:items-center">
          <p>HIDIME BELLEZA S.L · 29002 Málaga · CIF B93140986</p>
          <div class="flex flex-wrap items-center gap-6">
            <a href={getPrivacyBasePath(locale())} class="transition-colors hover:text-white">
              {t(COPY.footer.privacy)}
            </a>
            <a href={getTermsBasePath(locale())} class="transition-colors hover:text-white">
              {t(COPY.footer.terms)}
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
