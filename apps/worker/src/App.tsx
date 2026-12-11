import "@in-and-out/ui/styles.css";
import "./worker.css";
import {
  createDesktopApiClient,
  createWorkerApiClient,
  type DesktopApiClient,
  type WorkerApiClient,
} from "@in-and-out/api-client";
import type { DesktopAuthMeResponse, DesktopUser } from "@in-and-out/domain";
import { InOutLogo } from "@in-and-out/ui";
import {
  A,
  createMemoryHistory,
  MemoryRouter,
  Navigate,
  Route,
  Router,
  type RouteSectionProps,
} from "@solidjs/router";
import { createMemo, createSignal, For, onMount, Show } from "solid-js";
import { AgendaPage } from "./pages/AgendaPage";
import { HolidaysPage } from "./pages/HolidaysPage";
import { HomePage } from "./pages/HomePage";

/** Separate from the center app key: both apps share the same origin on the unified server. */
const WORKER_TOKEN_KEY = "inout_worker_bearer_token";
const OTP_DIGITS = [0, 1, 2, 3, 4, 5] as const;

/** Router base derived from Vite `base` (e.g. "/worker/" -> "/worker"). */
const ROUTER_BASE = import.meta.env.BASE_URL.replace(/\/+$/, "");

/**
 * API origin: explicit `VITE_API_URL` (dev against a separate API server), otherwise the
 * same origin that serves the app (unified server serving the worker build as static assets).
 */
function resolveDefaultApiBaseUrl(): string {
  const fromEnv = import.meta.env.VITE_API_URL as string | undefined;
  if (fromEnv) return fromEnv;
  if (typeof window !== "undefined") return window.location.origin;
  return "http://localhost:4000";
}

function readStoredToken(): string | null {
  try {
    return typeof localStorage !== "undefined" ? localStorage.getItem(WORKER_TOKEN_KEY) : null;
  } catch {
    return null;
  }
}

function writeStoredToken(token: string | null) {
  try {
    if (typeof localStorage === "undefined") return;
    if (token) {
      localStorage.setItem(WORKER_TOKEN_KEY, token);
    } else {
      localStorage.removeItem(WORKER_TOKEN_KEY);
    }
  } catch {
    // Ignore storage errors in restricted webviews.
  }
}

export interface WorkerAppProps {
  apiBaseUrl?: string;
  desktopClient?: DesktopApiClient;
  workerClient?: WorkerApiClient;
  initialUrl?: string;
}

export function WorkerApp(props: WorkerAppProps = {}) {
  const apiBaseUrl = () => props.apiBaseUrl ?? resolveDefaultApiBaseUrl();
  const [bearerToken, setBearerToken] = createSignal<string | null>(readStoredToken());

  const getAuthHeaders = (): Record<string, string> => {
    const token = bearerToken();
    return token ? { Authorization: `Bearer ${token}` } : {};
  };

  const desktopClient = createMemo<DesktopApiClient>(() => {
    if (props.desktopClient) return props.desktopClient;
    return createDesktopApiClient({
      baseUrl: apiBaseUrl(),
      credentials: "omit",
      getHeaders: getAuthHeaders,
    });
  });

  const workerClient = createMemo<WorkerApiClient>(() => {
    if (props.workerClient) return props.workerClient;
    return createWorkerApiClient({
      baseUrl: apiBaseUrl(),
      credentials: "omit",
      getHeaders: getAuthHeaders,
    });
  });

  const [authState, setAuthState] = createSignal<DesktopAuthMeResponse | null>(null);
  const [accounts, setAccounts] = createSignal<DesktopUser[]>([]);
  const [loadingWorkspace, setLoadingWorkspace] = createSignal(true);
  const [loadError, setLoadError] = createSignal<string | null>(null);
  const [pendingWorktimeCount, setPendingWorktimeCount] = createSignal(0);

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

  const workerAccounts = createMemo(() =>
    filteredAccounts().filter((account) => account.kind === "worker"),
  );

  const otpCode = createMemo(() => otpDigits().join(""));

  const refreshWorkspace = async () => {
    setLoadingWorkspace(true);
    setLoadError(null);
    const client = desktopClient();
    try {
      const [, me] = await Promise.all([client.health.query(), client.auth.me.query()]);
      setAuthState(me);

      if (!me.authenticated) {
        setPendingWorktimeCount(0);
        const availableAccounts = await client.auth.accounts.query();
        setAccounts(availableAccounts);
      }
    } catch (error) {
      setLoadError(
        error instanceof Error ? error.message : "No se pudo conectar con el servidor",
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
    if (bearerToken()) {
      try {
        await desktopClient().auth.logout.mutate();
      } catch {
        // Ignore network/expired errors when revoking token on logout.
      }
    }
    setBearerToken(null);
    writeStoredToken(null);
    setPendingWorktimeCount(0);
    setAuthState({ authenticated: false, user: null });
    setSelectedAccount(null);
    setOtpTargetAccount(null);
    setOtpDigits(["", "", "", "", "", ""]);
    setAuthError(null);
    try {
      const availableAccounts = await desktopClient().auth.accounts.query();
      setAccounts(availableAccounts);
    } catch (error) {
      setLoadError(
        error instanceof Error ? error.message : "No se pudo conectar con el servidor",
      );
    }
  };

  const renderShell = (routeProps: RouteSectionProps) => (
    <div class="flex h-dvh flex-col overflow-hidden bg-[#eeeeee] text-[#111111]">
      <header class="shrink-0 border-b border-white/10 bg-[#111111] text-white">
        <div class="mx-auto flex h-14 w-full max-w-lg items-center justify-between px-4">
          <Show when={authState()?.authenticated} fallback={<InOutLogo tone="light" size="sm" />}>
            <A href="/" aria-label="Inicio" class="inline-flex items-center gap-2">
              <InOutLogo tone="light" size="sm" />
            </A>
          </Show>

          <Show when={authState()?.authenticated}>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              class="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.06] px-3 py-1.5 text-xs font-medium text-stone-200 transition hover:border-white/25 hover:bg-white/[0.12] hover:text-white active:scale-[0.98]"
            >
              <svg
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                stroke-width="1.75"
                aria-hidden="true"
                class="h-3.5 w-3.5"
              >
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  d="M12.5 5.5V4a1.5 1.5 0 0 0-1.5-1.5H4.5A1.5 1.5 0 0 0 3 4v12a1.5 1.5 0 0 0 1.5 1.5H11a1.5 1.5 0 0 0 1.5-1.5v-1.5M8.5 10h8.5m0 0-2.75-2.75M17 10l-2.75 2.75"
                />
              </svg>
              Salir
            </button>
          </Show>
        </div>
      </header>

      <main class="min-h-0 flex-1 overflow-hidden">
        <Show when={loadError()}>
          {(err) => (
            <div class="mx-auto max-w-lg p-4">
              <div class="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-sm text-rose-800 shadow-2xs">
                <div class="font-semibold">Error de conexión con el servidor</div>
                <div class="mt-1 text-xs">{err()}</div>
                <button
                  type="button"
                  onClick={() => void refreshWorkspace()}
                  class="mt-3 min-h-[40px] cursor-pointer rounded-xl bg-rose-900 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-800"
                >
                  Reintentar
                </button>
              </div>
            </div>
          )}
        </Show>

        <Show
          when={!loadingWorkspace()}
          fallback={
            <div class="mx-auto flex h-full max-w-lg flex-col items-center justify-center gap-3 p-6 text-center">
              <div class="h-8 w-8 animate-spin rounded-full border-2 border-stone-300 border-t-[#56ab29]" />
              <p class="text-sm font-medium text-stone-500">Conectando con In&amp;Out...</p>
            </div>
          }
        >
          <Show
            when={authState()?.authenticated}
            fallback={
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
                        <div class="space-y-4">
                          <div>
                            <label
                              class="block text-xs font-semibold tracking-wide text-stone-600 uppercase"
                              for="desktop-account-search"
                            >
                              Selecciona tu usuario
                            </label>
                            <div class="relative mt-1.5">
                              <svg
                                viewBox="0 0 20 20"
                                fill="currentColor"
                                aria-hidden="true"
                                class="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-stone-400"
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
                                placeholder="Buscar tu nombre..."
                                class="min-h-[44px] w-full rounded-xl border border-stone-300 bg-stone-50/60 py-2.5 pr-3 pl-10 text-base text-stone-900 transition placeholder:text-stone-400 focus:border-[#56ab29] focus:bg-white focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none sm:text-sm"
                              />
                            </div>
                          </div>

                          <div class="max-h-64 space-y-1.5 overflow-y-auto rounded-2xl border border-stone-200/90 bg-stone-50/50 p-2">
                            <Show
                              when={workerAccounts().length > 0}
                              fallback={
                                <p class="py-6 text-center text-xs text-stone-500">
                                  No se encontraron cuentas disponibles.
                                </p>
                              }
                            >
                              <For each={workerAccounts()}>
                                {(account) => {
                                  const isSelected = () => selectedAccount()?.id === account.id;
                                  return (
                                    <button
                                      type="button"
                                      onClick={() => selectAccount(account)}
                                      class={`group flex min-h-[54px] w-full cursor-pointer items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition ${
                                        isSelected()
                                          ? "border-[#56ab29] bg-[#111111] text-white shadow-sm"
                                          : "border-transparent bg-white text-stone-900 shadow-2xs hover:border-stone-200 hover:bg-stone-100/80"
                                      }`}
                                    >
                                      <div class="flex min-w-0 items-center gap-3">
                                        <span
                                          class={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-bold uppercase transition ${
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
                                        Equipo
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
                                <p class="text-sm text-stone-800">
                                  Tu selección:{" "}
                                  <strong class="font-semibold text-stone-950">
                                    {account().name}
                                  </strong>
                                </p>
                                <p class="mt-1 text-xs text-stone-600">
                                  Enviaremos el código de seguridad a{" "}
                                  <span class="font-medium text-stone-800">
                                    {account().otp.join(", ")}
                                  </span>
                                </p>
                                <button
                                  type="button"
                                  disabled={requestingOtp()}
                                  onClick={() => void handleRequestOtp()}
                                  class="mt-3 min-h-[44px] w-full cursor-pointer rounded-xl bg-[#56ab29] px-5 py-2.5 text-xs font-semibold tracking-wider text-white uppercase shadow-xs transition hover:bg-[#499322] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                  {requestingOtp() ? "Enviando código..." : "CONFIRMA"}
                                </button>
                              </div>
                            )}
                          </Show>

                          <Show when={authError()}>
                            {(msg) => (
                              <p
                                role="alert"
                                class="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-700"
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
                                class="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-700"
                              >
                                {msg()}
                              </p>
                            )}
                          </Show>

                          <div class="flex flex-col gap-2.5 pt-1 sm:flex-row sm:justify-center">
                            <button
                              type="submit"
                              disabled={verifyingOtp()}
                              class="min-h-[44px] w-full cursor-pointer rounded-xl bg-[#56ab29] px-6 py-2.5 text-xs font-semibold tracking-wider text-white uppercase shadow-xs transition hover:bg-[#499322] disabled:cursor-not-allowed disabled:opacity-50 sm:order-2 sm:w-auto"
                            >
                              {verifyingOtp() ? "Verificando..." : "ENTRA"}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setOtpTargetAccount(null);
                                setAuthError(null);
                              }}
                              class="min-h-[44px] w-full cursor-pointer rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-xs font-medium text-stone-700 transition hover:bg-stone-50 sm:order-1 sm:w-auto"
                            >
                              Cambiar usuario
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
            <div class="h-full overflow-y-auto">
              <div class="mx-auto w-full max-w-lg px-4 pt-4 pb-8">{routeProps.children}</div>
            </div>
          </Show>
        </Show>
      </main>

      <Show when={authState()?.authenticated}>
        <nav
          aria-label="Navegación principal"
          class="pb-safe shrink-0 border-t border-stone-200 bg-white/95 shadow-[0_-4px_20px_rgba(0,0,0,0.04)] backdrop-blur-md"
        >
          <div class="mx-auto grid w-full max-w-lg grid-cols-3">
            <A
              href="/"
              end
              activeClass="text-[#36671b]"
              inactiveClass="text-stone-500 hover:text-stone-800"
              class="relative flex min-h-[58px] flex-col items-center justify-center gap-1 py-2 text-[11px] font-semibold transition"
            >
              <span class="relative">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  aria-hidden="true"
                  class="h-5 w-5"
                >
                  <path
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5.5v-6.5h-5V21H4a1 1 0 0 1-1-1v-9.5Z"
                  />
                </svg>
                <Show when={pendingWorktimeCount() > 0}>
                  <span
                    aria-label={`${pendingWorktimeCount()} turnos pendientes`}
                    class="absolute -top-1.5 -right-2.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-bold text-white shadow-xs"
                  >
                    {pendingWorktimeCount() > 9 ? "9+" : pendingWorktimeCount()}
                  </span>
                </Show>
              </span>
              <span>Inicio</span>
            </A>

            <A
              href="/citas"
              activeClass="text-[#36671b]"
              inactiveClass="text-stone-500 hover:text-stone-800"
              class="flex min-h-[58px] flex-col items-center justify-center gap-1 py-2 text-[11px] font-semibold transition"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                aria-hidden="true"
                class="h-5 w-5"
              >
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  d="M8 2v3m8-3v3M3.5 9.5h17M5 5h14a1.5 1.5 0 0 1 1.5 1.5v13A1.5 1.5 0 0 1 19 21H5a1.5 1.5 0 0 1-1.5-1.5v-13A1.5 1.5 0 0 1 5 5Z"
                />
              </svg>
              <span>Agenda</span>
            </A>

            <A
              href="/vacaciones"
              activeClass="text-[#36671b]"
              inactiveClass="text-stone-500 hover:text-stone-800"
              class="flex min-h-[58px] flex-col items-center justify-center gap-1 py-2 text-[11px] font-semibold transition"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                aria-hidden="true"
                class="h-5 w-5"
              >
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  d="M12 3v2m0 14v2m9-9h-2M5 12H3m15.364-6.364-1.414 1.414M7.05 16.95l-1.414 1.414m12.728 0-1.414-1.414M7.05 7.05 5.636 5.636M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z"
                />
              </svg>
              <span>Vacaciones</span>
            </A>
          </div>
        </nav>
      </Show>
    </div>
  );

  const HomeShell = () => (
    <HomePage
      user={authState()?.user ?? null}
      workerClient={workerClient()}
      apiBaseUrl={apiBaseUrl()}
      onPendingCountChange={setPendingWorktimeCount}
    />
  );

  const AgendaShell = () => <AgendaPage workerClient={workerClient()} />;

  const HolidaysShell = () => <HolidaysPage workerClient={workerClient()} />;

  const renderRoutes = () => (
    <>
      <Route path="/" component={HomeShell} />
      <Route path="/citas" component={AgendaShell} />
      <Route path="/vacaciones" component={HolidaysShell} />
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
