import { COPY, useLocale } from "../i18n";
import type { AuthTabMode } from "./createAuthCardState";

export interface AuthModeTabsProps {
  mode: AuthTabMode;
  onSelectMode: (next: AuthTabMode) => void;
}

const TAB_BASE_CLASS =
  "cursor-pointer rounded-xl px-3 py-2 text-xs font-semibold transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#56ab29] sm:text-sm";

function tabClass(active: boolean): string {
  return `${TAB_BASE_CLASS} ${
    active ? "bg-[#111111] text-white shadow-xs" : "text-[#555555] hover:text-[#111111]"
  }`;
}

export function AuthModeTabs(props: AuthModeTabsProps) {
  const { t } = useLocale();

  return (
    <div
      class="grid grid-cols-3 gap-1 rounded-2xl bg-[#eeeeee] p-1"
      role="tablist"
      aria-label="Authentication methods"
    >
      <button
        type="button"
        role="tab"
        aria-selected={props.mode === "otp"}
        onClick={() => props.onSelectMode("otp")}
        class={tabClass(props.mode === "otp")}
      >
        {t(COPY.auth.tabs.otp)}
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={props.mode === "password"}
        onClick={() => props.onSelectMode("password")}
        class={tabClass(props.mode === "password")}
      >
        {t(COPY.auth.tabs.password)}
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={props.mode === "register"}
        onClick={() => props.onSelectMode("register")}
        class={tabClass(props.mode === "register")}
      >
        {t(COPY.auth.tabs.register)}
      </button>
    </div>
  );
}
