import type { AuthSessionUser } from "@in-and-out/domain";
import { Button } from "@in-and-out/ui";
import { RouterContext } from "@solidjs/router";
import { createSignal, Show, useContext, type Accessor } from "solid-js";
import { useAuth } from "../authStore";
import { COPY, useLocale } from "../i18n";
import { getLoginBasePath } from "../treatmentHelpers";

export interface AccountHeaderBannerProps {
  user: Accessor<AuthSessionUser>;
  onOpenQrModal: () => void;
  onRefetchOverview: () => unknown;
}

export function AccountHeaderBanner(props: AccountHeaderBannerProps) {
  const { locale, t } = useLocale();
  const auth = useAuth();
  const router = useContext(RouterContext);

  const [verifyOtpOpen, setVerifyOtpOpen] = createSignal(false);
  const [verifyOtpCode, setVerifyOtpCode] = createSignal("");
  const [verifyError, setVerifyError] = createSignal<string | null>(null);
  const [verifying, setVerifying] = createSignal(false);

  const handleRequestEmailVerification = async () => {
    const currentUser = auth.user();
    const client = auth.authClient();
    if (!currentUser || !client) return;

    setVerifyError(null);
    setVerifying(true);
    try {
      const res = await client.emailOtp.sendVerificationOtp({
        email: currentUser.email,
        type: "email-verification",
      });
      if (res.error) {
        setVerifyError(res.error.message || t(COPY.auth.errors.generic));
        return;
      }
      setVerifyOtpOpen(true);
    } catch {
      setVerifyError(t(COPY.auth.errors.generic));
    } finally {
      setVerifying(false);
    }
  };

  const handleConfirmEmailVerification = async (event: Event) => {
    event.preventDefault();
    const currentUser = auth.user();
    const client = auth.authClient();
    if (!currentUser || !client) return;

    setVerifyError(null);
    setVerifying(true);
    try {
      const res = await client.emailOtp.verifyEmail({
        email: currentUser.email,
        otp: verifyOtpCode().trim(),
      });
      if (res.error) {
        setVerifyError(res.error.message || t(COPY.auth.errors.generic));
        return;
      }
      setVerifyOtpOpen(false);
      setVerifyOtpCode("");
      await auth.refetch();
      await props.onRefetchOverview();
    } catch {
      setVerifyError(t(COPY.auth.errors.generic));
    } finally {
      setVerifying(false);
    }
  };

  const handleSignOut = async () => {
    await auth.signOut();
    if (router) {
      router.navigatorFactory()(getLoginBasePath(locale()));
    }
  };

  return (
    <div class="rounded-3xl bg-[#111111] p-5 text-white shadow-xl sm:p-7 md:p-9">
      <div class="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
        <div>
          <p class="text-xs font-semibold tracking-[0.2em] text-[#d3ff00] uppercase">
            {t(COPY.account.greeting)}
          </p>
          <h1 class="mt-1 text-2xl font-semibold tracking-tight md:text-3xl">
            {props.user().name} {props.user().surname ?? ""}
          </h1>
          <p class="mt-1 text-sm text-stone-300">{props.user().email}</p>
          <div class="mt-3 flex flex-wrap items-center gap-2">
            <Show
              when={props.user().emailVerified}
              fallback={
                <span class="rounded-full bg-amber-500/20 px-3 py-1 text-xs font-medium text-amber-200">
                  {t(COPY.account.unverifiedBadge)}
                </span>
              }
            >
              <span class="rounded-full bg-[#56ab29]/25 px-3 py-1 text-xs font-medium text-[#d3edc4]">
                ✓ {t(COPY.account.verifiedBadge)}
              </span>
            </Show>
            <Show when={props.user().legacyUserId}>
              <span class="rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-stone-200">
                ✦ {t(COPY.account.legacyLinkedBadge)}
              </span>
            </Show>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-3">
          <Show when={!props.user().emailVerified}>
            <Button variant="brand" disabled={verifying()} onClick={handleRequestEmailVerification}>
              {t(COPY.account.verifyNowButton)}
            </Button>
          </Show>
          <Button
            variant="outline"
            class="border-white/25 bg-white/5 text-white hover:bg-white/15"
            onClick={() => props.onOpenQrModal()}
          >
            {t(COPY.account.showQrButton)}
          </Button>
          <Button
            variant="outline"
            class="border-white/25 bg-white/5 text-white hover:bg-white/15"
            onClick={() => {
              void handleSignOut();
            }}
          >
            {t(COPY.auth.signOut)}
          </Button>
        </div>
      </div>

      <Show when={verifyOtpOpen()}>
        <form
          onSubmit={handleConfirmEmailVerification}
          class="mt-6 flex flex-col gap-3 rounded-2xl border border-white/15 bg-white/8 p-4 sm:flex-row sm:items-center"
        >
          <div class="flex-1 text-xs text-[#d3edc4]">
            {t(COPY.account.verifyOtpPrompt)} ({props.user().email})
          </div>
          <input
            type="text"
            inputmode="numeric"
            required
            value={verifyOtpCode()}
            onInput={(e) => setVerifyOtpCode(e.currentTarget.value)}
            placeholder="123456"
            class="w-full rounded-xl border border-white/20 bg-black/30 px-3 py-2 text-center font-mono text-sm tracking-widest text-white focus:border-[#56ab29] focus:outline-none sm:w-36"
          />
          <Button variant="brand" type="submit" disabled={verifying()}>
            {t(COPY.account.verifyConfirmButton)}
          </Button>
        </form>
      </Show>
      <Show when={verifyError()}>{(err) => <p class="mt-3 text-xs text-rose-300">{err()}</p>}</Show>
    </div>
  );
}
