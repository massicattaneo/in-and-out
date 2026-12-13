import "@in-and-out/ui/styles.css";
import "./admin.css";
import { createAdminApiClient, type AdminApiClient } from "@in-and-out/api-client";
import type { DesktopAuthMeResponse, DesktopUser } from "@in-and-out/domain";
import { InOutLogo } from "@in-and-out/ui";
import {
  A,
  createMemoryHistory,
  MemoryRouter,
  Navigate,
  Route,
  Router,
  useLocation,
  type RouteSectionProps,
} from "@solidjs/router";
import { createMemo, createSignal, For, onCleanup, onMount, Show } from "solid-js";
import { AjustesPage } from "./pages/AjustesPage";
import { BeautyPartiesPage } from "./pages/BeautyPartiesPage";
import { FotosPage } from "./pages/FotosPage";
import { BonosPage } from "./pages/BonosPage";
import { CalendarioPage } from "./pages/CalendarioPage";
import { CentrosPage } from "./pages/CentrosPage";
import { CierresPage } from "./pages/CierresPage";
import { CitasRapidasPage } from "./pages/CitasRapidasPage";
import { ClientesPage } from "./pages/ClientesPage";
import { EmpleadosPage } from "./pages/EmpleadosPage";
import { EquiposPage } from "./pages/EquiposPage";
import { EstadisticasPage } from "./pages/EstadisticasPage";
import { HomePage } from "./pages/HomePage";
import { NovedadesPage } from "./pages/NovedadesPage";
import { ProductosPage } from "./pages/ProductosPage";
import { PromocionesPage } from "./pages/PromocionesPage";
import { SesionesPage } from "./pages/SesionesPage";
import { TratamientosPage } from "./pages/TratamientosPage";
import { TrimestresPage } from "./pages/TrimestresPage";
import { FinanceBbvaPage } from "./pages/finanzas/FinanceBbvaPage";
import { FinanceBenefitsPage } from "./pages/finanzas/FinanceBenefitsPage";
import { FinanceExpensesBreakdownPage } from "./pages/finanzas/FinanceExpensesBreakdownPage";
import { FinanceIvaPage } from "./pages/finanzas/FinanceIvaPage";
import { FinanceReceivedInvoicesPage } from "./pages/finanzas/FinanceReceivedInvoicesPage";

/** Separate from center and worker keys: all apps share the same origin on the unified server. */
const ADMIN_TOKEN_KEY = "inout_admin_bearer_token";
const OTP_DIGITS = [0, 1, 2, 3, 4, 5] as const;

/** Router base derived from Vite `base` (e.g. "/admin/" -> "/admin"). */
const ROUTER_BASE = import.meta.env.BASE_URL.replace(/\/+$/, "");

/**
 * API origin: explicit `VITE_API_URL` (dev against a separate API server), otherwise the
 * same origin that serves the app (unified server serving the admin build as static assets).
 */
function resolveDefaultApiBaseUrl(): string {
  const fromEnv = import.meta.env.VITE_API_URL as string | undefined;
  if (fromEnv) return fromEnv;
  if (typeof window !== "undefined") return window.location.origin;
  return "http://localhost:4000";
}

function readStoredToken(): string | null {
  try {
    return typeof localStorage !== "undefined" ? localStorage.getItem(ADMIN_TOKEN_KEY) : null;
  } catch {
    return null;
  }
}

function writeStoredToken(token: string | null) {
  try {
    if (typeof localStorage === "undefined") return;
    if (token) {
      localStorage.setItem(ADMIN_TOKEN_KEY, token);
    } else {
      localStorage.removeItem(ADMIN_TOKEN_KEY);
    }
  } catch {
    // Ignore storage errors in restricted webviews.
  }
}

export interface AdminAppProps {
  apiBaseUrl?: string;
  adminClient?: AdminApiClient;
  initialUrl?: string;
}

export function AdminApp(props: AdminAppProps = {}) {
  const apiBaseUrl = () => props.apiBaseUrl ?? resolveDefaultApiBaseUrl();
  const [bearerToken, setBearerToken] = createSignal<string | null>(readStoredToken());

  const adminClient = createMemo<AdminApiClient>(() => {
    if (props.adminClient) return props.adminClient;
    return createAdminApiClient({
      baseUrl: apiBaseUrl(),
      credentials: "omit",
      getHeaders: (): Record<string, string> => {
        const token = bearerToken();
        return token ? { Authorization: `Bearer ${token}` } : {};
      },
    });
  });

  const [authState, setAuthState] = createSignal<DesktopAuthMeResponse | null>(null);
  const [accounts, setAccounts] = createSignal<DesktopUser[]>([]);
  const [loadingWorkspace, setLoadingWorkspace] = createSignal(true);
  const [loadError, setLoadError] = createSignal<string | null>(null);

  const [accountQuery, setAccountQuery] = createSignal("");
  const [selectedAccount, setSelectedAccount] = createSignal<DesktopUser | null>(null);
  const [otpTargetAccount, setOtpTargetAccount] = createSignal<DesktopUser | null>(null);
  const [otpDigits, setOtpDigits] = createSignal<string[]>(["", "", "", "", "", ""]);
  const [requestingOtp, setRequestingOtp] = createSignal(false);
  const [verifyingOtp, setVerifyingOtp] = createSignal(false);
  const [authError, setAuthError] = createSignal<string | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = createSignal(false);
  const [openDropdown, setOpenDropdown] = createSignal<string | null>(null);

  const dropdownGroupLabels = new Set([
    "Finanzas",
    "Equipo",
    "Estudio",
    "Catálogo",
    "Marketing",
    "Sistema",
  ]);

  const navGroups: Array<{
    label: string;
    items: Array<{ href: string; label: string; end?: boolean }>;
  }> = [
    {
      label: "Inicio",
      items: [{ href: "/", label: "Inicio", end: true }],
    },
    {
      label: "Finanzas",
      items: [
        { href: "/finanzas/bbva", label: "Gastos BBVA" },
        { href: "/finanzas/iva", label: "Facturas e IVA" },
        { href: "/finanzas/recibidas", label: "Facturas recibidas" },
        { href: "/finanzas/gastos", label: "Dónde va el dinero" },
        { href: "/finanzas/beneficios", label: "Beneficios" },
      ],
    },
    {
      label: "Estadísticas",
      items: [{ href: "/estadisticas", label: "Estadísticas" }],
    },
    {
      label: "Clientes",
      items: [{ href: "/clientes", label: "Clientes" }],
    },
    {
      label: "Equipo",
      items: [
        { href: "/empleados", label: "Empleados" },
        { href: "/cierres", label: "Cierres" },
        { href: "/calendario", label: "Calendario" },
      ],
    },
    {
      label: "Estudio",
      items: [
        { href: "/centros", label: "Centros" },
        { href: "/equipos", label: "Equipos" },
        { href: "/citas-rapidas", label: "Citas Rápidas" },
      ],
    },
    {
      label: "Catálogo",
      items: [
        { href: "/tratamientos", label: "Tratamientos" },
        { href: "/productos", label: "Productos" },
        { href: "/bonos", label: "Bonos" },
        { href: "/beauty-parties", label: "Beauty Parties" },
        { href: "/fotos", label: "Fotos" },
      ],
    },
    {
      label: "Marketing",
      items: [
        { href: "/promociones", label: "Promociones" },
        { href: "/novedades", label: "Novedades" },
      ],
    },
    {
      label: "Sistema",
      items: [
        { href: "/ajustes", label: "Ajustes" },
        { href: "/sesiones", label: "Sesiones" },
      ],
    },
  ];

  const filteredAccounts = createMemo(() => {
    const q = accountQuery().trim().toLowerCase();
    const list = accounts().filter((account) => account.kind === "admin");
    if (!q) return list;
    return list.filter(
      (account) =>
        account.name.toLowerCase().includes(q) ||
        account.id.toLowerCase().includes(q) ||
        account.otp.some((email) => email.toLowerCase().includes(q)),
    );
  });

  const otpCode = createMemo(() => otpDigits().join(""));

  const refreshWorkspace = async () => {
    setLoadingWorkspace(true);
    setLoadError(null);
    const client = adminClient();
    try {
      const [, me] = await Promise.all([client.health.query(), client.auth.me.query()]);
      setAuthState(me);

      if (!me.authenticated) {
        const availableAccounts = await client.auth.accounts.query();
        setAccounts(availableAccounts);
      }
    } catch (error) {
      setLoadError(
        error instanceof Error ? error.message : "No se pudo conectar con el servidor de admin",
      );
    } finally {
      setLoadingWorkspace(false);
    }
  };

  onMount(() => {
    void refreshWorkspace();
  });

  const selectAccount = (account: DesktopUser) => {
    setSelectedAccount(account);
    setOtpTargetAccount(null);
    setOtpDigits(["", "", "", "", "", ""]);
    setAuthError(null);
  };

  const handleRequestOtp = async () => {
    const account = selectedAccount();
    if (!account) return;

    setAuthError(null);
    setRequestingOtp(true);
    try {
      await adminClient().auth.requestOtp.mutate({ userId: account.id });
      setOtpTargetAccount(account);
      setOtpDigits(["", "", "", "", "", ""]);
      setTimeout(() => {
        document.getElementById("otp-code-digit-0")?.focus();
      }, 0);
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
      const res = await adminClient().auth.verifyOtp.mutate({
        userId: account.id,
        code,
      });
      setBearerToken(res.token);
      writeStoredToken(res.token);
      setSelectedAccount(null);
      setOtpTargetAccount(null);
      setOtpDigits(["", "", "", "", "", ""]);
      await refreshWorkspace();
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
      if (sliced.length === 6) {
        void submitOtpCode(nextDigits.join(""));
      }
      return;
    }

    nextDigits[index] = clean;
    setOtpDigits(nextDigits);
    if (clean && index < 5) {
      document.getElementById(`otp-code-digit-${index + 1}`)?.focus();
    }
  };

  const handleDigitKeyDown = (index: number, event: KeyboardEvent) => {
    if (event.key === "Backspace" && !otpDigits()[index] && index > 0) {
      document.getElementById(`otp-code-digit-${index - 1}`)?.focus();
    }
  };

  const handleDigitPaste = (event: ClipboardEvent) => {
    const pasted = event.clipboardData?.getData("text")?.replace(/\D/g, "") ?? "";
    if (pasted.length !== 6) return;
    event.preventDefault();
    const digits = pasted.split("");
    setOtpDigits(digits);
    void submitOtpCode(pasted);
  };

  const handleSignOut = async () => {
    if (bearerToken()) {
      try {
        await adminClient().auth.logout.mutate();
      } catch {
        // Ignore network/expired errors when revoking token on logout.
      }
    }
    setBearerToken(null);
    writeStoredToken(null);
    setAuthState({ authenticated: false, user: null });
    setSelectedAccount(null);
    setOtpTargetAccount(null);
    setOtpDigits(["", "", "", "", "", ""]);
    setAuthError(null);
    try {
      const availableAccounts = await adminClient().auth.accounts.query();
      setAccounts(availableAccounts);
    } catch (error) {
      setLoadError(
        error instanceof Error ? error.message : "No se pudo conectar con el servidor de admin",
      );
    }
  };

  const renderShell = (routeProps: RouteSectionProps) => {
    const location = useLocation();
    let navRef: HTMLElement | undefined;

    const isGroupActive = (items: Array<{ href: string }>) => {
      const path = location.pathname;
      return items.some((item) => path === item.href || path.endsWith(item.href));
    };

    const activeSubmenuBreadcrumb = createMemo(() => {
      const path = location.pathname;
      for (const group of navGroups) {
        if (!dropdownGroupLabels.has(group.label)) continue;
        const matched = group.items.find(
          (item) => path === item.href || path.endsWith(item.href),
        );
        if (matched) {
          return { groupLabel: group.label, itemLabel: matched.label };
        }
      }
      return null;
    });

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
      <div class="flex h-screen flex-col overflow-hidden bg-[#eeeeee] text-[#111111]">
        <header class="relative z-30 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-white/10 bg-[#111111] px-4 text-white">
          <Show when={authState()?.authenticated} fallback={<InOutLogo tone="light" size="sm" />}>
            <div class="flex min-w-0 items-center gap-2.5">
              <A href="/" aria-label="Inicio" class="inline-flex shrink-0 items-center gap-2.5">
                <InOutLogo tone="light" size="sm" />
                <span class="rounded-md bg-[#56ab29]/20 px-2 py-0.5 text-[10px] font-semibold tracking-wider text-[#d3edc4] uppercase">
                  Admin
                </span>
              </A>
              <Show when={activeSubmenuBreadcrumb()}>
                {(crumb) => (
                  <nav
                    aria-label="Ruta actual"
                    class="hidden min-w-0 items-center gap-1.5 text-xs sm:inline-flex"
                  >
                    <span aria-hidden="true" class="text-white/25">
                      /
                    </span>
                    <span class="shrink-0 text-stone-400">{crumb().groupLabel}</span>
                    <span aria-hidden="true" class="text-stone-600">
                      ›
                    </span>
                    <span class="truncate font-medium text-white">{crumb().itemLabel}</span>
                  </nav>
                )}
              </Show>
            </div>
          </Show>

          <Show when={authState()?.authenticated}>
            <div class="flex min-w-0 flex-1 items-center justify-end gap-2">
              <nav
                ref={navRef}
                aria-label="Navegación principal"
                class="hidden items-center gap-1 py-1 md:flex"
              >
                <For each={navGroups}>
                  {(group, groupIndex) => (
                    <>
                      <Show when={groupIndex() > 0}>
                        <span
                          aria-hidden="true"
                          class="mx-1 h-4 w-px shrink-0 bg-white/15"
                        />
                      </Show>

                      <Show
                        when={dropdownGroupLabels.has(group.label)}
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
                        <div class="relative shrink-0">
                          <button
                            type="button"
                            aria-haspopup="menu"
                            aria-expanded={openDropdown() === group.label}
                            onClick={() =>
                              setOpenDropdown((prev) => (prev === group.label ? null : group.label))
                            }
                            class={`inline-flex cursor-pointer items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap transition ${
                              isGroupActive(group.items) || openDropdown() === group.label
                                ? "bg-white/15 text-white"
                                : "text-stone-400 hover:bg-white/[0.06] hover:text-stone-200"
                            }`}
                          >
                            <span>{group.label}</span>
                            <span aria-hidden="true" class="text-[10px] opacity-80">
                              ▾
                            </span>
                          </button>

                          <Show when={openDropdown() === group.label}>
                            <div
                              role="menu"
                              aria-label={group.label}
                              class={`absolute top-full z-50 mt-2 w-48 overflow-hidden rounded-xl border border-white/15 bg-[#1a1a1a] p-1.5 shadow-2xl ${
                                group.label === "Sistema" || group.label === "Marketing"
                                  ? "right-0"
                                  : "left-0"
                              }`}
                            >
                              <For each={group.items}>
                                {(item) => (
                                  <A
                                    href={item.href}
                                    role="menuitem"
                                    onClick={() => setOpenDropdown(null)}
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
                  void handleSignOut();
                }}
                class="shrink-0 cursor-pointer rounded-lg border border-white/15 bg-white/[0.05] px-3 py-1.5 text-xs font-medium text-stone-200 transition hover:border-white/25 hover:bg-white/[0.12] hover:text-white"
              >
                Logout
              </button>
            </div>

            <Show when={mobileNavOpen()}>
              <div class="absolute top-14 right-0 left-0 z-40 border-b border-white/15 bg-[#111111] px-4 py-3 shadow-xl md:hidden">
                <div class="space-y-3">
                  <For each={navGroups}>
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
                                onClick={() => setMobileNavOpen(false)}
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
            </Show>
          </Show>
        </header>

      <main class="min-h-0 flex-1 overflow-hidden">
        <Show when={loadError()}>
          {(err) => (
            <div class="m-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              <div class="font-semibold">Error de conexión con el servidor</div>
              <div class="mt-1">{err()}</div>
              <button
                type="button"
                onClick={() => void refreshWorkspace()}
                class="mt-3 rounded-lg bg-rose-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-800"
              >
                Reintentar
              </button>
            </div>
          )}
        </Show>

        <Show
          when={!loadingWorkspace()}
          fallback={<p class="p-4 text-sm text-stone-500">Conectando con el servidor...</p>}
        >
          <Show
            when={authState()?.authenticated}
            fallback={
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
                      when={otpTargetAccount()}
                      fallback={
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
                                value={accountQuery()}
                                onInput={(e) => setAccountQuery(e.currentTarget.value)}
                                placeholder="Buscar administrador..."
                                class="w-full rounded-xl border border-stone-300 bg-stone-50/60 py-2.5 pr-3 pl-9 text-sm text-stone-900 transition placeholder:text-stone-400 focus:border-[#56ab29] focus:bg-white focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none"
                              />
                            </div>
                          </div>

                          <div class="max-h-64 space-y-1.5 overflow-y-auto rounded-2xl border border-stone-200/90 bg-stone-50/50 p-2">
                            <Show
                              when={filteredAccounts().length > 0}
                              fallback={
                                <p class="py-6 text-center text-xs text-stone-500">
                                  No se encontraron cuentas disponibles.
                                </p>
                              }
                            >
                              <For each={filteredAccounts()}>
                                {(account) => {
                                  const isSelected = () => selectedAccount()?.id === account.id;
                                  return (
                                    <button
                                      type="button"
                                      onClick={() => selectAccount(account)}
                                      class={`group flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition ${
                                        isSelected()
                                          ? "border-[#56ab29] bg-[#111111] text-white shadow-sm"
                                          : "border-transparent bg-white text-stone-900 shadow-2xs hover:border-stone-200 hover:bg-stone-100/80"
                                      }`}
                                    >
                                      <div class="flex min-w-0 items-center gap-3">
                                        <span
                                          class={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-xs font-bold uppercase transition ${
                                            isSelected()
                                              ? "bg-[#56ab29] text-white"
                                              : "bg-[#d3edc4]/60 text-[#36671b]"
                                          }`}
                                        >
                                          {account.name.slice(0, 2)}
                                        </span>
                                        <div class="min-w-0">
                                          <div class="truncate text-sm font-semibold">
                                            {account.name}
                                          </div>
                                          <div
                                            class={`truncate text-xs ${
                                              isSelected() ? "text-stone-300" : "text-stone-500"
                                            }`}
                                          >
                                            {account.otp.join(", ")}
                                          </div>
                                        </div>
                                      </div>
                                      <span
                                        class={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold tracking-wider uppercase ${
                                          isSelected()
                                            ? "bg-[#56ab29]/30 text-[#d3edc4]"
                                            : "bg-[#f2f9ee] text-[#36671b]"
                                        }`}
                                      >
                                        Admin
                                      </span>
                                    </button>
                                  );
                                }}
                              </For>
                            </Show>
                          </div>

                          <Show when={selectedAccount()}>
                            {(account) => (
                              <div class="rounded-2xl border border-[#56ab29]/30 bg-[#f5faf2] p-4">
                                <div class="flex items-center justify-between gap-3">
                                  <p class="text-sm text-stone-800">
                                    Tu selección:{" "}
                                    <strong class="font-semibold text-stone-950">
                                      {account().name}
                                    </strong>
                                  </p>
                                  <button
                                    type="button"
                                    disabled={requestingOtp()}
                                    onClick={() => void handleRequestOtp()}
                                    class="cursor-pointer rounded-xl bg-[#56ab29] px-5 py-2 text-xs font-semibold tracking-wider text-white uppercase shadow-xs transition hover:bg-[#499322] disabled:cursor-not-allowed disabled:opacity-50"
                                  >
                                    {requestingOtp() ? "Enviando..." : "CONFIRMA"}
                                  </button>
                                </div>
                                <p class="mt-2 text-xs text-stone-600">
                                  Se enviará un código de seguridad para acceder a la aplicación a:{" "}
                                  <span class="font-medium text-stone-800">
                                    {account().otp.join(", ")}
                                  </span>
                                </p>
                              </div>
                            )}
                          </Show>

                          <Show when={authError()}>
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
                      }
                    >
                      {(target) => (
                        <form
                          class="space-y-5 text-center"
                          onSubmit={(e) => {
                            e.preventDefault();
                            void submitOtpCode();
                          }}
                        >
                          <div>
                            <p class="text-sm font-semibold tracking-wide text-stone-900 uppercase">
                              Introduce el código de seguridad
                            </p>
                            <p class="mt-1 text-xs text-stone-500">
                              Enviado por correo para{" "}
                              <strong class="text-stone-800">{target().name}</strong> (
                              {target().otp.join(", ")})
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
                                  value={otpDigits()[index] ?? ""}
                                  onFocus={(e) => e.currentTarget.select()}
                                  onInput={(e) => handleDigitInput(index, e.currentTarget.value)}
                                  onKeyDown={(e) => handleDigitKeyDown(index, e)}
                                  onPaste={handleDigitPaste}
                                  class="h-12 w-11 rounded-xl border border-stone-300 bg-stone-50/50 text-center text-lg font-bold text-stone-900 transition focus:border-[#56ab29] focus:bg-white focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none"
                                />
                              )}
                            </For>
                          </div>

                          <Show when={authError()}>
                            {(msg) => (
                              <p
                                role="alert"
                                class="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
                              >
                                {msg()}
                              </p>
                            )}
                          </Show>

                          <div class="flex items-center justify-center gap-3 pt-1">
                            <button
                              type="button"
                              onClick={() => {
                                setOtpTargetAccount(null);
                                setAuthError(null);
                              }}
                              class="cursor-pointer rounded-xl border border-stone-300 bg-white px-4 py-2 text-xs font-medium text-stone-700 transition hover:bg-stone-50"
                            >
                              Cambiar usuario
                            </button>
                            <button
                              type="submit"
                              disabled={verifyingOtp()}
                              class="cursor-pointer rounded-xl bg-[#56ab29] px-6 py-2 text-xs font-semibold tracking-wider text-white uppercase shadow-xs transition hover:bg-[#499322] disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              {verifyingOtp() ? "Verificando..." : "ENTRA"}
                            </button>
                          </div>
                        </form>
                      )}
                    </Show>
                  </div>
                </div>
              </div>
            }
          >
            {routeProps.children}
          </Show>
        </Show>
      </main>
    </div>
    );
  };

  const HomeShell = () => (
    <HomePage user={authState()?.user ?? null} adminClient={adminClient()} />
  );
  const TrimestresShell = () => <TrimestresPage />;
  const FinanceBbvaShell = () => (
    <FinanceBbvaPage
      adminClient={adminClient()}
      apiBaseUrl={apiBaseUrl()}
      getBearerToken={() => bearerToken()}
    />
  );
  const FinanceIvaShell = () => (
    <FinanceIvaPage
      adminClient={adminClient()}
      apiBaseUrl={apiBaseUrl()}
      getBearerToken={() => bearerToken()}
    />
  );
  const FinanceReceivedInvoicesShell = () => (
    <FinanceReceivedInvoicesPage
      adminClient={adminClient()}
      apiBaseUrl={apiBaseUrl()}
      getBearerToken={() => bearerToken()}
    />
  );
  const FinanceExpensesBreakdownShell = () => (
    <FinanceExpensesBreakdownPage
      adminClient={adminClient()}
      apiBaseUrl={apiBaseUrl()}
      getBearerToken={() => bearerToken()}
    />
  );
  const FinanceBenefitsShell = () => (
    <FinanceBenefitsPage
      adminClient={adminClient()}
      apiBaseUrl={apiBaseUrl()}
      getBearerToken={() => bearerToken()}
    />
  );
  const EstadisticasShell = () => <EstadisticasPage adminClient={adminClient()} />;
  const EmpleadosShell = () => (
    <EmpleadosPage
      adminClient={adminClient()}
      apiBaseUrl={apiBaseUrl()}
      getBearerToken={() => bearerToken()}
    />
  );
  const CierresShell = () => <CierresPage adminClient={adminClient()} />;
  const CalendarioShell = () => <CalendarioPage adminClient={adminClient()} />;
  const CentrosShell = () => <CentrosPage adminClient={adminClient()} />;
  const EquiposShell = () => <EquiposPage adminClient={adminClient()} />;
  const CitasRapidasShell = () => <CitasRapidasPage adminClient={adminClient()} />;
  const TratamientosShell = () => (
    <TratamientosPage
      adminClient={adminClient()}
      apiBaseUrl={apiBaseUrl()}
      getBearerToken={() => bearerToken()}
    />
  );
  const ProductosShell = () => (
    <ProductosPage
      adminClient={adminClient()}
      apiBaseUrl={apiBaseUrl()}
      getBearerToken={() => bearerToken()}
    />
  );
  const BonosShell = () => <BonosPage adminClient={adminClient()} />;
  const BeautyPartiesShell = () => (
    <BeautyPartiesPage
      adminClient={adminClient()}
      apiBaseUrl={apiBaseUrl()}
      getBearerToken={() => bearerToken()}
    />
  );
  const FotosShell = () => (
    <FotosPage
      adminClient={adminClient()}
      apiBaseUrl={apiBaseUrl()}
      getBearerToken={() => bearerToken()}
    />
  );
  const PromocionesShell = () => (
    <PromocionesPage
      adminClient={adminClient()}
      apiBaseUrl={apiBaseUrl()}
      getBearerToken={() => bearerToken()}
    />
  );
  const NovedadesShell = () => (
    <NovedadesPage
      adminClient={adminClient()}
      apiBaseUrl={apiBaseUrl()}
      getBearerToken={() => bearerToken()}
    />
  );
  const AjustesShell = () => <AjustesPage adminClient={adminClient()} />;
  const ClientesShell = () => <ClientesPage adminClient={adminClient()} />;
  const SesionesShell = () => <SesionesPage adminClient={adminClient()} />;

  const renderRoutes = () => (
    <>
      <Route path="/" component={HomeShell} />
      <Route path="/trimestres" component={TrimestresShell} />
      <Route path="/finanzas/bbva" component={FinanceBbvaShell} />
      <Route path="/finanzas/iva" component={FinanceIvaShell} />
      <Route path="/finanzas/recibidas" component={FinanceReceivedInvoicesShell} />
      <Route path="/finanzas/gastos" component={FinanceExpensesBreakdownShell} />
      <Route path="/finanzas/beneficios" component={FinanceBenefitsShell} />
      <Route path="/estadisticas" component={EstadisticasShell} />
      <Route path="/clientes" component={ClientesShell} />
      <Route path="/empleados" component={EmpleadosShell} />
      <Route path="/cierres" component={CierresShell} />
      <Route path="/calendario" component={CalendarioShell} />
      <Route path="/centros" component={CentrosShell} />
      <Route path="/equipos" component={EquiposShell} />
      <Route path="/citas-rapidas" component={CitasRapidasShell} />
      <Route path="/tratamientos" component={TratamientosShell} />
      <Route path="/productos" component={ProductosShell} />
      <Route path="/bonos" component={BonosShell} />
      <Route path="/beauty-parties" component={BeautyPartiesShell} />
      <Route path="/fotos" component={FotosShell} />
      <Route path="/promociones" component={PromocionesShell} />
      <Route path="/novedades" component={NovedadesShell} />
      <Route path="/ajustes" component={AjustesShell} />
      <Route path="/sesiones" component={SesionesShell} />
      <Route path="*" component={() => <Navigate href="/" />} />
    </>
  );

  const renderMemoryRouter = () => {
    const history = createMemoryHistory();
    history.set({ value: props.initialUrl ?? "/" });
    return (
      <MemoryRouter history={history} root={renderShell}>
        {renderRoutes()}
      </MemoryRouter>
    );
  };

  return (
    <Show
      when={props.initialUrl !== undefined}
      fallback={
        <Router base={ROUTER_BASE} root={renderShell}>
          {renderRoutes()}
        </Router>
      }
    >
      {renderMemoryRouter()}
    </Show>
  );
}
