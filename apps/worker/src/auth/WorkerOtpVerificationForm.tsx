import type { DesktopUser } from "@in-and-out/domain";
import { For, Show } from "solid-js";

const OTP_DIGITS = [0, 1, 2, 3, 4, 5] as const;

export interface WorkerOtpVerificationFormProps {
  targetAccount: DesktopUser;
  otpDigits: string[];
  verifyingOtp: boolean;
  authError: string | null;
  onDigitInput: (index: number, rawValue: string) => void;
  onDigitKeyDown: (index: number, event: KeyboardEvent) => void;
  onDigitPaste: (event: ClipboardEvent) => void;
  onSubmit: () => void;
  onChangeAccount: () => void;
}

export function WorkerOtpVerificationForm(props: WorkerOtpVerificationFormProps) {
  return (
    <form
      class="space-y-5 text-center"
      onSubmit={(e) => {
        e.preventDefault();
        props.onSubmit();
      }}
    >
      <div>
        <p class="text-sm font-semibold tracking-wide text-stone-900 uppercase">
          Introduce el código de seguridad
        </p>
        <p class="mt-1 text-xs text-stone-500">
          Enviado por correo para <strong class="text-stone-800">{props.targetAccount.name}</strong>{" "}
          ({props.targetAccount.otp.join(", ")})
        </p>
      </div>

      <div class="flex justify-center gap-2">
        <For each={OTP_DIGITS}>
          {(index) => (
            <input
              id={`otp-code-digit-${index}`}
              aria-label={`OTP digit ${index + 1}`}
              type="tel"
              inputMode="numeric"
              maxLength={1}
              autocomplete="one-time-code"
              value={props.otpDigits[index] ?? ""}
              onFocus={(e) => e.currentTarget.select()}
              onInput={(e) => props.onDigitInput(index, e.currentTarget.value)}
              onKeyDown={(e) => props.onDigitKeyDown(index, e)}
              onPaste={(e) => props.onDigitPaste(e)}
              class="h-12 w-11 rounded-xl border border-stone-300 bg-stone-50/50 text-center text-lg font-bold text-stone-900 transition focus:border-[#56ab29] focus:bg-white focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none"
            />
          )}
        </For>
      </div>

      <Show when={props.authError}>
        {(msg) => (
          <p
            role="alert"
            class="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-700"
          >
            {msg()}
          </p>
        )}
      </Show>

      <div class="flex flex-col gap-2.5 pt-1 sm:flex-row sm:justify-center">
        <button
          type="submit"
          disabled={props.verifyingOtp}
          class="min-h-[44px] w-full cursor-pointer rounded-xl bg-[#56ab29] px-6 py-2.5 text-xs font-semibold tracking-wider text-white uppercase shadow-xs transition hover:bg-[#499322] disabled:cursor-not-allowed disabled:opacity-50 sm:order-2 sm:w-auto"
        >
          {props.verifyingOtp ? "Verificando..." : "ENTRA"}
        </button>
        <button
          type="button"
          onClick={() => props.onChangeAccount()}
          class="min-h-[44px] w-full cursor-pointer rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-xs font-medium text-stone-700 transition hover:bg-stone-50 sm:order-1 sm:w-auto"
        >
          Cambiar usuario
        </button>
      </div>
    </form>
  );
}
