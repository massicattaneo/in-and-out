import type { AuthApiClient } from "@in-and-out/api-client";
import { isBasicEmail } from "@in-and-out/domain";
import type { Accessor } from "solid-js";
import { isServer } from "solid-js/web";
import type { AuthContextValue } from "../authStore";
import { COPY, type Locale, type LocalizedText } from "../i18n";
import { getAccountBasePath } from "../treatmentHelpers";

export type SocialAuthProvider = "google" | "apple" | "facebook";

export interface AuthSubmissionContext {
  auth: AuthContextValue;
  locale: Accessor<Locale>;
  t: (text: LocalizedText) => string;
  redirectTarget: Accessor<string | undefined>;
  onAuthenticated: () => void;
  email: Accessor<string>;
  setEmail: (value: string) => void;
  password: Accessor<string>;
  name: Accessor<string>;
  surname: Accessor<string>;
  phone: Accessor<string>;
  privacyAccepted: Accessor<boolean>;
  otpCode: Accessor<string>;
  setOtpSent: (sent: boolean) => void;
  resetOtpCode: Accessor<string>;
  newPassword: Accessor<string>;
  setForgotMode: (forgot: boolean) => void;
  setResetOtpSent: (sent: boolean) => void;
  setSubmitting: (submitting: boolean) => void;
  setErrorMessage: (message: string | null) => void;
  setStatusMessage: (message: string | null) => void;
  setShowLegacyOtpShortcut: (visible: boolean) => void;
  resetMessages: () => void;
}

function getApiErrorMessage(err: unknown): string {
  if (!err || typeof err !== "object") return "";
  if ("message" in err && typeof err.message === "string") return err.message;
  if ("code" in err && typeof err.code === "string") return err.code;
  return "";
}

async function runWithAuthClient(
  ctx: AuthSubmissionContext,
  action: (client: AuthApiClient) => Promise<void>,
): Promise<void> {
  const client = ctx.auth.authClient();
  if (!client) {
    ctx.setErrorMessage(ctx.t(COPY.auth.errors.generic));
    return;
  }

  ctx.setSubmitting(true);
  try {
    await action(client);
  } catch {
    ctx.setErrorMessage(ctx.t(COPY.auth.errors.generic));
  } finally {
    ctx.setSubmitting(false);
  }
}

export async function submitSendOtp(ctx: AuthSubmissionContext, event: Event): Promise<void> {
  event.preventDefault();
  ctx.resetMessages();
  const cleanEmail = ctx.email().trim().toLowerCase();
  if (!isBasicEmail(cleanEmail)) {
    ctx.setErrorMessage(ctx.t(COPY.auth.errors.invalidEmail));
    return;
  }

  await runWithAuthClient(ctx, async (client) => {
    const res = await client.emailOtp.sendVerificationOtp({
      email: cleanEmail,
      type: "sign-in",
    });
    if (res.error) {
      ctx.setErrorMessage(res.error.message || ctx.t(COPY.auth.errors.generic));
      return;
    }
    ctx.setEmail(cleanEmail);
    ctx.setOtpSent(true);
  });
}

export async function submitVerifyOtp(ctx: AuthSubmissionContext, event: Event): Promise<void> {
  event.preventDefault();
  ctx.resetMessages();
  const cleanEmail = ctx.email().trim().toLowerCase();
  const cleanOtp = ctx.otpCode().trim();
  if (!isBasicEmail(cleanEmail)) {
    ctx.setErrorMessage(ctx.t(COPY.auth.errors.invalidEmail));
    return;
  }
  if (cleanOtp.length < 4) {
    ctx.setErrorMessage(ctx.t(COPY.auth.errors.invalidOtp));
    return;
  }

  await runWithAuthClient(ctx, async (client) => {
    const res = await client.signIn.emailOtp({
      email: cleanEmail,
      otp: cleanOtp,
    });
    if (res.error) {
      ctx.setErrorMessage(res.error.message || ctx.t(COPY.auth.errors.generic));
      return;
    }
    await ctx.auth.refetch();
    ctx.onAuthenticated();
  });
}

export async function submitPasswordSignIn(
  ctx: AuthSubmissionContext,
  event: Event,
): Promise<void> {
  event.preventDefault();
  ctx.resetMessages();
  const cleanEmail = ctx.email().trim().toLowerCase();
  if (!isBasicEmail(cleanEmail)) {
    ctx.setErrorMessage(ctx.t(COPY.auth.errors.invalidEmail));
    return;
  }
  if (ctx.password().length < 8) {
    ctx.setErrorMessage(ctx.t(COPY.auth.errors.invalidPassword));
    return;
  }

  await runWithAuthClient(ctx, async (client) => {
    const res = await client.signIn.email({
      email: cleanEmail,
      password: ctx.password(),
    });
    if (res.error) {
      ctx.setErrorMessage(res.error.message || ctx.t(COPY.auth.errors.generic));
      return;
    }
    await ctx.auth.refetch();
    ctx.onAuthenticated();
  });
}

export async function submitRequestResetOtp(
  ctx: AuthSubmissionContext,
  event: Event,
): Promise<void> {
  event.preventDefault();
  ctx.resetMessages();
  const cleanEmail = ctx.email().trim().toLowerCase();
  if (!isBasicEmail(cleanEmail)) {
    ctx.setErrorMessage(ctx.t(COPY.auth.errors.invalidEmail));
    return;
  }

  await runWithAuthClient(ctx, async (client) => {
    const res = await client.emailOtp.requestPasswordReset({
      email: cleanEmail,
    });
    if (res.error) {
      ctx.setErrorMessage(res.error.message || ctx.t(COPY.auth.errors.generic));
      return;
    }
    ctx.setEmail(cleanEmail);
    ctx.setResetOtpSent(true);
  });
}

export async function submitConfirmResetPassword(
  ctx: AuthSubmissionContext,
  event: Event,
): Promise<void> {
  event.preventDefault();
  ctx.resetMessages();
  const cleanEmail = ctx.email().trim().toLowerCase();
  const cleanOtp = ctx.resetOtpCode().trim();
  if (!isBasicEmail(cleanEmail)) {
    ctx.setErrorMessage(ctx.t(COPY.auth.errors.invalidEmail));
    return;
  }
  if (cleanOtp.length < 4) {
    ctx.setErrorMessage(ctx.t(COPY.auth.errors.invalidOtp));
    return;
  }
  if (ctx.newPassword().length < 8) {
    ctx.setErrorMessage(ctx.t(COPY.auth.errors.invalidPassword));
    return;
  }

  await runWithAuthClient(ctx, async (client) => {
    const resetRes = await client.emailOtp.resetPassword({
      email: cleanEmail,
      otp: cleanOtp,
      password: ctx.newPassword(),
    });
    if (resetRes.error) {
      ctx.setErrorMessage(resetRes.error.message || ctx.t(COPY.auth.errors.generic));
      return;
    }

    const signInRes = await client.signIn.email({
      email: cleanEmail,
      password: ctx.newPassword(),
    });
    if (!signInRes.error) {
      await ctx.auth.refetch();
      ctx.onAuthenticated();
      return;
    }

    ctx.setForgotMode(false);
    ctx.setResetOtpSent(false);
    ctx.setStatusMessage(ctx.t(COPY.auth.resetSuccessNotice));
  });
}

export async function submitAccountRegistration(
  ctx: AuthSubmissionContext,
  event: Event,
): Promise<void> {
  event.preventDefault();
  ctx.resetMessages();
  const cleanName = ctx.name().trim();
  const cleanEmail = ctx.email().trim().toLowerCase();

  if (!cleanName) {
    ctx.setErrorMessage(ctx.t(COPY.auth.errors.invalidName));
    return;
  }
  if (!isBasicEmail(cleanEmail)) {
    ctx.setErrorMessage(ctx.t(COPY.auth.errors.invalidEmail));
    return;
  }
  if (ctx.password().length < 8) {
    ctx.setErrorMessage(ctx.t(COPY.auth.errors.invalidPassword));
    return;
  }
  if (!ctx.privacyAccepted()) {
    ctx.setErrorMessage(ctx.t(COPY.auth.errors.privacyRequired));
    return;
  }

  await runWithAuthClient(ctx, async (client) => {
    const payload = {
      email: cleanEmail,
      password: ctx.password(),
      name: cleanName,
      surname: ctx.surname().trim(),
      phone: ctx.phone().trim(),
      preferredLocale: ctx.locale(),
    } as Parameters<typeof client.signUp.email>[0];

    const res = await client.signUp.email(payload);
    if (res.error) {
      const msg = getApiErrorMessage(res.error);
      if (msg.includes("ACCOUNT_EXISTS_USE_OTP_OR_RESET")) {
        ctx.setErrorMessage(ctx.t(COPY.auth.errors.legacyAccountExists));
        ctx.setShowLegacyOtpShortcut(true);
        return;
      }
      ctx.setErrorMessage(msg || ctx.t(COPY.auth.errors.generic));
      return;
    }

    await ctx.auth.refetch();
    ctx.onAuthenticated();
  });
}

export async function submitSocialLogin(
  ctx: AuthSubmissionContext,
  provider: SocialAuthProvider,
): Promise<void> {
  ctx.resetMessages();
  await runWithAuthClient(ctx, async (client) => {
    const origin = !isServer && typeof window !== "undefined" ? window.location.origin : "";
    const target = ctx.redirectTarget() ?? getAccountBasePath(ctx.locale());
    const callbackURL = origin ? `${origin}${target}` : target;

    const res = await client.signIn.social({
      provider,
      callbackURL,
    });
    if (res.error) {
      ctx.setErrorMessage(res.error.message || ctx.t(COPY.auth.errors.generic));
    }
  });
}
