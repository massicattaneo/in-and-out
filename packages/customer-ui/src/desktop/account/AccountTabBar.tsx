import { For, Show, type Accessor } from "solid-js";
import { COPY, useLocale } from "../i18n";
import type { AccountTabId } from "./accountFormatting";

export interface AccountTabBarProps {
  activeTab: Accessor<AccountTabId>;
  onSelectTab: (tab: AccountTabId) => void;
  upcomingCount: Accessor<number>;
  pastCount: Accessor<number>;
  ordersCount: Accessor<number>;
}

export function AccountTabBar(props: AccountTabBarProps) {
  const { t } = useLocale();

  const tabs = () =>
    [
      ["bookings", COPY.account.tabs.bookings, props.upcomingCount()],
      ["pastBookings", COPY.account.tabs.pastBookings, props.pastCount()],
      ["orders", COPY.account.tabs.orders, props.ordersCount()],
      ["profile", COPY.account.tabs.profile, null],
    ] as const;

  return (
    <div
      class="grid grid-cols-2 gap-1.5 rounded-2xl border border-stone-200 bg-white p-1.5 shadow-xs sm:flex sm:flex-wrap sm:gap-2 sm:p-2"
      role="tablist"
    >
      <For each={tabs()}>
        {([id, label, count]) => (
          <button
            type="button"
            role="tab"
            aria-selected={props.activeTab() === id}
            onClick={() => props.onSelectTab(id)}
            class={`flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl px-2.5 py-2.5 text-xs font-semibold whitespace-nowrap transition-colors sm:w-auto sm:gap-2 sm:px-4 sm:py-2 sm:text-sm ${
              props.activeTab() === id
                ? "bg-[#111111] text-white shadow-xs"
                : "bg-stone-50 text-[#555555] hover:bg-[#eeeeee] hover:text-[#111111] sm:bg-transparent"
            }`}
          >
            <span class="truncate">{t(label)}</span>
            <Show when={count !== null}>
              <span
                class={`shrink-0 rounded-full px-1.5 py-0.5 text-[11px] tabular-nums sm:px-2 ${
                  props.activeTab() === id
                    ? "bg-[#56ab29] text-white"
                    : "bg-[#eeeeee] text-[#555555]"
                }`}
              >
                {count}
              </span>
            </Show>
          </button>
        )}
      </For>
    </div>
  );
}
