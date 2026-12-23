import type { AdminApiClient } from "@in-and-out/api-client";
import type { DesktopUser } from "@in-and-out/domain";
import { createMemo, createSignal, type Accessor, type Setter } from "solid-js";

export const OTP_DIGITS = [0, 1, 2, 3, 4, 5] as const;

const EMPTY_OTP_DIGITS = ["", "", "", "", "", ""];

export interface OtpLoginState {
  accountQuery: Accessor<string>;
  setAccountQuery: Setter<string>;
  filteredAccounts: Accessor<DesktopUser[]>;
  selectedAccount: Accessor<DesktopUser | null>;
  otpTargetAccount: Accessor<DesktopUser | null>;
  otpDigits: Accessor<string[]>;
  requestingOtp: Accessor<boolean>;
  verifyingOtp: Accessor<boolean>;
  authError: Accessor<string | null>;
  selectAccount: (account: DesktopUser) => void;
  requestOtp: () => Promise<void>;
  submitOtpCode: (codeOverride?: string) => Promise<void>;
  handleDigitInput: (index: number, rawValue: string) => void;
  handleDigitKeyDown: (index: number, event: KeyboardEvent) => void;
  handleDigitPaste: (event: ClipboardEvent) => void;
  clearOtpTarget: () => void;
  reset: () => void;
}

export interface CreateOtpLoginStateParams {
  adminClient: Accessor<AdminApiClient>;
  accounts: Accessor<DesktopUser[]>;
  onAuthenticated: () => Promise<void>;
}

interface OtpStateMutators {
  adminClient: Accessor<AdminApiClient>;
  onAuthenticated: () => Promise<void>;
  selectedAccount: Accessor<DesktopUser | null>;
  setSelectedAccount: Setter<DesktopUser | null>;
  otpTargetAccount: Accessor<DesktopUser | null>;
  setOtpTargetAccount: Setter<DesktopUser | null>;
  otpDigits: Accessor<string[]>;
  setOtpDigits: Setter<string[]>;
  otpCode: Accessor<string>;
  setRequestingOtp: Setter<boolean>;
  setVerifyingOtp: Setter<boolean>;
  setAuthError: Setter<string | null>;
}

function filterAdminAccounts(accounts: ReadonlyArray<DesktopUser>, query: string): DesktopUser[] {
  const normalized = query.trim().toLowerCase();
  const adminAccounts = accounts.filter((account) => account.kind === "admin");
  if (!normalized) return adminAccounts;
  return adminAccounts.filter(
    (account) =>
      account.name.toLowerCase().includes(normalized) ||
      account.id.toLowerCase().includes(normalized) ||
      account.otp.some((email) => email.toLowerCase().includes(normalized)),
  );
}

function focusOtpDigit(index: number): void {
  document.getElementById(`otp-code-digit-${index}`)?.focus();
}

async function requestAdminOtp(mutators: OtpStateMutators): Promise<void> {
  const account = mutators.selectedAccount();
  if (!account) return;

  mutators.setAuthError(null);
  mutators.setRequestingOtp(true);
  try {
    await mutators.adminClient().auth.requestOtp.mutate({ userId: account.id });
    mutators.setOtpTargetAccount(account);
    mutators.setOtpDigits([...EMPTY_OTP_DIGITS]);
    setTimeout(() => {
      focusOtpDigit(0);
    }, 0);
  } catch (error) {
    mutators.setAuthError(
      error instanceof Error ? error.message : "No se pudo enviar el código OTP.",
    );
  } finally {
    mutators.setRequestingOtp(false);
  }
}

async function verifyAdminOtpCode(
  mutators: OtpStateMutators,
  codeOverride?: string,
): Promise<void> {
  const account = mutators.otpTargetAccount();
  const code = (codeOverride ?? mutators.otpCode()).trim();
  if (!account) return;
  if (!/^\d{6}$/.test(code)) {
    mutators.setAuthError("Introduce el código de 6 dígitos.");
    return;
  }

  mutators.setAuthError(null);
  mutators.setVerifyingOtp(true);
  try {
    await mutators.adminClient().auth.verifyOtp.mutate({ userId: account.id, code });
    mutators.setSelectedAccount(null);
    mutators.setOtpTargetAccount(null);
    mutators.setOtpDigits([...EMPTY_OTP_DIGITS]);
    await mutators.onAuthenticated();
  } catch (error) {
    mutators.setAuthError(error instanceof Error ? error.message : "Código incorrecto o caducado.");
  } finally {
    mutators.setVerifyingOtp(false);
  }
}

function applyOtpDigitInput(mutators: OtpStateMutators, index: number, rawValue: string): void {
  const clean = rawValue.replace(/\D/g, "");
  const nextDigits = [...mutators.otpDigits()];

  if (clean.length > 1) {
    const sliced = clean.slice(0, 6).split("");
    for (let i = 0; i < 6; i += 1) {
      nextDigits[i] = sliced[i] ?? "";
    }
    mutators.setOtpDigits(nextDigits);
    if (sliced.length === 6) {
      void verifyAdminOtpCode(mutators, nextDigits.join(""));
    }
    return;
  }

  nextDigits[index] = clean;
  mutators.setOtpDigits(nextDigits);
  if (clean && index < 5) {
    focusOtpDigit(index + 1);
  }
}

function handleOtpDigitKeyDown(
  otpDigits: Accessor<string[]>,
  index: number,
  event: KeyboardEvent,
): void {
  if (event.key === "Backspace" && !otpDigits()[index] && index > 0) {
    focusOtpDigit(index - 1);
  }
}

function handleOtpDigitPaste(mutators: OtpStateMutators, event: ClipboardEvent): void {
  const pasted = event.clipboardData?.getData("text")?.replace(/\D/g, "") ?? "";
  if (pasted.length !== 6) return;
  event.preventDefault();
  mutators.setOtpDigits(pasted.split(""));
  void verifyAdminOtpCode(mutators, pasted);
}

export function createOtpLoginState(params: CreateOtpLoginStateParams): OtpLoginState {
  const [accountQuery, setAccountQuery] = createSignal("");
  const [selectedAccount, setSelectedAccount] = createSignal<DesktopUser | null>(null);
  const [otpTargetAccount, setOtpTargetAccount] = createSignal<DesktopUser | null>(null);
  const [otpDigits, setOtpDigits] = createSignal<string[]>([...EMPTY_OTP_DIGITS]);
  const [requestingOtp, setRequestingOtp] = createSignal(false);
  const [verifyingOtp, setVerifyingOtp] = createSignal(false);
  const [authError, setAuthError] = createSignal<string | null>(null);

  const filteredAccounts = createMemo(() => filterAdminAccounts(params.accounts(), accountQuery()));
  const otpCode = createMemo(() => otpDigits().join(""));

  const mutators: OtpStateMutators = {
    adminClient: params.adminClient,
    onAuthenticated: params.onAuthenticated,
    selectedAccount,
    setSelectedAccount,
    otpTargetAccount,
    setOtpTargetAccount,
    otpDigits,
    setOtpDigits,
    otpCode,
    setRequestingOtp,
    setVerifyingOtp,
    setAuthError,
  };

  return {
    accountQuery,
    setAccountQuery,
    filteredAccounts,
    selectedAccount,
    otpTargetAccount,
    otpDigits,
    requestingOtp,
    verifyingOtp,
    authError,
    selectAccount: (account) => {
      setSelectedAccount(account);
      setOtpTargetAccount(null);
      setOtpDigits([...EMPTY_OTP_DIGITS]);
      setAuthError(null);
    },
    requestOtp: () => requestAdminOtp(mutators),
    submitOtpCode: (codeOverride) => verifyAdminOtpCode(mutators, codeOverride),
    handleDigitInput: (index, rawValue) => applyOtpDigitInput(mutators, index, rawValue),
    handleDigitKeyDown: (index, event) => handleOtpDigitKeyDown(otpDigits, index, event),
    handleDigitPaste: (event) => handleOtpDigitPaste(mutators, event),
    clearOtpTarget: () => {
      setOtpTargetAccount(null);
      setAuthError(null);
    },
    reset: () => {
      setSelectedAccount(null);
      setOtpTargetAccount(null);
      setOtpDigits([...EMPTY_OTP_DIGITS]);
      setAuthError(null);
    },
  };
}
