import { Show } from "solid-js";
import { useAuth } from "./authStore";
import { COPY, useLocale } from "./i18n";
import { createNewsletterPageState } from "./newsletter/createNewsletterPageState";
import { NewsletterAccountStatusCard } from "./newsletter/NewsletterAccountStatusCard";
import { NewsletterGuestFormCard } from "./newsletter/NewsletterGuestFormCard";
import { NewsletterHeroSection } from "./newsletter/NewsletterHeroSection";
import { NewsletterTokenStatusCard } from "./newsletter/NewsletterTokenStatusCard";
import { SeoHead } from "./seo";
import { getNewsletterBasePath } from "./treatmentHelpers";

/** Public bilingual newsletter page handling double opt-in confirmation, token unsubscribe, and subscriber preferences. */
export function DesktopNewsletterPage() {
  const auth = useAuth();
  const { locale, t } = useLocale();
  const state = createNewsletterPageState();

  return (
    <div class="bg-[#eeeeee] text-[#111111]">
      <SeoHead
        title={t(COPY.newsletterPage.seoTitle)}
        description={t(COPY.newsletterPage.seoDescription)}
        canonicalPath={getNewsletterBasePath(locale())}
        alternates={{ es: "/es/newsletter", en: "/en/newsletter" }}
      />

      <NewsletterHeroSection />

      <section class="mx-auto max-w-3xl space-y-3 px-2 py-12 sm:space-y-6 sm:px-6 xl:px-8">
        <Show
          when={state.tokenPhase() === "none"}
          fallback={
            <NewsletterTokenStatusCard
              phase={state.tokenPhase()}
              email={state.tokenEmail()}
              onReset={state.resetTokenMode}
            />
          }
        >
          <Show when={auth.authenticated() && auth.user()}>
            {(user) => (
              <NewsletterAccountStatusCard
                userEmail={user().email}
                subscribed={state.accountSubscribed()}
                busy={state.accountBusy()}
                onToggle={() => void state.handleToggleAccountSubscription()}
              />
            )}
          </Show>

          <NewsletterGuestFormCard
            tab={state.tab()}
            email={state.email()}
            submitting={state.submitting()}
            result={state.guestResult()}
            onSelectTab={state.selectTab}
            onEmailInput={state.updateEmail}
            onSubmit={(event) => void state.handleGuestSubmit(event)}
          />
        </Show>
      </section>
    </div>
  );
}
