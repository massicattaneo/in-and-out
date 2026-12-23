import type { DesktopUser } from "@in-and-out/domain";
import { InOutLogo } from "@in-and-out/ui";
import { For, Show } from "solid-js";
import { OTP_DIGITS, type OtpLoginState } from "./createOtpLoginState";

export interface AdminOtpLoginViewProps {
  otpLogin: OtpLoginState;
}

function AuthErrorAlert(props: { message: string }) {
  return (
    <p
      role="alert"
      class="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
    >
      {props.message}
    </p>
  );
}

function AdminAccountOptionButton(props: {
  account: DesktopUser;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={() => props.onSelect()}
      class={`group flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition ${
        props.selected
          ? "border-[#56ab29] bg-[#111111] text-white shadow-sm"
          : "border-transparent bg-white text-stone-900 shadow-2xs hover:border-stone-200 hover:bg-stone-100/80"
      }`}
    >
      <div class="flex min-w-0 items-center gap-3">
        <span
          class={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-xs font-bold uppercase transition ${
            props.selected ? "bg-[#56ab29] text-white" : "bg-[#d3edc4]/60 text-[#36671b]"
          }`}
        >
          {props.account.name.slice(0, 2)}
        </span>
        <div class="min-w-0">
          <div class="truncate text-sm font-semibold">{props.account.name}</div>
          <div class={`truncate text-xs ${props.selected ? "text-stone-300" : "text-stone-500"}`}>
            {props.account.otp.join(", ")}
          </div>
        </div>
      </div>
      <span
        class={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold tracking-wider uppercase ${
          props.selected ? "bg-[#56ab29]/30 text-[#d3edc4]" : "bg-[#f2f9ee] text-[#36671b]"
        }`}
      >
        Admin
      </span>
    </button>
  );
}

function SelectedAccountConfirmation(props: {
  account: DesktopUser;
  requestingOtp: boolean;
  onRequestOtp: () => void;
}) {
  return (
    <div class="rounded-2xl border border-[#56ab29]/30 bg-[#f5faf2] p-4">
      <div class="flex items-center justify-between gap-3">
        <p class="text-sm text-stone-800">
          Tu selección: <strong class="font-semibold text-stone-950">{props.account.name}</strong>
        </p>
        <button
          type="button"
          disabled={props.requestingOtp}
          onClick={() => props.onRequestOtp()}
          class="cursor-pointer rounded-xl bg-[#56ab29] px-5 py-2 text-xs font-semibold tracking-wider text-white uppercase shadow-xs transition hover:bg-[#499322] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {props.requestingOtp ? "Enviando..." : "CONFIRMA"}
        </button>
      </div>
      <p class="mt-2 text-xs text-stone-600">
        Se enviará un código de seguridad para acceder a la aplicación a:{" "}
        <span class="font-medium text-stone-800">{props.account.otp.join(", ")}</span>
      </p>
    </div>
  );
}

function AdminAccountSelectionStep(props: { otpLogin: OtpLoginState }) {
  return (
    <div class="space-y-4">
      <div>
        <label
          class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
          for="admin-account-search"
        >
          Selecciona tu usuario
        </label>
        <div class="relative mt-1.5">
          <svg
            viewBox="0 0 20 20"
            fill="currentColor"
            aria-hidden="true"
            class="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-stone-400"
          >
            <path
              fill-rule="evenodd"
              d="M9 3.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11ZM2 9a7 7 0 1 1 12.452 4.391l3.328 3.329a.75.75 0 1 1-1.06 1.06l-3.329-3.328A7 7 0 0 1 2 9Z"
              clip-rule="evenodd"
            />
          </svg>
          <input
            id="admin-account-search"
            type="text"
            value={props.otpLogin.accountQuery()}
            onInput={(e) => props.otpLogin.setAccountQuery(e.currentTarget.value)}
            placeholder="Buscar administrador..."
            class="w-full rounded-xl border border-stone-300 bg-stone-50/60 py-2.5 pr-3 pl-9 text-sm text-stone-900 transition placeholder:text-stone-400 focus:border-[#56ab29] focus:bg-white focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none"
          />
        </div>
      </div>

      <div class="max-h-64 space-y-1.5 overflow-y-auto rounded-2xl border border-stone-200/90 bg-stone-50/50 p-2">
        <Show
          when={props.otpLogin.filteredAccounts().length > 0}
          fallback={
            <p class="py-6 text-center text-xs text-stone-500">
              No se encontraron cuentas disponibles.
            </p>
          }
        >
          <For each={props.otpLogin.filteredAccounts()}>
            {(account) => (
              <AdminAccountOptionButton
                account={account}
                selected={props.otpLogin.selectedAccount()?.id === account.id}
                onSelect={() => props.otpLogin.selectAccount(account)}
              />
            )}
          </For>
        </Show>
      </div>

      <Show when={props.otpLogin.selectedAccount()}>
        {(account) => (
          <SelectedAccountConfirmation
            account={account()}
            requestingOtp={props.otpLogin.requestingOtp()}
            onRequestOtp={() => void props.otpLogin.requestOtp()}
          />
        )}
      </Show>

      <Show when={props.otpLogin.authError()}>{(msg) => <AuthErrorAlert message={msg()} />}</Show>
    </div>
  );
}

function AdminOtpVerificationStep(props: { target: DesktopUser; otpLogin: OtpLoginState }) {
  return (
    <form
      class="space-y-5 text-center"
      onSubmit={(e) => {
        e.preventDefault();
        void props.otpLogin.submitOtpCode();
      }}
    >
      <div>
        <p class="text-sm font-semibold tracking-wide text-stone-900 uppercase">
          Introduce el código de seguridad
        </p>
        <p class="mt-1 text-xs text-stone-500">
          Enviado por correo para <strong class="text-stone-800">{props.target.name}</strong> (
          {props.target.otp.join(", ")})
        </p>
      </div>

      <div class="flex justify-center gap-2.5">
        <For each={OTP_DIGITS}>
          {(index) => (
            <input
              id={`otp-code-digit-${index}`}
              aria-label={`OTP digit ${index + 1}`}
              type="tel"
              inputMode="numeric"
              maxLength={1}
              autocomplete="one-time-code"
              value={props.otpLogin.otpDigits()[index] ?? ""}
              onFocus={(e) => e.currentTarget.select()}
              onInput={(e) => props.otpLogin.handleDigitInput(index, e.currentTarget.value)}
              onKeyDown={(e) => props.otpLogin.handleDigitKeyDown(index, e)}
              onPaste={(e) => props.otpLogin.handleDigitPaste(e)}
              class="h-12 w-11 rounded-xl border border-stone-300 bg-stone-50/50 text-center text-lg font-bold text-stone-900 transition focus:border-[#56ab29] focus:bg-white focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none"
            />
          )}
        </For>
      </div>

      <Show when={props.otpLogin.authError()}>{(msg) => <AuthErrorAlert message={msg()} />}</Show>

      <div class="flex items-center justify-center gap-3 pt-1">
        <button
          type="button"
          onClick={() => props.otpLogin.clearOtpTarget()}
          class="cursor-pointer rounded-xl border border-stone-300 bg-white px-4 py-2 text-xs font-medium text-stone-700 transition hover:bg-stone-50"
        >
          Cambiar usuario
        </button>
        <button
          type="submit"
          disabled={props.otpLogin.verifyingOtp()}
          class="cursor-pointer rounded-xl bg-[#56ab29] px-6 py-2 text-xs font-semibold tracking-wider text-white uppercase shadow-xs transition hover:bg-[#499322] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {props.otpLogin.verifyingOtp() ? "Verificando..." : "ENTRA"}
        </button>
      </div>
    </form>
  );
}

export function AdminOtpLoginView(props: AdminOtpLoginViewProps) {
  return (
    <div class="flex h-full items-center justify-center overflow-y-auto bg-gradient-to-br from-[#eeeeee] via-[#f4f8f0] to-[#e6f0de] p-4 md:p-8">
      <div class="admin-modal-panel w-full max-w-lg overflow-hidden rounded-3xl border border-stone-200/90 bg-white shadow-xl">
        <div class="flex flex-col items-center border-b border-white/10 bg-[#111111] px-6 py-6 text-center text-white">
          <InOutLogo tone="light" size="lg" />
          <h1 class="mt-4 text-lg font-semibold tracking-tight text-white">
            Acceso de Administración (OTP)
          </h1>
          <p class="mt-1 text-xs text-stone-400">
            Panel de administración · Verificación por código de seguridad
          </p>
        </div>

        <div class="p-6">
          <Show
            when={props.otpLogin.otpTargetAccount()}
            fallback={<AdminAccountSelectionStep otpLogin={props.otpLogin} />}
          >
            {(target) => <AdminOtpVerificationStep target={target()} otpLogin={props.otpLogin} />}
          </Show>
        </div>
      </div>
    </div>
  );
}
