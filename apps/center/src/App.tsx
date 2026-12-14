import "@in-and-out/ui/styles.css";
import "./processColors.css";
import { createDesktopApiClient, type DesktopApiClient } from "@in-and-out/api-client";
import type { DesktopAuthMeResponse, DesktopUser } from "@in-and-out/domain";
import { InOutLogo } from "@in-and-out/ui";
import {
  A,
  createMemoryHistory,
  MemoryRouter,
  Navigate,
  Route,
  Router,
  useNavigate,
  type RouteSectionProps,
} from "@solidjs/router";
import { createMemo, createSignal, For, onCleanup, onMount, Show } from "solid-js";
import { CashPage } from "./pages/CashPage";
import { AppointmentDetailPage } from "./pages/AppointmentDetailPage";
import { AppointmentsPage } from "./pages/AppointmentsPage";
import { ClientBillsPage } from "./pages/ClientBillsPage";
import { ClientCommunicationsPage } from "./pages/ClientCommunicationsPage";
import { ClientsPage } from "./pages/ClientsPage";
import { HomePage } from "./pages/HomePage";
import { OnlineGiftsPage } from "./pages/OnlineGiftsPage";
import { OnlineOrdersPage } from "./pages/OnlineOrdersPage";
import { QrScannerModal } from "./pages/QrScannerModal";

const DESKTOP_TOKEN_KEY = "inout_desktop_bearer_token";
const ADMIN_TOKEN_KEY = "inout_admin_bearer_token";
const OTP_DIGITS = [0, 1, 2, 3, 4, 5] as const;

/** Router base derived from Vite `base` (e.g. "/center/" -> "/center"). */
const ROUTER_BASE = import.meta.env.BASE_URL.replace(/\/+$/, "");

/**
 * API origin: explicit `VITE_API_URL` (dev against a separate API server), otherwise the
 * same origin that serves the app (unified server serving the center build as static assets).
 */
function resolveDefaultApiBaseUrl(): string {
  const fromEnv = import.meta.env.VITE_API_URL as string | undefined;
  if (fromEnv) return fromEnv;
  if (typeof window !== "undefined") return window.location.origin;
  return "http://localhost:4000";
}

function readStoredStorageKey(key: string): string | null {
  try {
    return typeof localStorage !== "undefined" ? localStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

function readStoredToken(): string | null {
  return readStoredStorageKey(DESKTOP_TOKEN_KEY) ?? readStoredStorageKey(ADMIN_TOKEN_KEY);
}

function writeStoredToken(token: string | null) {
  try {
    if (typeof localStorage === "undefined") return;
    if (token) {
      localStorage.setItem(DESKTOP_TOKEN_KEY, token);
    } else {
      localStorage.removeItem(DESKTOP_TOKEN_KEY);
    }
  } catch {
    // Ignore storage errors in restricted webviews.
  }
}

function clearAdminTokenIfMatches(token: string | null) {
  if (!token) return;
  try {
    if (typeof localStorage !== "undefined" && localStorage.getItem(ADMIN_TOKEN_KEY) === token) {
      localStorage.removeItem(ADMIN_TOKEN_KEY);
    }
  } catch {
    // Ignore storage errors in restricted webviews.
  }
}

export interface DesktopAppProps {
  apiBaseUrl?: string;
  desktopClient?: DesktopApiClient;
  initialUrl?: string;
}

export function DesktopApp(props: DesktopAppProps = {}) {
  const apiBaseUrl = () => props.apiBaseUrl ?? resolveDefaultApiBaseUrl();
  const [bearerToken, setBearerToken] = createSignal<string | null>(readStoredToken());

  const desktopClient = createMemo<DesktopApiClient>(() => {
    if (props.desktopClient) return props.desktopClient;
    return createDesktopApiClient({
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
  const [pendingOrdersCount, setPendingOrdersCount] = createSignal(0);
  const [loadingWorkspace, setLoadingWorkspace] = createSignal(true);
  const [loadError, setLoadError] = createSignal<string | null>(null);

  const [accountQuery, setAccountQuery] = createSignal("");
  const [selectedAccount, setSelectedAccount] = createSignal<DesktopUser | null>(null);
  const [otpTargetAccount, setOtpTargetAccount] = createSignal<DesktopUser | null>(null);
  const [otpDigits, setOtpDigits] = createSignal<string[]>(["", "", "", "", "", ""]);
  const [requestingOtp, setRequestingOtp] = createSignal(false);
  const [verifyingOtp, setVerifyingOtp] = createSignal(false);
  const [authError, setAuthError] = createSignal<string | null>(null);

  const filteredAccounts = createMemo(() => {
    const q = accountQuery().trim().toLowerCase();
    const list = accounts();
    if (!q) return list;
    return list.filter(
      (account) =>
        account.name.toLowerCase().includes(q) ||
        account.id.toLowerCase().includes(q) ||
        account.otp.some((email) => email.toLowerCase().includes(q)),
    );
  });

  const centerAccounts = createMemo(() =>
    filteredAccounts().filter((account) => account.kind === "center"),
  );

  const otpCode = createMemo(() => otpDigits().join(""));

  const refreshPendingOrdersCount = async (client = desktopClient()) => {
    try {
      const pending = await client.orders.pendingProducts.query();
      setPendingOrdersCount(pending.length);
    } catch {
      // Non-blocking badge refresh: ignore transient errors.
    }
  };

  const refreshWorkspace = async () => {
    setLoadingWorkspace(true);
    setLoadError(null);
    const client = desktopClient();
    try {
      let [, me] = await Promise.all([client.health.query(), client.auth.me.query()]);

      if (!me.authenticated) {
        const adminToken = readStoredStorageKey(ADMIN_TOKEN_KEY);
        if (adminToken && adminToken !== bearerToken()) {
          writeStoredToken(null);
          setBearerToken(adminToken);
          me = await client.auth.me.query();
        }
      }

      setAuthState(me);

      if (!me.authenticated) {
        setPendingOrdersCount(0);
        const availableAccounts = await client.auth.accounts.query();
        setAccounts(availableAccounts);
      } else if (me.user?.kind !== "worker") {
        void refreshPendingOrdersCount(client);
      } else {
        setPendingOrdersCount(0);
      }
    } catch (error) {
      setLoadError(
        error instanceof Error ? error.message : "No se pudo conectar con el servidor desktop",
      );
    } finally {
      setLoadingWorkspace(false);
    }
  };

  onMount(() => {
    void refreshWorkspace();
    const handleWindowFocus = () => {
      const state = authState();
      if (state?.authenticated && state.user?.kind !== "worker") {
        void refreshPendingOrdersCount();
      }
    };
    const handleStorageChange = (event: StorageEvent) => {
      if (event.key !== ADMIN_TOKEN_KEY && event.key !== DESKTOP_TOKEN_KEY) return;
      const nextToken = readStoredToken();
      if (nextToken !== bearerToken()) {
        setBearerToken(nextToken);
        void refreshWorkspace();
      }
    };
    window.addEventListener("focus", handleWindowFocus);
    window.addEventListener("storage", handleStorageChange);
    onCleanup(() => {
      window.removeEventListener("focus", handleWindowFocus);
      window.removeEventListener("storage", handleStorageChange);
    });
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
      await desktopClient().auth.requestOtp.mutate({ userId: account.id });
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
      const res = await desktopClient().auth.verifyOtp.mutate({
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
    const currentToken = bearerToken();
    if (currentToken) {
      try {
        await desktopClient().auth.logout.mutate();
      } catch {
        // Ignore network/expired errors when revoking token on logout.
      }
    }
    setBearerToken(null);
    writeStoredToken(null);
    clearAdminTokenIfMatches(currentToken);
    setAuthState({ authenticated: false, user: null });
    setPendingOrdersCount(0);
    setQrModalOpen(false);
    setSelectedAccount(null);
    setOtpTargetAccount(null);
    setOtpDigits(["", "", "", "", "", ""]);
    setAuthError(null);
    try {
      const availableAccounts = await desktopClient().auth.accounts.query();
      setAccounts(availableAccounts);
    } catch (error) {
      setLoadError(
        error instanceof Error ? error.message : "No se pudo conectar con el servidor desktop",
      );
    }
  };

  const [qrModalOpen, setQrModalOpen] = createSignal(false);

  const HeaderQrControl = () => {
    const navigate = useNavigate();
    return (
      <>
        <button
          type="button"
          onClick={() => setQrModalOpen(true)}
          aria-label="Escanear QR"
          title="Escanear código QR"
          class="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.05] px-2.5 py-1.5 text-xs font-medium text-stone-200 transition hover:border-white/25 hover:bg-white/[0.12] hover:text-white"
        >
          <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true" class="h-3.5 w-3.5">
            <path d="M3 3h5v5H3V3Zm1.5 1.5v2h2v-2h-2ZM12 3h5v5h-5V3Zm1.5 1.5v2h2v-2h-2ZM3 12h5v5H3v-5Zm1.5 1.5v2h2v-2h-2ZM12 12h2v2h-2v-2Zm3 0h2v2h-2v-2Zm-3 3h2v2h-2v-2Zm3 0h2v2h-2v-2Z" />
          </svg>
          <span>QR</span>
        </button>

        <QrScannerModal
          open={qrModalOpen()}
          desktopClient={desktopClient()}
          onClose={() => setQrModalOpen(false)}
          onResolved={(result) => {
            if (result.kind === "gift") {
              navigate(`/regalos/${encodeURIComponent(result.giftId)}`);
            } else {
              navigate(`/clientes/${encodeURIComponent(result.clientId)}`);
            }
          }}
        />
      </>
    );
  };

  const renderShell = (routeProps: RouteSectionProps) => {
    const navigate = useNavigate();

    return (
      <div class="flex h-screen flex-col overflow-hidden bg-[#eeeeee] text-[#111111]">
        <header class="flex h-14 shrink-0 items-center justify-between border-b border-white/10 bg-[#111111] px-4 text-white">
          <Show when={authState()?.authenticated} fallback={<InOutLogo tone="light" size="sm" />}>
            <div class="flex items-center gap-2.5">
              <button
                type="button"
                aria-label="Volver atrás"
                title="Volver atrás"
                onClick={() => navigate(-1)}
                class="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-white/10 bg-white/[0.06] text-stone-200 transition hover:bg-white/15 hover:text-white"
              >
                <svg
                  viewBox="0 0 24 24"
                  class="h-4 w-4"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                >
                  <path d="M19 12H5" />
                  <path d="M12 19l-7-7 7-7" />
                </svg>
              </button>
              <A href="/" aria-label="Inicio" class="inline-flex items-center">
                <InOutLogo tone="light" size="sm" />
              </A>
            </div>
          </Show>

          <Show when={authState()?.authenticated}>
            <div class="flex items-center gap-3">
              <nav aria-label="Navegación principal" class="flex items-center gap-1">
                <A
                  href="/"
                  end
                  activeClass="bg-white/15 text-white"
                  inactiveClass="text-stone-400 hover:bg-white/[0.06] hover:text-stone-200"
                  class="rounded-lg px-3 py-1.5 text-xs font-medium transition"
                >
                  Inicio
                </A>
                <A
                  href="/citas"
                  activeClass="bg-white/15 text-white"
                  inactiveClass="text-stone-400 hover:bg-white/[0.06] hover:text-stone-200"
                  class="rounded-lg px-3 py-1.5 text-xs font-medium transition"
                >
                  Citas
                </A>
                <A
                  href="/clientes"
                  activeClass="bg-white/15 text-white"
                  inactiveClass="text-stone-400 hover:bg-white/[0.06] hover:text-stone-200"
                  class="rounded-lg px-3 py-1.5 text-xs font-medium transition"
                >
                  Clientes
                </A>
                <Show when={authState()?.user?.kind !== "worker"}>
                  <A
                    href="/caja"
                    activeClass="bg-white/15 text-white"
                    inactiveClass="text-stone-400 hover:bg-white/[0.06] hover:text-stone-200"
                    class="rounded-lg px-3 py-1.5 text-xs font-medium transition"
                  >
                    Caja
                  </A>
                  <A
                    href="/pedidos"
                    activeClass="bg-white/15 text-white"
                    inactiveClass="text-stone-400 hover:bg-white/[0.06] hover:text-stone-200"
                    class="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition"
                  >
                    <span>Pedidos</span>
                    <Show when={pendingOrdersCount() > 0}>
                      <span
                        data-testid="pending-orders-badge"
                        title={`${pendingOrdersCount()} ${pendingOrdersCount() === 1 ? "pedido pendiente" : "pedidos pendientes"}`}
                        class="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] leading-none font-bold text-white"
                      >
                        {pendingOrdersCount()}
                      </span>
                    </Show>
                  </A>
                  <A
                    href="/regalos"
                    activeClass="bg-white/15 text-white"
                    inactiveClass="text-stone-400 hover:bg-white/[0.06] hover:text-stone-200"
                    class="rounded-lg px-3 py-1.5 text-xs font-medium transition"
                  >
                    Regalos
                  </A>
                </Show>
              </nav>

              <Show when={authState()?.user?.kind !== "worker"}>
                <HeaderQrControl />
              </Show>

              <button
                type="button"
                onClick={() => void handleSignOut()}
                class="cursor-pointer rounded-lg border border-white/15 bg-white/[0.05] px-3 py-1.5 text-xs font-medium text-stone-200 transition hover:border-white/25 hover:bg-white/[0.12] hover:text-white"
              >
                Logout
              </button>
            </div>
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
                                  value={accountQuery()}
                                  onInput={(e) => setAccountQuery(e.currentTarget.value)}
                                  placeholder="Buscar centro..."
                                  class="w-full rounded-xl border border-stone-300 bg-stone-50/60 py-2.5 pr-3 pl-9 text-sm text-stone-900 transition placeholder:text-stone-400 focus:border-[#56ab29] focus:bg-white focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none"
                                />
                              </div>
                            </div>

                            <div class="max-h-64 space-y-1.5 overflow-y-auto rounded-2xl border border-stone-200/90 bg-stone-50/50 p-2">
                              <Show
                                when={centerAccounts().length > 0}
                                fallback={
                                  <p class="py-6 text-center text-xs text-stone-500">
                                    No se encontraron centros disponibles.
                                  </p>
                                }
                              >
                                <For each={centerAccounts()}>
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
                                            account.kind === "admin"
                                              ? isSelected()
                                                ? "bg-white/15 text-stone-200"
                                                : "bg-stone-100 text-stone-600"
                                              : isSelected()
                                                ? "bg-[#56ab29]/30 text-[#d3edc4]"
                                                : "bg-[#f2f9ee] text-[#36671b]"
                                          }`}
                                        >
                                          {account.kind === "admin" ? "Admin" : "Centro"}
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
                                    Se enviará un código de seguridad para acceder a la aplicación
                                    a:{" "}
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
    <HomePage
      desktopClient={desktopClient()}
      user={authState()?.user ?? null}
      onPendingCountChange={(count) => setPendingOrdersCount(count)}
    />
  );
  const AppointmentsShell = () => (
    <AppointmentsPage
      desktopClient={desktopClient()}
      isWorker={authState()?.user?.kind === "worker"}
    />
  );
  const AppointmentDetailShell = () => (
    <Show when={authState()?.user?.kind !== "worker"} fallback={<Navigate href="/citas" />}>
      <AppointmentDetailPage desktopClient={desktopClient()} />
    </Show>
  );
  const ClientsShell = () => (
    <ClientsPage desktopClient={desktopClient()} isWorker={authState()?.user?.kind === "worker"} />
  );
  const ClientBillsShell = () => (
    <Show when={authState()?.user?.kind !== "worker"} fallback={<Navigate href="/" />}>
      <ClientBillsPage desktopClient={desktopClient()} apiBaseUrl={apiBaseUrl()} />
    </Show>
  );
  const ClientCommunicationsShell = () => (
    <Show when={authState()?.user?.kind !== "worker"} fallback={<Navigate href="/" />}>
      <ClientCommunicationsPage desktopClient={desktopClient()} />
    </Show>
  );
  const CashShell = () => (
    <Show when={authState()?.user?.kind !== "worker"} fallback={<Navigate href="/" />}>
      <CashPage desktopClient={desktopClient()} />
    </Show>
  );
  const OnlineOrdersShell = () => (
    <Show when={authState()?.user?.kind !== "worker"} fallback={<Navigate href="/" />}>
      <OnlineOrdersPage
        desktopClient={desktopClient()}
        onPendingCountChange={(count) => setPendingOrdersCount(count)}
      />
    </Show>
  );
  const OnlineGiftsShell = () => (
    <Show when={authState()?.user?.kind !== "worker"} fallback={<Navigate href="/" />}>
      <OnlineGiftsPage desktopClient={desktopClient()} apiBaseUrl={apiBaseUrl()} />
    </Show>
  );

  const renderRoutes = () => (
    <>
      <Route path="/" component={HomeShell} />
      <Route path="/citas" component={AppointmentsShell} />
      <Route path="/citas/:workerId/:eventId" component={AppointmentDetailShell} />
      <Route path="/clientes" component={ClientsShell}>
        <Route path="/" component={() => null} />
        <Route path="/:id" component={() => null} />
      </Route>
      <Route path="/clientes/:id/facturas" component={ClientBillsShell} />
      <Route path="/clientes/:id/comunicaciones" component={ClientCommunicationsShell} />
      <Route path="/caja" component={CashShell} />
      <Route path="/pedidos" component={OnlineOrdersShell} />
      <Route path="/regalos" component={OnlineGiftsShell}>
        <Route path="/" component={() => null} />
        <Route path="/:giftId" component={() => null} />
      </Route>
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
