import type { DesktopApiClient } from "@in-and-out/api-client";
import type { DesktopUser } from "@in-and-out/domain";
import { InOutLogo } from "@in-and-out/ui";
import { createMemo, createSignal, Show } from "solid-js";
import { WorkerAccountSelector } from "./WorkerAccountSelector";
import { WorkerOtpVerificationForm } from "./WorkerOtpVerificationForm";

export interface WorkerOtpLoginProps {
  accounts: DesktopUser[];
  desktopClient: DesktopApiClient;
  onAuthenticated: () => Promise<void>;
}

const EMPTY_OTP_DIGITS = (): string[] => ["", "", "", "", "", ""];

function filterWorkerAccounts(accounts: DesktopUser[], rawQuery: string): DesktopUser[] {
  const workers = accounts.filter((account) => account.kind === "worker");
  const query = rawQuery.trim().toLowerCase();
  if (!query) return workers;
  return workers.filter(
    (account) =>
      account.name.toLowerCase().includes(query) ||
      account.id.toLowerCase().includes(query) ||
      account.otp.some((email) => email.toLowerCase().includes(query)),
  );
}

function focusOtpDigit(index: number): void {
  document.getElementById(`otp-code-digit-${index}`)?.focus();
}

export function WorkerOtpLogin(props: WorkerOtpLoginProps) {
  const [accountQuery, setAccountQuery] = createSignal("");
  const [selectedAccount, setSelectedAccount] = createSignal<DesktopUser | null>(null);
  const [otpTargetAccount, setOtpTargetAccount] = createSignal<DesktopUser | null>(null);
  const [otpDigits, setOtpDigits] = createSignal<string[]>(EMPTY_OTP_DIGITS());
  const [requestingOtp, setRequestingOtp] = createSignal(false);
  const [verifyingOtp, setVerifyingOtp] = createSignal(false);
  const [authError, setAuthError] = createSignal<string | null>(null);

  const workerAccounts = createMemo(() => filterWorkerAccounts(props.accounts, accountQuery()));
  const otpCode = createMemo(() => otpDigits().join(""));

  const selectAccount = (account: DesktopUser) => {
    setSelectedAccount(account);
    setOtpTargetAccount(null);
    setOtpDigits(EMPTY_OTP_DIGITS());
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
      setOtpDigits(EMPTY_OTP_DIGITS());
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
      setOtpDigits(EMPTY_OTP_DIGITS());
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
    const pasted = event.clipboardData?.getData("text")?.replace(/\D/g, "") ?? "";
    if (pasted.length !== 6) return;
    event.preventDefault();
    setOtpDigits(pasted.split(""));
    void submitOtpCode(pasted);
  };

  return (
    <div class="flex h-full items-start justify-center overflow-y-auto bg-gradient-to-b from-[#eeeeee] via-[#f4f8f0] to-[#e6f0de] p-4 sm:items-center sm:p-6">
      <div class="desktop-modal-panel my-auto w-full max-w-md overflow-hidden rounded-3xl border border-stone-200/90 bg-white shadow-xl">
        <div class="flex flex-col items-center border-b border-white/10 bg-[#111111] px-6 py-6 text-center text-white">
          <InOutLogo tone="light" size="lg" />
          <h1 class="mt-4 text-lg font-semibold tracking-tight text-white">
            Acceso de Trabajadores (OTP)
          </h1>
          <p class="mt-1 text-xs text-stone-400">
            Área de equipo · Verificación por código de seguridad
          </p>
        </div>

        <div class="p-5 sm:p-6">
          <Show
            when={otpTargetAccount()}
            fallback={
              <WorkerAccountSelector
                accounts={workerAccounts()}
                accountQuery={accountQuery()}
                selectedAccount={selectedAccount()}
                requestingOtp={requestingOtp()}
                authError={authError()}
                onAccountQueryChange={setAccountQuery}
                onSelectAccount={selectAccount}
                onRequestOtp={() => void handleRequestOtp()}
              />
            }
          >
            {(target) => (
              <WorkerOtpVerificationForm
                targetAccount={target()}
                otpDigits={otpDigits()}
                verifyingOtp={verifyingOtp()}
                authError={authError()}
                onDigitInput={handleDigitInput}
                onDigitKeyDown={handleDigitKeyDown}
                onDigitPaste={handleDigitPaste}
                onSubmit={() => void submitOtpCode()}
                onChangeAccount={() => {
                  setOtpTargetAccount(null);
                  setAuthError(null);
                }}
              />
            )}
          </Show>
        </div>
      </div>
    </div>
  );
}
