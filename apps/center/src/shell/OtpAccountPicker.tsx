import type { DesktopUser } from "@in-and-out/domain";
import { For, Show } from "solid-js";

function getAccountKindBadgeClass(kind: DesktopUser["kind"], selected: boolean): string {
  if (kind === "admin") {
    return selected ? "bg-white/15 text-stone-200" : "bg-stone-100 text-stone-600";
  }
  return selected ? "bg-[#56ab29]/30 text-[#d3edc4]" : "bg-[#f2f9ee] text-[#36671b]";
}

interface AccountOptionButtonProps {
  account: DesktopUser;
  selected: boolean;
  onSelect: (account: DesktopUser) => void;
}

function AccountOptionButton(props: AccountOptionButtonProps) {
  return (
    <button
      type="button"
      onClick={() => props.onSelect(props.account)}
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
        class={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold tracking-wider uppercase ${getAccountKindBadgeClass(
          props.account.kind,
          props.selected,
        )}`}
      >
        {props.account.kind === "admin" ? "Admin" : "Centro"}
      </span>
    </button>
  );
}

export interface OtpAccountPickerProps {
  accounts: DesktopUser[];
  query: string;
  onQueryChange: (value: string) => void;
  selectedAccount: DesktopUser | null;
  onSelectAccount: (account: DesktopUser) => void;
  requestingOtp: boolean;
  onRequestOtp: () => void;
  authError: string | null;
}

export function OtpAccountPicker(props: OtpAccountPickerProps) {
  return (
    <div class="space-y-4">
      <div>
        <label
          class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
          for="desktop-account-search"
        >
          Selecciona tu centro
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
            id="desktop-account-search"
            type="text"
            value={props.query}
            onInput={(e) => props.onQueryChange(e.currentTarget.value)}
            placeholder="Buscar centro..."
            class="w-full rounded-xl border border-stone-300 bg-stone-50/60 py-2.5 pr-3 pl-9 text-sm text-stone-900 transition placeholder:text-stone-400 focus:border-[#56ab29] focus:bg-white focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none"
          />
        </div>
      </div>

      <div class="max-h-64 space-y-1.5 overflow-y-auto rounded-2xl border border-stone-200/90 bg-stone-50/50 p-2">
        <Show
          when={props.accounts.length > 0}
          fallback={
            <p class="py-6 text-center text-xs text-stone-500">
              No se encontraron centros disponibles.
            </p>
          }
        >
          <For each={props.accounts}>
            {(account) => (
              <AccountOptionButton
                account={account}
                selected={props.selectedAccount?.id === account.id}
                onSelect={props.onSelectAccount}
              />
            )}
          </For>
        </Show>
      </div>

      <Show when={props.selectedAccount}>
        {(account) => (
          <div class="rounded-2xl border border-[#56ab29]/30 bg-[#f5faf2] p-4">
            <div class="flex items-center justify-between gap-3">
              <p class="text-sm text-stone-800">
                Tu selección: <strong class="font-semibold text-stone-950">{account().name}</strong>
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
              <span class="font-medium text-stone-800">{account().otp.join(", ")}</span>
            </p>
          </div>
        )}
      </Show>

      <Show when={props.authError}>
        {(msg) => (
          <p
            role="alert"
            class="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
          >
            {msg()}
          </p>
        )}
      </Show>
    </div>
  );
}
