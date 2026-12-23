import { InOutLogo } from "@in-and-out/ui";
import { A, useLocation } from "@solidjs/router";
import { createMemo, createSignal, For, onCleanup, onMount, Show } from "solid-js";
import {
  ADMIN_DROPDOWN_GROUP_LABELS,
  ADMIN_NAV_GROUPS,
  isNavGroupActive,
  resolveActiveSubmenuBreadcrumb,
  type AdminBreadcrumb,
  type AdminNavGroup,
} from "./adminNavigation";

export interface AdminHeaderProps {
  authenticated: boolean;
  onSignOut: () => void;
}

function AdminBreadcrumbNav(props: { crumb: AdminBreadcrumb }) {
  return (
    <nav
      aria-label="Ruta actual"
      class="hidden min-w-0 items-center gap-1.5 text-xs sm:inline-flex"
    >
      <span aria-hidden="true" class="text-white/25">
        /
      </span>
      <span class="shrink-0 text-stone-400">{props.crumb.groupLabel}</span>
      <span aria-hidden="true" class="text-stone-600">
        ›
      </span>
      <span class="truncate font-medium text-white">{props.crumb.itemLabel}</span>
    </nav>
  );
}

function DesktopDropdownGroup(props: {
  group: AdminNavGroup;
  pathname: string;
  isOpen: boolean;
  onToggle: () => void;
  onClose: () => void;
}) {
  const isRightAligned = () => props.group.label === "Sistema" || props.group.label === "Marketing";

  return (
    <div class="relative shrink-0">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={props.isOpen}
        onClick={() => props.onToggle()}
        class={`inline-flex cursor-pointer items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap transition ${
          isNavGroupActive(props.pathname, props.group.items) || props.isOpen
            ? "bg-white/15 text-white"
            : "text-stone-400 hover:bg-white/[0.06] hover:text-stone-200"
        }`}
      >
        <span>{props.group.label}</span>
        <span aria-hidden="true" class="text-[10px] opacity-80">
          ▾
        </span>
      </button>

      <Show when={props.isOpen}>
        <div
          role="menu"
          aria-label={props.group.label}
          class={`absolute top-full z-50 mt-2 w-48 overflow-hidden rounded-xl border border-white/15 bg-[#1a1a1a] p-1.5 shadow-2xl ${
            isRightAligned() ? "right-0" : "left-0"
          }`}
        >
          <For each={props.group.items}>
            {(item) => (
              <A
                href={item.href}
                role="menuitem"
                onClick={() => props.onClose()}
                activeClass="bg-[#56ab29]/25 text-white"
                inactiveClass="text-stone-300 hover:bg-white/[0.08] hover:text-white"
                class="block rounded-lg px-3 py-2 text-xs font-medium transition"
              >
                {item.label}
              </A>
            )}
          </For>
        </div>
      </Show>
    </div>
  );
}

function MobileNavDrawer(props: { onNavigate: () => void }) {
  return (
    <div class="absolute top-14 right-0 left-0 z-40 border-b border-white/15 bg-[#111111] px-4 py-3 shadow-xl md:hidden">
      <div class="space-y-3">
        <For each={ADMIN_NAV_GROUPS}>
          {(group) => (
            <div>
              <div class="mb-1.5 px-2 text-[10px] font-semibold tracking-wider text-stone-400 uppercase">
                {group.label}
              </div>
              <div class="flex flex-wrap gap-1.5">
                <For each={group.items}>
                  {(item) => (
                    <A
                      href={item.href}
                      end={item.end}
                      onClick={() => props.onNavigate()}
                      activeClass="bg-white/15 text-white"
                      inactiveClass="bg-white/[0.04] text-stone-300 hover:bg-white/[0.1]"
                      class="rounded-lg px-3 py-1.5 text-xs font-medium transition"
                    >
                      {item.label}
                    </A>
                  )}
                </For>
              </div>
            </div>
          )}
        </For>
      </div>
    </div>
  );
}

export function AdminHeader(props: AdminHeaderProps) {
  const location = useLocation();
  const [mobileNavOpen, setMobileNavOpen] = createSignal(false);
  const [openDropdown, setOpenDropdown] = createSignal<string | null>(null);
  let navRef: HTMLElement | undefined;

  const activeSubmenuBreadcrumb = createMemo(() =>
    resolveActiveSubmenuBreadcrumb(location.pathname),
  );

  onMount(() => {
    const handleDocumentClick = (event: MouseEvent) => {
      if (openDropdown() && navRef && !navRef.contains(event.target as Node)) {
        setOpenDropdown(null);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpenDropdown(null);
        setMobileNavOpen(false);
      }
    };
    document.addEventListener("click", handleDocumentClick);
    document.addEventListener("keydown", handleKeyDown);
    onCleanup(() => {
      document.removeEventListener("click", handleDocumentClick);
      document.removeEventListener("keydown", handleKeyDown);
    });
  });

  return (
    <header class="relative z-30 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-white/10 bg-[#111111] px-4 text-white">
      <Show when={props.authenticated} fallback={<InOutLogo tone="light" size="sm" />}>
        <div class="flex min-w-0 items-center gap-2.5">
          <A href="/" aria-label="Inicio" class="inline-flex shrink-0 items-center gap-2.5">
            <InOutLogo tone="light" size="sm" />
            <span class="rounded-md bg-[#56ab29]/20 px-2 py-0.5 text-[10px] font-semibold tracking-wider text-[#d3edc4] uppercase">
              Admin
            </span>
          </A>
          <Show when={activeSubmenuBreadcrumb()}>
            {(crumb) => <AdminBreadcrumbNav crumb={crumb()} />}
          </Show>
        </div>
      </Show>

      <Show when={props.authenticated}>
        <div class="flex min-w-0 flex-1 items-center justify-end gap-2">
          <nav
            ref={navRef}
            aria-label="Navegación principal"
            class="hidden items-center gap-1 py-1 md:flex"
          >
            <For each={ADMIN_NAV_GROUPS}>
              {(group, groupIndex) => (
                <>
                  <Show when={groupIndex() > 0}>
                    <span aria-hidden="true" class="mx-1 h-4 w-px shrink-0 bg-white/15" />
                  </Show>
                  <Show
                    when={ADMIN_DROPDOWN_GROUP_LABELS.has(group.label)}
                    fallback={
                      <For each={group.items}>
                        {(item) => (
                          <A
                            href={item.href}
                            end={item.end}
                            onClick={() => setOpenDropdown(null)}
                            activeClass="bg-white/15 text-white"
                            inactiveClass="text-stone-400 hover:bg-white/[0.06] hover:text-stone-200"
                            class="shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap transition"
                          >
                            {item.label}
                          </A>
                        )}
                      </For>
                    }
                  >
                    <DesktopDropdownGroup
                      group={group}
                      pathname={location.pathname}
                      isOpen={openDropdown() === group.label}
                      onToggle={() =>
                        setOpenDropdown((prev) => (prev === group.label ? null : group.label))
                      }
                      onClose={() => setOpenDropdown(null)}
                    />
                  </Show>
                </>
              )}
            </For>
          </nav>

          <button
            type="button"
            aria-label="Abrir menú de navegación"
            aria-expanded={mobileNavOpen()}
            onClick={() => setMobileNavOpen((prev) => !prev)}
            class="inline-flex cursor-pointer items-center rounded-lg border border-white/15 bg-white/[0.05] px-2.5 py-1.5 text-xs font-medium text-stone-200 transition hover:bg-white/[0.12] md:hidden"
          >
            Menú
          </button>

          <button
            type="button"
            onClick={() => {
              setMobileNavOpen(false);
              setOpenDropdown(null);
              props.onSignOut();
            }}
            class="shrink-0 cursor-pointer rounded-lg border border-white/15 bg-white/[0.05] px-3 py-1.5 text-xs font-medium text-stone-200 transition hover:border-white/25 hover:bg-white/[0.12] hover:text-white"
          >
            Logout
          </button>
        </div>

        <Show when={mobileNavOpen()}>
          <MobileNavDrawer onNavigate={() => setMobileNavOpen(false)} />
        </Show>
      </Show>
    </header>
  );
}
