import type { AuthSessionUser } from "@in-and-out/domain";
import { Button } from "@in-and-out/ui";
import { RouterContext } from "@solidjs/router";
import { createSignal, Show, useContext, type Accessor } from "solid-js";
import { useAuth } from "../authStore";
import { COPY, useLocale } from "../i18n";
import { BotanicalSageBackdrop } from "../PageHeroBanner";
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
    <div class="relative overflow-hidden rounded-3xl border border-[#1c2e16]/12 bg-[linear-gradient(116deg,#eff7ec_0%,#deeed7_42%,#c8e0bd_76%,#b4d4a6_100%)] p-5 text-[#142010] shadow-lg sm:p-7 md:p-9">
      <BotanicalSageBackdrop />
      <div class="relative flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
        <div>
          <p class="text-xs font-semibold tracking-[0.2em] text-[#2d6912] uppercase">
            {t(COPY.account.greeting)}
          </p>
          <h1 class="mt-1 text-2xl font-semibold tracking-tight text-[#142010] md:text-3xl">
            {props.user().name} {props.user().surname ?? ""}
          </h1>
          <p class="mt-1 text-sm text-[#283823]">{props.user().email}</p>
          <div class="mt-3 flex flex-wrap items-center gap-2">
            <Show
              when={props.user().emailVerified}
              fallback={
                <span class="rounded-full border border-amber-600/25 bg-amber-100/90 px-3 py-1 text-xs font-medium text-amber-900">
                  {t(COPY.account.unverifiedBadge)}
                </span>
              }
            >
              <span class="rounded-full border border-[#56ab29]/30 bg-white/80 px-3 py-1 text-xs font-semibold text-[#2d6912] backdrop-blur-md">
                ✓ {t(COPY.account.verifiedBadge)}
              </span>
            </Show>
            <Show when={props.user().legacyUserId}>
              <span class="rounded-full border border-[#1c2e16]/12 bg-white/70 px-3 py-1 text-xs font-medium text-[#283823] backdrop-blur-md">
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
            class="border-[#1c2e16]/15 bg-white/75 text-[#142010] backdrop-blur-md hover:bg-white"
            onClick={() => props.onOpenQrModal()}
          >
            {t(COPY.account.showQrButton)}
          </Button>
          <Button
            variant="outline"
            class="border-[#1c2e16]/15 bg-white/75 text-[#142010] backdrop-blur-md hover:bg-white"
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
          class="relative mt-6 flex flex-col gap-3 rounded-2xl border border-[#1c2e16]/12 bg-white/80 p-4 backdrop-blur-md sm:flex-row sm:items-center"
        >
          <div class="flex-1 text-xs text-[#283823]">
            {t(COPY.account.verifyOtpPrompt)} ({props.user().email})
          </div>
          <input
            type="text"
            inputmode="numeric"
            required
            value={verifyOtpCode()}
            onInput={(e) => setVerifyOtpCode(e.currentTarget.value)}
            placeholder="123456"
            class="w-full rounded-xl border border-[#1c2e16]/15 bg-white px-3 py-2 text-center font-mono text-sm tracking-widest text-[#142010] focus:border-[#56ab29] focus:outline-none sm:w-36"
          />
          <Button variant="brand" type="submit" disabled={verifying()}>
            {t(COPY.account.verifyConfirmButton)}
          </Button>
        </form>
      </Show>
      <Show when={verifyError()}>
        {(err) => <p class="relative mt-3 text-xs font-medium text-rose-700">{err()}</p>}
      </Show>
    </div>
  );
}
