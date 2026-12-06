import { Button, InOutLogo } from "@in-and-out/ui";
import { RouterContext } from "@solidjs/router";
import { createMemo, createSignal, For, Show, Suspense, useContext } from "solid-js";
import { isServer } from "solid-js/web";
import { useAuth } from "./authStore";
import { COPY, useLocale } from "./i18n";
import { SeoHead } from "./seo";
import {
  getAccountBasePath,
  getLocaleBasePath,
  getLoginBasePath,
  sanitizeInternalRedirect,
} from "./treatmentHelpers";

export type AuthTabMode = "otp" | "password" | "register";

export interface DesktopAuthPageProps {
  initialMode?: AuthTabMode;
}

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

function getApiErrorMessage(err: unknown): string {
  if (!err || typeof err !== "object") return "";
  if ("message" in err && typeof err.message === "string") return err.message;
  if ("code" in err && typeof err.code === "string") return err.code;
  return "";
}

/** Branded client authentication page supporting Email OTP, Email+Password, Registration, Password Reset, and OAuth. */
export function DesktopAuthPage(props: DesktopAuthPageProps) {
  const { locale, t } = useLocale();
  const auth = useAuth();
  const router = useContext(RouterContext);

  const [mode, setMode] = createSignal<AuthTabMode>(props.initialMode ?? "otp");
  const [email, setEmail] = createSignal("");
  const [password, setPassword] = createSignal("");
  const [name, setName] = createSignal("");
  const [surname, setSurname] = createSignal("");
  const [phone, setPhone] = createSignal("");
  const [privacyAccepted, setPrivacyAccepted] = createSignal(false);

  const [otpCode, setOtpCode] = createSignal("");
  const [otpSent, setOtpSent] = createSignal(false);

  const [forgotMode, setForgotMode] = createSignal(false);
  const [resetOtpSent, setResetOtpSent] = createSignal(false);
  const [resetOtpCode, setResetOtpCode] = createSignal("");
  const [newPassword, setNewPassword] = createSignal("");

  const [submitting, setSubmitting] = createSignal(false);
  const [errorMessage, setErrorMessage] = createSignal<string | null>(null);
  const [statusMessage, setStatusMessage] = createSignal<string | null>(null);
  const [showLegacyOtpShortcut, setShowLegacyOtpShortcut] = createSignal(false);

  const redirectTarget = createMemo(() => {
    const search =
      router?.location.search ??
      (!isServer && typeof window !== "undefined" ? window.location.search : "");
    const raw = new URLSearchParams(search).get("redirect");
    return sanitizeInternalRedirect(raw, getAccountBasePath(locale()));
  });

  const navigateAfterLogin = () => {
    const target = redirectTarget();
    if (router) {
      router.navigatorFactory()(target);
      return;
    }
    if (!isServer && typeof window !== "undefined") {
      window.location.assign(target);
    }
  };

  const resetMessages = () => {
    setErrorMessage(null);
    setStatusMessage(null);
    setShowLegacyOtpShortcut(false);
  };

  const switchMode = (next: AuthTabMode) => {
    setMode(next);
    setForgotMode(false);
    setResetOtpSent(false);
    setOtpSent(false);
    resetMessages();
  };

  const handleSendOtp = async (event: Event) => {
    event.preventDefault();
    resetMessages();
    const cleanEmail = email().trim().toLowerCase();
    if (!isValidEmail(cleanEmail)) {
      setErrorMessage(t(COPY.auth.errors.invalidEmail));
      return;
    }

    const client = auth.authClient();
    if (!client) {
      setErrorMessage(t(COPY.auth.errors.generic));
      return;
    }

    setSubmitting(true);
    try {
      const res = await client.emailOtp.sendVerificationOtp({
        email: cleanEmail,
        type: "sign-in",
      });
      if (res.error) {
        setErrorMessage(res.error.message || t(COPY.auth.errors.generic));
        return;
      }
      setEmail(cleanEmail);
      setOtpSent(true);
    } catch {
      setErrorMessage(t(COPY.auth.errors.generic));
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async (event: Event) => {
    event.preventDefault();
    resetMessages();
    const cleanEmail = email().trim().toLowerCase();
    const cleanOtp = otpCode().trim();
    if (!isValidEmail(cleanEmail)) {
      setErrorMessage(t(COPY.auth.errors.invalidEmail));
      return;
    }
    if (cleanOtp.length < 4) {
      setErrorMessage(t(COPY.auth.errors.invalidOtp));
      return;
    }

    const client = auth.authClient();
    if (!client) {
      setErrorMessage(t(COPY.auth.errors.generic));
      return;
    }

    setSubmitting(true);
    try {
      const res = await client.signIn.emailOtp({
        email: cleanEmail,
        otp: cleanOtp,
      });
      if (res.error) {
        setErrorMessage(res.error.message || t(COPY.auth.errors.generic));
        return;
      }
      await auth.refetch();
      navigateAfterLogin();
    } catch {
      setErrorMessage(t(COPY.auth.errors.generic));
    } finally {
      setSubmitting(false);
    }
  };

  const handlePasswordSignIn = async (event: Event) => {
    event.preventDefault();
    resetMessages();
    const cleanEmail = email().trim().toLowerCase();
    if (!isValidEmail(cleanEmail)) {
      setErrorMessage(t(COPY.auth.errors.invalidEmail));
      return;
    }
    if (password().length < 8) {
      setErrorMessage(t(COPY.auth.errors.invalidPassword));
      return;
    }

    const client = auth.authClient();
    if (!client) {
      setErrorMessage(t(COPY.auth.errors.generic));
      return;
    }

    setSubmitting(true);
    try {
      const res = await client.signIn.email({
        email: cleanEmail,
        password: password(),
      });
      if (res.error) {
        setErrorMessage(res.error.message || t(COPY.auth.errors.generic));
        return;
      }
      await auth.refetch();
      navigateAfterLogin();
    } catch {
      setErrorMessage(t(COPY.auth.errors.generic));
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestResetOtp = async (event: Event) => {
    event.preventDefault();
    resetMessages();
    const cleanEmail = email().trim().toLowerCase();
    if (!isValidEmail(cleanEmail)) {
      setErrorMessage(t(COPY.auth.errors.invalidEmail));
      return;
    }

    const client = auth.authClient();
    if (!client) {
      setErrorMessage(t(COPY.auth.errors.generic));
      return;
    }

    setSubmitting(true);
    try {
      const res = await client.emailOtp.requestPasswordReset({
        email: cleanEmail,
      });
      if (res.error) {
        setErrorMessage(res.error.message || t(COPY.auth.errors.generic));
        return;
      }
      setEmail(cleanEmail);
      setResetOtpSent(true);
    } catch {
      setErrorMessage(t(COPY.auth.errors.generic));
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmResetPassword = async (event: Event) => {
    event.preventDefault();
    resetMessages();
    const cleanEmail = email().trim().toLowerCase();
    const cleanOtp = resetOtpCode().trim();
    if (!isValidEmail(cleanEmail)) {
      setErrorMessage(t(COPY.auth.errors.invalidEmail));
      return;
    }
    if (cleanOtp.length < 4) {
      setErrorMessage(t(COPY.auth.errors.invalidOtp));
      return;
    }
    if (newPassword().length < 8) {
      setErrorMessage(t(COPY.auth.errors.invalidPassword));
      return;
    }

    const client = auth.authClient();
    if (!client) {
      setErrorMessage(t(COPY.auth.errors.generic));
      return;
    }

    setSubmitting(true);
    try {
      const resetRes = await client.emailOtp.resetPassword({
        email: cleanEmail,
        otp: cleanOtp,
        password: newPassword(),
      });
      if (resetRes.error) {
        setErrorMessage(resetRes.error.message || t(COPY.auth.errors.generic));
        return;
      }

      const signInRes = await client.signIn.email({
        email: cleanEmail,
        password: newPassword(),
      });
      if (!signInRes.error) {
        await auth.refetch();
        navigateAfterLogin();
        return;
      }

      setForgotMode(false);
      setResetOtpSent(false);
      setStatusMessage(t(COPY.auth.resetSuccessNotice));
    } catch {
      setErrorMessage(t(COPY.auth.errors.generic));
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (event: Event) => {
    event.preventDefault();
    resetMessages();
    const cleanName = name().trim();
    const cleanEmail = email().trim().toLowerCase();

    if (!cleanName) {
      setErrorMessage(t(COPY.auth.errors.invalidName));
      return;
    }
    if (!isValidEmail(cleanEmail)) {
      setErrorMessage(t(COPY.auth.errors.invalidEmail));
      return;
    }
    if (password().length < 8) {
      setErrorMessage(t(COPY.auth.errors.invalidPassword));
      return;
    }
    if (!privacyAccepted()) {
      setErrorMessage(t(COPY.auth.errors.privacyRequired));
      return;
    }

    const client = auth.authClient();
    if (!client) {
      setErrorMessage(t(COPY.auth.errors.generic));
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        email: cleanEmail,
        password: password(),
        name: cleanName,
        surname: surname().trim(),
        phone: phone().trim(),
        preferredLocale: locale(),
      } as Parameters<typeof client.signUp.email>[0];

      const res = await client.signUp.email(payload);
      if (res.error) {
        const msg = getApiErrorMessage(res.error);
        if (msg.includes("ACCOUNT_EXISTS_USE_OTP_OR_RESET")) {
          setErrorMessage(t(COPY.auth.errors.legacyAccountExists));
          setShowLegacyOtpShortcut(true);
          return;
        }
        setErrorMessage(msg || t(COPY.auth.errors.generic));
        return;
      }

      await auth.refetch();
      navigateAfterLogin();
    } catch {
      setErrorMessage(t(COPY.auth.errors.generic));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSocialLogin = async (provider: "google" | "apple") => {
    resetMessages();
    const client = auth.authClient();
    if (!client) {
      setErrorMessage(t(COPY.auth.errors.generic));
      return;
    }

    const origin = !isServer && typeof window !== "undefined" ? window.location.origin : "";
    const callbackURL = origin ? `${origin}${redirectTarget()}` : redirectTarget();

    setSubmitting(true);
    try {
      const res = await client.signIn.social({
        provider,
        callbackURL,
      });
      if (res.error) {
        setErrorMessage(res.error.message || t(COPY.auth.errors.generic));
      }
    } catch {
      setErrorMessage(t(COPY.auth.errors.generic));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <SeoHead
        title={t(COPY.auth.seoTitle)}
        description={t(COPY.auth.seoDescription)}
        canonicalPath={getLoginBasePath(locale())}
        alternates={{ es: "/es/acceso", en: "/en/login" }}
      />

      <section class="relative overflow-hidden bg-[#eeeeee] py-10 md:py-16">
        <div
          class="pointer-events-none absolute -top-24 right-0 h-80 w-80 rounded-full bg-[#d3edc4]/60 blur-3xl"
          aria-hidden="true"
        />
        <div
          class="pointer-events-none absolute -bottom-24 left-0 h-80 w-80 rounded-full bg-[#feaeff]/35 blur-3xl"
          aria-hidden="true"
        />

        <div class="relative mx-auto grid max-w-[1200px] grid-cols-1 gap-8 px-6 lg:grid-cols-[1fr_1.05fr] lg:items-start xl:px-8">
          {/* Editorial brand column */}
          <div class="rounded-3xl bg-[#111111] p-8 text-[#eeeeee] shadow-xl md:p-10">
            <InOutLogo tone="light" size="sm" />
            <p class="mt-6 text-xs font-semibold tracking-[0.2em] text-[#d3ff00] uppercase">
              {t(COPY.auth.eyebrow)}
            </p>
            <h1 class="mt-3 text-3xl leading-tight font-semibold tracking-tight text-white md:text-4xl">
              {t(COPY.auth.title)}
            </h1>
            <p class="mt-3 text-sm leading-relaxed text-stone-300 md:text-base">
              {t(COPY.auth.subtitle)}
            </p>

            <div class="mt-7 rounded-2xl border border-[#56ab29]/40 bg-[#56ab29]/12 p-4">
              <div class="text-xs font-semibold tracking-wider text-[#d3edc4] uppercase">
                {t(COPY.auth.legacyBannerTitle)}
              </div>
              <p class="mt-1.5 text-xs leading-relaxed text-stone-200">
                {t(COPY.auth.legacyBannerBody)}
              </p>
            </div>

            <div class="mt-8 space-y-4">
              <For each={COPY.auth.benefits}>
                {(item) => (
                  <div class="flex items-start gap-3">
                    <span
                      class="mt-1 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#56ab29]/25 text-xs font-bold text-[#d3ff00]"
                      aria-hidden="true"
                    >
                      ✓
                    </span>
                    <div>
                      <div class="text-sm font-semibold text-white">{t(item.title)}</div>
                      <div class="text-xs leading-relaxed text-stone-400">{t(item.desc)}</div>
                    </div>
                  </div>
                )}
              </For>
            </div>

            <div class="mt-8 border-t border-white/10 pt-5 text-xs text-stone-400">
              <a
                href={getLocaleBasePath(locale())}
                class="inline-flex items-center gap-1.5 font-medium text-stone-200 transition-colors hover:text-[#d3ff00]"
              >
                ← {t(COPY.cart.continueShopping)}
              </a>
            </div>
          </div>

          {/* Interactive Auth Card */}
          <div class="rounded-3xl border border-stone-200 bg-white p-6 shadow-xl md:p-9">
            <Suspense>
              <Show
                when={!auth.authenticated()}
              fallback={
                <div class="space-y-5 py-4 text-center">
                  <div class="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#d3edc4] text-lg font-bold text-[#36671b]">
                    ✓
                  </div>
                  <div>
                    <h2 class="text-xl font-semibold text-[#111111]">
                      {t(COPY.auth.alreadySignedInTitle)}
                    </h2>
                    <p class="mt-1 text-sm text-[#7d7d7d]">
                      {auth.user()?.name} · {auth.user()?.email}
                    </p>
                  </div>
                  <div class="flex flex-col gap-3 sm:flex-row sm:justify-center">
                    <a
                      href={getAccountBasePath(locale())}
                      class="inline-flex items-center justify-center rounded-xl bg-[#56ab29] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#36671b]"
                    >
                      {t(COPY.auth.goToAccount)}
                    </a>
                    <Button
                      variant="outline"
                      onClick={() => {
                        void auth.signOut();
                      }}
                    >
                      {t(COPY.auth.signOut)}
                    </Button>
                  </div>
                </div>
              }
            >
              {/* Mode switcher */}
              <div
                class="grid grid-cols-3 gap-1 rounded-2xl bg-[#eeeeee] p-1"
                role="tablist"
                aria-label="Authentication methods"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode() === "otp"}
                  onClick={() => switchMode("otp")}
                  class={`cursor-pointer rounded-xl px-3 py-2 text-xs font-semibold transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#56ab29] sm:text-sm ${
                    mode() === "otp"
                      ? "bg-[#111111] text-white shadow-xs"
                      : "text-[#555555] hover:text-[#111111]"
                  }`}
                >
                  {t(COPY.auth.tabs.otp)}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode() === "password"}
                  onClick={() => switchMode("password")}
                  class={`cursor-pointer rounded-xl px-3 py-2 text-xs font-semibold transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#56ab29] sm:text-sm ${
                    mode() === "password"
                      ? "bg-[#111111] text-white shadow-xs"
                      : "text-[#555555] hover:text-[#111111]"
                  }`}
                >
                  {t(COPY.auth.tabs.password)}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode() === "register"}
                  onClick={() => switchMode("register")}
                  class={`cursor-pointer rounded-xl px-3 py-2 text-xs font-semibold transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#56ab29] sm:text-sm ${
                    mode() === "register"
                      ? "bg-[#111111] text-white shadow-xs"
                      : "text-[#555555] hover:text-[#111111]"
                  }`}
                >
                  {t(COPY.auth.tabs.register)}
                </button>
              </div>

              <Show when={errorMessage()}>
                {(err) => (
                  <div
                    role="alert"
                    class="mt-5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
                  >
                    <p>{err()}</p>
                    <Show when={showLegacyOtpShortcut()}>
                      <button
                        type="button"
                        onClick={() => switchMode("otp")}
                        class="mt-2 cursor-pointer text-xs font-semibold text-[#36671b] underline"
                      >
                        {t(COPY.auth.tabs.otp)} →
                      </button>
                    </Show>
                  </div>
                )}
              </Show>

              <Show when={statusMessage()}>
                {(msg) => (
                  <div
                    role="status"
                    class="mt-5 rounded-2xl border border-[#d3edc4] bg-[#f5f9f2] px-4 py-3 text-sm text-[#36671b]"
                  >
                    {msg()}
                  </div>
                )}
              </Show>

              {/* Tab 1: Passwordless Email OTP */}
              <Show when={mode() === "otp"}>
                <Show
                  when={otpSent()}
                  fallback={
                    <form onSubmit={handleSendOtp} class="mt-6 space-y-4">
                      <div>
                        <label
                          for="auth-otp-email"
                          class="block text-xs font-semibold tracking-wide text-[#555555] uppercase"
                        >
                          {t(COPY.auth.emailLabel)}
                        </label>
                        <input
                          id="auth-otp-email"
                          type="email"
                          autocomplete="email"
                          required
                          value={email()}
                          onInput={(e) => setEmail(e.currentTarget.value)}
                          placeholder={t(COPY.auth.emailPlaceholder)}
                          class="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-4 py-3 text-sm text-[#111111] transition-colors focus:border-[#56ab29] focus:outline-none"
                        />
                      </div>
                      <Button
                        variant="brand"
                        type="submit"
                        disabled={submitting()}
                        class="w-full py-3 font-semibold"
                      >
                        {t(COPY.auth.sendOtpButton)}
                      </Button>
                    </form>
                  }
                >
                  <form onSubmit={handleVerifyOtp} class="mt-6 space-y-4">
                    <div class="rounded-2xl border border-[#d3edc4] bg-[#f5f9f2] px-4 py-3 text-xs text-[#36671b]">
                      {t(COPY.auth.otpSentNotice)} <strong>{email()}</strong>
                    </div>
                    <div>
                      <label
                        for="auth-otp-code"
                        class="block text-xs font-semibold tracking-wide text-[#555555] uppercase"
                      >
                        {t(COPY.auth.otpLabel)}
                      </label>
                      <input
                        id="auth-otp-code"
                        type="text"
                        inputmode="numeric"
                        autocomplete="one-time-code"
                        required
                        value={otpCode()}
                        onInput={(e) => setOtpCode(e.currentTarget.value)}
                        placeholder={t(COPY.auth.otpPlaceholder)}
                        class="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-4 py-3 text-center font-mono text-lg tracking-[0.35em] text-[#111111] transition-colors focus:border-[#56ab29] focus:outline-none"
                      />
                    </div>
                    <Button
                      variant="brand"
                      type="submit"
                      disabled={submitting()}
                      class="w-full py-3 font-semibold"
                    >
                      {t(COPY.auth.verifyOtpButton)}
                    </Button>
                    <div class="flex items-center justify-between text-xs">
                      <button
                        type="button"
                        disabled={submitting()}
                        onClick={handleSendOtp}
                        class="cursor-pointer font-semibold text-[#36671b] hover:underline"
                      >
                        {t(COPY.auth.resendOtpButton)}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setOtpSent(false);
                          setOtpCode("");
                        }}
                        class="cursor-pointer text-[#7d7d7d] hover:text-[#111111]"
                      >
                        {t(COPY.auth.changeEmailButton)}
                      </button>
                    </div>
                  </form>
                </Show>
              </Show>

              {/* Tab 2: Email + Password & Password Reset */}
              <Show when={mode() === "password"}>
                <Show
                  when={!forgotMode()}
                  fallback={
                    <Show
                      when={resetOtpSent()}
                      fallback={
                        <form onSubmit={handleRequestResetOtp} class="mt-6 space-y-4">
                          <div>
                            <label
                              for="auth-reset-email"
                              class="block text-xs font-semibold tracking-wide text-[#555555] uppercase"
                            >
                              {t(COPY.auth.emailLabel)}
                            </label>
                            <input
                              id="auth-reset-email"
                              type="email"
                              autocomplete="email"
                              required
                              value={email()}
                              onInput={(e) => setEmail(e.currentTarget.value)}
                              placeholder={t(COPY.auth.emailPlaceholder)}
                              class="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-4 py-3 text-sm text-[#111111] focus:border-[#56ab29] focus:outline-none"
                            />
                          </div>
                          <Button
                            variant="brand"
                            type="submit"
                            disabled={submitting()}
                            class="w-full py-3 font-semibold"
                          >
                            {t(COPY.auth.sendResetOtpButton)}
                          </Button>
                          <button
                            type="button"
                            onClick={() => {
                              setForgotMode(false);
                              resetMessages();
                            }}
                            class="w-full cursor-pointer text-center text-xs font-medium text-[#7d7d7d] hover:text-[#111111]"
                          >
                            ← {t(COPY.auth.backToPasswordLogin)}
                          </button>
                        </form>
                      }
                    >
                      <form onSubmit={handleConfirmResetPassword} class="mt-6 space-y-4">
                        <div class="rounded-2xl border border-[#d3edc4] bg-[#f5f9f2] px-4 py-3 text-xs text-[#36671b]">
                          {t(COPY.auth.otpSentNotice)} <strong>{email()}</strong>
                        </div>
                        <div>
                          <label
                            for="auth-reset-otp"
                            class="block text-xs font-semibold tracking-wide text-[#555555] uppercase"
                          >
                            {t(COPY.auth.otpLabel)}
                          </label>
                          <input
                            id="auth-reset-otp"
                            type="text"
                            inputmode="numeric"
                            required
                            value={resetOtpCode()}
                            onInput={(e) => setResetOtpCode(e.currentTarget.value)}
                            placeholder={t(COPY.auth.otpPlaceholder)}
                            class="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-4 py-3 text-center font-mono text-lg tracking-[0.35em] text-[#111111] focus:border-[#56ab29] focus:outline-none"
                          />
                        </div>
                        <div>
                          <label
                            for="auth-reset-password"
                            class="block text-xs font-semibold tracking-wide text-[#555555] uppercase"
                          >
                            {t(COPY.auth.newPasswordLabel)}
                          </label>
                          <input
                            id="auth-reset-password"
                            type="password"
                            autocomplete="new-password"
                            minLength={8}
                            required
                            value={newPassword()}
                            onInput={(e) => setNewPassword(e.currentTarget.value)}
                            placeholder={t(COPY.auth.passwordPlaceholder)}
                            class="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-4 py-3 text-sm text-[#111111] focus:border-[#56ab29] focus:outline-none"
                          />
                        </div>
                        <Button
                          variant="brand"
                          type="submit"
                          disabled={submitting()}
                          class="w-full py-3 font-semibold"
                        >
                          {t(COPY.auth.confirmResetButton)}
                        </Button>
                      </form>
                    </Show>
                  }
                >
                  <form onSubmit={handlePasswordSignIn} class="mt-6 space-y-4">
                    <div>
                      <label
                        for="auth-pw-email"
                        class="block text-xs font-semibold tracking-wide text-[#555555] uppercase"
                      >
                        {t(COPY.auth.emailLabel)}
                      </label>
                      <input
                        id="auth-pw-email"
                        type="email"
                        autocomplete="email"
                        required
                        value={email()}
                        onInput={(e) => setEmail(e.currentTarget.value)}
                        placeholder={t(COPY.auth.emailPlaceholder)}
                        class="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-4 py-3 text-sm text-[#111111] focus:border-[#56ab29] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        for="auth-pw-password"
                        class="block text-xs font-semibold tracking-wide text-[#555555] uppercase"
                      >
                        {t(COPY.auth.passwordLabel)}
                      </label>
                      <input
                        id="auth-pw-password"
                        type="password"
                        autocomplete="current-password"
                        required
                        value={password()}
                        onInput={(e) => setPassword(e.currentTarget.value)}
                        placeholder={t(COPY.auth.passwordPlaceholder)}
                        class="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-4 py-3 text-sm text-[#111111] focus:border-[#56ab29] focus:outline-none"
                      />
                    </div>
                    <Button
                      variant="brand"
                      type="submit"
                      disabled={submitting()}
                      class="w-full py-3 font-semibold"
                    >
                      {t(COPY.auth.signInPasswordButton)}
                    </Button>
                    <div class="text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setForgotMode(true);
                          resetMessages();
                        }}
                        class="cursor-pointer text-xs font-semibold text-[#36671b] hover:underline"
                      >
                        {t(COPY.auth.forgotPasswordLink)}
                      </button>
                    </div>
                  </form>
                </Show>
              </Show>

              {/* Tab 3: Create account */}
              <Show when={mode() === "register"}>
                <form onSubmit={handleRegister} class="mt-6 space-y-4">
                  <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        for="auth-reg-name"
                        class="block text-xs font-semibold tracking-wide text-[#555555] uppercase"
                      >
                        {t(COPY.auth.nameLabel)}
                      </label>
                      <input
                        id="auth-reg-name"
                        type="text"
                        autocomplete="given-name"
                        required
                        value={name()}
                        onInput={(e) => setName(e.currentTarget.value)}
                        class="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm text-[#111111] focus:border-[#56ab29] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        for="auth-reg-surname"
                        class="block text-xs font-semibold tracking-wide text-[#555555] uppercase"
                      >
                        {t(COPY.auth.surnameLabel)}
                      </label>
                      <input
                        id="auth-reg-surname"
                        type="text"
                        autocomplete="family-name"
                        value={surname()}
                        onInput={(e) => setSurname(e.currentTarget.value)}
                        class="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm text-[#111111] focus:border-[#56ab29] focus:outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <label
                      for="auth-reg-phone"
                      class="block text-xs font-semibold tracking-wide text-[#555555] uppercase"
                    >
                      {t(COPY.auth.phoneLabel)}
                    </label>
                    <input
                      id="auth-reg-phone"
                      type="tel"
                      autocomplete="tel"
                      value={phone()}
                      onInput={(e) => setPhone(e.currentTarget.value)}
                      class="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm text-[#111111] focus:border-[#56ab29] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      for="auth-reg-email"
                      class="block text-xs font-semibold tracking-wide text-[#555555] uppercase"
                    >
                      {t(COPY.auth.emailLabel)}
                    </label>
                    <input
                      id="auth-reg-email"
                      type="email"
                      autocomplete="email"
                      required
                      value={email()}
                      onInput={(e) => setEmail(e.currentTarget.value)}
                      placeholder={t(COPY.auth.emailPlaceholder)}
                      class="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm text-[#111111] focus:border-[#56ab29] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      for="auth-reg-password"
                      class="block text-xs font-semibold tracking-wide text-[#555555] uppercase"
                    >
                      {t(COPY.auth.passwordLabel)}
                    </label>
                    <input
                      id="auth-reg-password"
                      type="password"
                      autocomplete="new-password"
                      minLength={8}
                      required
                      value={password()}
                      onInput={(e) => setPassword(e.currentTarget.value)}
                      placeholder={t(COPY.auth.passwordPlaceholder)}
                      class="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm text-[#111111] focus:border-[#56ab29] focus:outline-none"
                    />
                  </div>
                  <label class="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-[#555555]">
                    <input
                      type="checkbox"
                      checked={privacyAccepted()}
                      onChange={(e) => setPrivacyAccepted(e.currentTarget.checked)}
                      class="mt-0.5 h-4 w-4 rounded border-stone-300 accent-[#56ab29]"
                    />
                    <span>{t(COPY.auth.privacyConsent)}</span>
                  </label>
                  <Button
                    variant="brand"
                    type="submit"
                    disabled={submitting()}
                    class="w-full py-3 font-semibold"
                  >
                    {t(COPY.auth.createAccountButton)}
                  </Button>
                </form>
              </Show>

              {/* Dynamic OAuth providers (only visible when configured on server) */}
              <Show when={auth.providers().google || auth.providers().apple}>
                <div class="mt-7">
                  <div class="relative flex items-center justify-center">
                    <div class="w-full border-t border-stone-200" />
                    <span class="bg-white px-3 text-xs font-medium text-[#7d7d7d]">
                      {t(COPY.auth.socialDivider)}
                    </span>
                  </div>
                  <div class="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <Show when={auth.providers().google}>
                      <button
                        type="button"
                        disabled={submitting()}
                        onClick={() => handleSocialLogin("google")}
                        class="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-xs font-semibold text-[#111111] transition-colors hover:bg-[#eeeeee]"
                      >
                        <svg class="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                          <path
                            fill="#4285F4"
                            d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                          />
                          <path
                            fill="#34A853"
                            d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.09.73-2.49 1.16-4.22 1.16-3.24 0-5.98-2.18-6.96-5.12H1.04v3.14C3.05 21.17 7.21 24 12 24Z"
                          />
                          <path
                            fill="#FBBC05"
                            d="M5.04 14.03c-.25-.73-.39-1.51-.39-2.03s.14-1.3.39-2.03V6.83H1.04C.38 8.14 0 9.61 0 12s.38 3.86 1.04 5.17l4-3.14Z"
                          />
                          <path
                            fill="#EA4335"
                            d="M12 4.75c1.8 0 3.41.62 4.68 1.83l3.51-3.51C18.07 1.19 15.3 0 12 0 7.21 0 3.05 2.83 1.04 6.83l4 3.14c.98-2.94 3.72-5.22 6.96-5.22Z"
                          />
                        </svg>
                        <span>{t(COPY.auth.continueWithGoogle)}</span>
                      </button>
                    </Show>
                    <Show when={auth.providers().apple}>
                      <button
                        type="button"
                        disabled={submitting()}
                        onClick={() => handleSocialLogin("apple")}
                        class="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#111111] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-black"
                      >
                        <svg class="h-4 w-4 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                          <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43Zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45Z" />
                        </svg>
                        <span>{t(COPY.auth.continueWithApple)}</span>
                      </button>
                    </Show>
                  </div>
                </div>
              </Show>
              </Show>
            </Suspense>
          </div>
        </div>
      </section>
    </>
  );
}
