import type { DesktopApiClient } from "@in-and-out/api-client";
import type { DesktopUser } from "@in-and-out/domain";
import { InOutLogo } from "@in-and-out/ui";
import { createMemo, createSignal, Show } from "solid-js";
import { OtpAccountPicker } from "./OtpAccountPicker";
import { OtpCodeForm } from "./OtpCodeForm";

const EMPTY_OTP_DIGITS = ["", "", "", "", "", ""];

function filterCenterAccounts(accounts: DesktopUser[], rawQuery: string): DesktopUser[] {
  const query = rawQuery.trim().toLowerCase();
  const matching = query
    ? accounts.filter(
        (account) =>
          account.name.toLowerCase().includes(query) ||
          account.id.toLowerCase().includes(query) ||
          account.otp.some((email) => email.toLowerCase().includes(query)),
      )
    : accounts;
  return matching.filter((account) => account.kind === "center");
}

function focusOtpDigit(index: number): void {
  document.getElementById(`otp-code-digit-${index}`)?.focus();
}

function extractPastedOtp(event: ClipboardEvent): string | null {
  const pasted = event.clipboardData?.getData("text")?.replace(/\D/g, "") ?? "";
  return pasted.length === 6 ? pasted : null;
}

export interface CenterOtpLoginProps {
  accounts: DesktopUser[];
  desktopClient: DesktopApiClient;
  onAuthenticated: () => Promise<void>;
}

export function CenterOtpLogin(props: CenterOtpLoginProps) {
  const [accountQuery, setAccountQuery] = createSignal("");
  const [selectedAccount, setSelectedAccount] = createSignal<DesktopUser | null>(null);
  const [otpTargetAccount, setOtpTargetAccount] = createSignal<DesktopUser | null>(null);
  const [otpDigits, setOtpDigits] = createSignal<string[]>([...EMPTY_OTP_DIGITS]);
  const [requestingOtp, setRequestingOtp] = createSignal(false);
  const [verifyingOtp, setVerifyingOtp] = createSignal(false);
  const [authError, setAuthError] = createSignal<string | null>(null);

  const centerAccounts = createMemo(() => filterCenterAccounts(props.accounts, accountQuery()));
  const otpCode = createMemo(() => otpDigits().join(""));

  const selectAccount = (account: DesktopUser) => {
    setSelectedAccount(account);
    setOtpTargetAccount(null);
    setOtpDigits([...EMPTY_OTP_DIGITS]);
    setAuthError(null);
  };

  const handleRequestOtp = async () => {
    const account = selectedAccount();
    if (!account) return;
    setAuthError(null);
    setRequestingOtp(true);
    try {
      await props.desktopClient.auth.requestOtp.mutate({ userId: account.id });
      setOtpTargetAccount(account);
      setOtpDigits([...EMPTY_OTP_DIGITS]);
      setTimeout(() => focusOtpDigit(0), 0);
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : "No se pudo enviar el código OTP.");
    } finally {
      setRequestingOtp(false);
    }
  };

  const submitOtpCode = async (codeOverride?: string) => {
    const account = otpTargetAccount();
    const code = (codeOverride ?? otpCode()).trim();
    if (!account) return;
    if (!/^\d{6}$/.test(code)) {
      setAuthError("Introduce el código de 6 dígitos.");
      return;
    }
    setAuthError(null);
    setVerifyingOtp(true);
    try {
      await props.desktopClient.auth.verifyOtp.mutate({ userId: account.id, code });
      setSelectedAccount(null);
      setOtpTargetAccount(null);
      setOtpDigits([...EMPTY_OTP_DIGITS]);
      await props.onAuthenticated();
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : "Código incorrecto o caducado.");
    } finally {
      setVerifyingOtp(false);
    }
  };

  const handleDigitInput = (index: number, rawValue: string) => {
    const clean = rawValue.replace(/\D/g, "");
    const nextDigits = [...otpDigits()];
    if (clean.length > 1) {
      const sliced = clean.slice(0, 6).split("");
      for (let i = 0; i < 6; i += 1) {
        nextDigits[i] = sliced[i] ?? "";
      }
      setOtpDigits(nextDigits);
      if (sliced.length === 6) void submitOtpCode(nextDigits.join(""));
      return;
    }
    nextDigits[index] = clean;
    setOtpDigits(nextDigits);
    if (clean && index < 5) focusOtpDigit(index + 1);
  };

  const handleDigitKeyDown = (index: number, event: KeyboardEvent) => {
    if (event.key === "Backspace" && !otpDigits()[index] && index > 0) {
      focusOtpDigit(index - 1);
    }
  };

  const handleDigitPaste = (event: ClipboardEvent) => {
    const pasted = extractPastedOtp(event);
    if (!pasted) return;
    event.preventDefault();
    setOtpDigits(pasted.split(""));
    void submitOtpCode(pasted);
  };

  return (
    <div class="flex h-full items-center justify-center overflow-y-auto bg-gradient-to-br from-[#eeeeee] via-[#f4f8f0] to-[#e6f0de] p-4 md:p-8">
      <div class="desktop-modal-panel w-full max-w-lg overflow-hidden rounded-3xl border border-stone-200/90 bg-white shadow-xl">
        <div class="flex flex-col items-center border-b border-white/10 bg-[#111111] px-6 py-6 text-center text-white">
          <InOutLogo tone="light" size="lg" />
          <h1 class="mt-4 text-lg font-semibold tracking-tight text-white">
            Acceso de Centros (OTP)
          </h1>
          <p class="mt-1 text-xs text-stone-400">
            Gestión de centros y citas · Verificación por código de seguridad
          </p>
        </div>

        <div class="p-6">
          <Show
            when={otpTargetAccount()}
            fallback={
              <OtpAccountPicker
                accounts={centerAccounts()}
                query={accountQuery()}
                onQueryChange={setAccountQuery}
                selectedAccount={selectedAccount()}
                onSelectAccount={selectAccount}
                requestingOtp={requestingOtp()}
                onRequestOtp={() => void handleRequestOtp()}
                authError={authError()}
              />
            }
          >
            {(target) => (
              <OtpCodeForm
                targetAccount={target()}
                digits={otpDigits()}
                verifyingOtp={verifyingOtp()}
                authError={authError()}
                onDigitInput={handleDigitInput}
                onDigitKeyDown={handleDigitKeyDown}
                onDigitPaste={handleDigitPaste}
                onChangeAccount={() => {
                  setOtpTargetAccount(null);
                  setAuthError(null);
                }}
                onSubmit={() => void submitOtpCode()}
              />
            )}
          </Show>
        </div>
      </div>
    </div>
  );
}
