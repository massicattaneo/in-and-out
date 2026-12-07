import "@in-and-out/ui/styles.css";
import { createDesktopApiClient, type DesktopApiClient } from "@in-and-out/api-client";
import type {
  DesktopAuthMeResponse,
  DesktopCenter,
  DesktopUser,
  DesktopWorker,
} from "@in-and-out/domain";
import { InOutLogo } from "@in-and-out/ui";
import { createEffect, createMemo, createSignal, For, onMount, Show } from "solid-js";

const DESKTOP_TOKEN_KEY = "inout_desktop_bearer_token";
const OTP_DIGITS = [0, 1, 2, 3, 4, 5] as const;

function readStoredToken(): string | null {
  try {
    return typeof localStorage !== "undefined" ? localStorage.getItem(DESKTOP_TOKEN_KEY) : null;
  } catch {
    return null;
  }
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

function formatAdminLevel(level: DesktopUser["adminLevel"]): string {
  if (level === 2) return "Administrador";
  if (level === 0) return "Centro";
  return "Usuario";
}

export interface DesktopAppProps {
  apiBaseUrl?: string;
  desktopClient?: DesktopApiClient;
}

export function DesktopApp(props: DesktopAppProps = {}) {
  const apiBaseUrl = () =>
    props.apiBaseUrl ?? import.meta.env.VITE_API_URL ?? "http://localhost:4000";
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

  const [serverStatus, setServerStatus] = createSignal<"connecting" | "online" | "offline">(
    "connecting",
  );
  const [authState, setAuthState] = createSignal<DesktopAuthMeResponse | null>(null);
  const [accounts, setAccounts] = createSignal<DesktopUser[]>([]);
  const [centers, setCenters] = createSignal<DesktopCenter[]>([]);
  const [workers, setWorkers] = createSignal<DesktopWorker[]>([]);
  const [activeCenterId, setActiveCenterId] = createSignal<string | null>(null);
  const [loadingWorkspace, setLoadingWorkspace] = createSignal(true);
  const [loadError, setLoadError] = createSignal<string | null>(null);

  const [accountQuery, setAccountQuery] = createSignal("");
  const [selectedAccount, setSelectedAccount] = createSignal<DesktopUser | null>(null);
  const [otpTargetAccount, setOtpTargetAccount] = createSignal<DesktopUser | null>(null);
  const [otpDigits, setOtpDigits] = createSignal<string[]>(["", "", "", "", "", ""]);
  const [requestingOtp, setRequestingOtp] = createSignal(false);
  const [verifyingOtp, setVerifyingOtp] = createSignal(false);
  const [authError, setAuthError] = createSignal<string | null>(null);

  const activeCenter = createMemo(() => {
    const list = centers();
    const selectedId = activeCenterId();
    return list.find((center) => center.id === selectedId) ?? list[0] ?? null;
  });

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

  const adminAccounts = createMemo(() =>
    filteredAccounts().filter((account) => account.adminLevel !== 1),
  );
  const workerAccounts = createMemo(() =>
    filteredAccounts().filter((account) => account.adminLevel === 1),
  );

  const otpCode = createMemo(() => otpDigits().join(""));

  const refreshWorkspace = async () => {
    setLoadingWorkspace(true);
    setLoadError(null);
    const client = desktopClient();
    try {
      const [health, me] = await Promise.all([client.health.query(), client.auth.me.query()]);
      setServerStatus(health.ok ? "online" : "offline");
      setAuthState(me);

      if (me.authenticated && me.user) {
        const [loadedCenters, loadedWorkers] = await Promise.all([
          client.centers.list.query(),
          client.workers.list.query(),
        ]);
        setCenters(loadedCenters);
        setWorkers(loadedWorkers);
        setActiveCenterId((current) =>
          current && loadedCenters.some((c) => c.id === current)
            ? current
            : (loadedCenters[0]?.id ?? null),
        );
      } else {
        setCenters([]);
        setWorkers([]);
        setActiveCenterId(null);
        const availableAccounts = await client.auth.accounts.query();
        setAccounts(availableAccounts);
      }
    } catch (error) {
      setServerStatus("offline");
      setLoadError(
        error instanceof Error ? error.message : "Unable to connect to desktop server router",
      );
    } finally {
      setLoadingWorkspace(false);
    }
  };

  onMount(() => {
    void refreshWorkspace();
  });

  createEffect(() => {
    if (!activeCenterId() && centers().length > 0) {
      setActiveCenterId(centers()[0]?.id ?? null);
    }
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
      setAuthError(error instanceof Error ? error.message : "Failed to send OTP code.");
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
    setBearerToken(null);
    writeStoredToken(null);
    setSelectedAccount(null);
    setOtpTargetAccount(null);
    setOtpDigits(["", "", "", "", "", ""]);
    setAuthError(null);
    await refreshWorkspace();
  };

  const currentUser = () => authState()?.user ?? null;

  return (
    <div class="flex min-h-screen bg-stone-100 text-stone-900">
      <aside class="flex w-64 flex-col border-r border-stone-200 bg-white p-4">
        <div class="flex items-center justify-between gap-2">
          <h1 class="text-base font-semibold">Beauty Centers</h1>
          <span
            class={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
              serverStatus() === "online"
                ? "bg-emerald-100 text-emerald-800"
                : serverStatus() === "connecting"
                  ? "bg-amber-100 text-amber-800"
                  : "bg-rose-100 text-rose-800"
            }`}
          >
            {serverStatus()}
          </span>
        </div>

        <Show when={authState()?.authenticated}>
          <nav class="mt-4 flex-1 space-y-1">
            <For each={centers()}>
              {(center) => (
                <button
                  type="button"
                  class={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium ${
                    activeCenter()?.id === center.id
                      ? "bg-stone-900 text-white"
                      : "text-stone-700 hover:bg-stone-100"
                  }`}
                  onClick={() => setActiveCenterId(center.id)}
                >
                  <span
                    class="h-2.5 w-2.5 shrink-0 rounded-full border border-black/10"
                    style={{ "background-color": center.color }}
                  />
                  <span>{center.label}</span>
                </button>
              )}
            </For>
          </nav>
        </Show>

        <Show when={currentUser()}>
          {(user) => (
            <div class="mt-auto border-t border-stone-200 pt-4 text-xs text-stone-600">
              <div class="font-semibold text-stone-900">{user().name}</div>
              <div class="mt-1 tracking-wider text-stone-500 uppercase">
                {formatAdminLevel(user().adminLevel)}
              </div>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                class="mt-3 w-full rounded-lg border border-stone-300 px-3 py-1.5 font-medium text-stone-700 hover:bg-stone-100"
              >
                Sign out
              </button>
            </div>
          )}
        </Show>
      </aside>

      <main class="flex-1 p-8">
        <Show when={loadError()}>
          {(err) => (
            <div class="mb-6 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              <div class="font-semibold">Desktop router connection error</div>
              <div class="mt-1">{err()}</div>
              <button
                type="button"
                onClick={() => void refreshWorkspace()}
                class="mt-3 rounded-lg bg-rose-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-800"
              >
                Retry
              </button>
            </div>
          )}
        </Show>

        <Show
          when={!loadingWorkspace()}
          fallback={<p class="text-sm text-stone-500">Connecting to desktop server...</p>}
        >
          <Show
            when={authState()?.authenticated}
            fallback={
              <div class="mx-auto mt-6 max-w-lg rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
                <InOutLogo tone="dark" size="sm" />
                <h2 class="mt-5 text-xl font-semibold">Acceso de Centros (OTP)</h2>
                <p class="mt-1 text-sm text-stone-600">
                  Conectado al router desktop (<code>/trpc-desktop</code>).
                </p>

                <Show
                  when={otpTargetAccount()}
                  fallback={
                    <div class="mt-5 space-y-4">
                      <div>
                        <label
                          class="block text-xs font-medium text-stone-700"
                          for="desktop-account-search"
                        >
                          Selecciona tu usuario
                        </label>
                        <input
                          id="desktop-account-search"
                          type="text"
                          value={accountQuery()}
                          onInput={(e) => setAccountQuery(e.currentTarget.value)}
                          placeholder="Buscar centro o empleada..."
                          class="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                        />
                      </div>

                      <div class="max-h-60 space-y-3 overflow-y-auto rounded-xl border border-stone-200 p-2">
                        <Show when={adminAccounts().length > 0}>
                          <div>
                            <div class="px-2 py-1 text-[11px] font-semibold tracking-wider text-stone-500 uppercase">
                              Administradores
                            </div>
                            <div class="space-y-1">
                              <For each={adminAccounts()}>
                                {(account) => (
                                  <button
                                    type="button"
                                    onClick={() => selectAccount(account)}
                                    class={`flex w-full flex-col rounded-lg px-3 py-2 text-left transition ${
                                      selectedAccount()?.id === account.id
                                        ? "bg-stone-900 text-white"
                                        : "bg-stone-50 text-stone-900 hover:bg-stone-100"
                                    }`}
                                  >
                                    <span class="text-sm font-medium">{account.name}</span>
                                    <span
                                      class={`text-xs ${
                                        selectedAccount()?.id === account.id
                                          ? "text-stone-300"
                                          : "text-stone-500"
                                      }`}
                                    >
                                      {account.otp.join(", ")}
                                    </span>
                                  </button>
                                )}
                              </For>
                            </div>
                          </div>
                        </Show>

                        <Show when={workerAccounts().length > 0}>
                          <div>
                            <div class="px-2 py-1 text-[11px] font-semibold tracking-wider text-stone-500 uppercase">
                              Usuarios
                            </div>
                            <div class="space-y-1">
                              <For each={workerAccounts()}>
                                {(account) => (
                                  <button
                                    type="button"
                                    onClick={() => selectAccount(account)}
                                    class={`flex w-full flex-col rounded-lg px-3 py-2 text-left transition ${
                                      selectedAccount()?.id === account.id
                                        ? "bg-stone-900 text-white"
                                        : "bg-stone-50 text-stone-900 hover:bg-stone-100"
                                    }`}
                                  >
                                    <span class="text-sm font-medium">{account.name}</span>
                                    <span
                                      class={`text-xs ${
                                        selectedAccount()?.id === account.id
                                          ? "text-stone-300"
                                          : "text-stone-500"
                                      }`}
                                    >
                                      {account.otp[0]}
                                    </span>
                                  </button>
                                )}
                              </For>
                            </div>
                          </div>
                        </Show>
                      </div>

                      <Show when={selectedAccount()}>
                        {(account) => (
                          <div class="rounded-xl border border-stone-200 bg-stone-50 p-4">
                            <div class="flex items-center justify-between gap-3">
                              <p class="text-sm">
                                Tu selección: <strong>{account().name}</strong>
                              </p>
                              <button
                                type="button"
                                disabled={requestingOtp()}
                                onClick={() => void handleRequestOtp()}
                                class="rounded-lg bg-[#56ab29] px-4 py-2 text-xs font-semibold tracking-wider text-white uppercase hover:bg-[#499322] disabled:opacity-50"
                              >
                                {requestingOtp() ? "Enviando..." : "CONFIRMA"}
                              </button>
                            </div>
                            <p class="mt-2 text-xs text-stone-500">
                              Se enviará un código de seguridad para acceder a la aplicación a:{" "}
                              {account().otp.join(", ")}
                            </p>
                          </div>
                        )}
                      </Show>

                      <Show when={authError()}>
                        {(msg) => <p class="text-xs font-medium text-rose-700">{msg()}</p>}
                      </Show>
                    </div>
                  }
                >
                  {(target) => (
                    <form
                      class="mt-6 space-y-5 text-center"
                      onSubmit={(e) => {
                        e.preventDefault();
                        void submitOtpCode();
                      }}
                    >
                      <div>
                        <p class="text-sm font-semibold tracking-wide uppercase">
                          Introduce el código de seguridad
                        </p>
                        <p class="mt-1 text-xs text-stone-500">
                          Enviado por correo para <strong>{target().name}</strong> (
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
                              class="h-12 w-10 rounded-lg border border-stone-300 text-center text-lg font-semibold focus:border-stone-900 focus:outline-none"
                            />
                          )}
                        </For>
                      </div>

                      <Show when={authError()}>
                        {(msg) => <p class="text-xs font-medium text-rose-700">{msg()}</p>}
                      </Show>

                      <div class="flex items-center justify-center gap-3">
                        <button
                          type="button"
                          onClick={() => {
                            setOtpTargetAccount(null);
                            setAuthError(null);
                          }}
                          class="rounded-lg border border-stone-300 px-4 py-2 text-xs font-medium text-stone-700 hover:bg-stone-100"
                        >
                          Cambiar usuario
                        </button>
                        <button
                          type="submit"
                          disabled={verifyingOtp()}
                          class="rounded-lg bg-[#56ab29] px-5 py-2 text-xs font-semibold tracking-wider text-white uppercase hover:bg-[#499322] disabled:opacity-50"
                        >
                          {verifyingOtp() ? "Verificando..." : "ENTRA"}
                        </button>
                      </div>
                    </form>
                  )}
                </Show>
              </div>
            }
          >
            <Show
              when={activeCenter()}
              fallback={<p class="text-sm text-stone-600">No active beauty centers found.</p>}
            >
              {(center) => (
                <div class="space-y-6">
                  <div>
                    <h2 class="text-2xl font-semibold">Active Center: {center().label}</h2>
                    <p class="mt-1 text-sm text-stone-600">
                      {center().address} · {center().phone} · Billing ref #{center().billRef}
                    </p>
                  </div>

                  <div class="grid gap-6 md:grid-cols-2">
                    <section class="rounded-2xl border border-stone-200 bg-white p-5">
                      <h3 class="text-sm font-semibold tracking-wider text-stone-500 uppercase">
                        Rooms ({center().rooms.length})
                      </h3>
                      <ul class="mt-3 flex flex-wrap gap-2">
                        <For each={center().rooms}>
                          {(room) => (
                            <li class="rounded-lg bg-stone-100 px-3 py-1 text-xs font-medium text-stone-800">
                              {room}
                            </li>
                          )}
                        </For>
                      </ul>
                    </section>

                    <section class="rounded-2xl border border-stone-200 bg-white p-5">
                      <h3 class="text-sm font-semibold tracking-wider text-stone-500 uppercase">
                        Active Staff ({workers().length})
                      </h3>
                      <ul class="mt-3 space-y-2 text-sm">
                        <For each={workers()}>
                          {(worker) => (
                            <li class="flex items-center justify-between border-b border-stone-100 pb-1.5 last:border-0">
                              <span class="font-medium">{worker.fullName || worker.label}</span>
                              <span class="text-xs text-stone-500">
                                {worker.treatmentsCount} treatments
                              </span>
                            </li>
                          )}
                        </For>
                      </ul>
                    </section>
                  </div>
                </div>
              )}
            </Show>
          </Show>
        </Show>
      </main>
    </div>
  );
}
