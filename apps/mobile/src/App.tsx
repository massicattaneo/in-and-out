import "@in-and-out/ui/styles.css";
import { createApiClient, createAuthApiClient } from "@in-and-out/api-client";
import {
  AuthProvider,
  CustomerHomePage,
  CustomerPlatformProvider,
  DesktopAccountPage,
  DesktopAuthPage,
  LocaleProvider,
  useAuth,
} from "@in-and-out/customer-ui";
import { createSignal, Show } from "solid-js";

const MOBILE_TOKEN_KEY = "inout_mobile_bearer_token";

function readStoredToken(): string | null {
  try {
    return typeof localStorage !== "undefined" ? localStorage.getItem(MOBILE_TOKEN_KEY) : null;
  } catch {
    return null;
  }
}

function writeStoredToken(token: string | null) {
  try {
    if (typeof localStorage === "undefined") return;
    if (token) {
      localStorage.setItem(MOBILE_TOKEN_KEY, token);
    } else {
      localStorage.removeItem(MOBILE_TOKEN_KEY);
    }
  } catch {
    // Ignore storage errors in restricted webviews.
  }
}

function MobileCustomerContent(props: { showAuth: boolean; onShowAuth: (show: boolean) => void }) {
  const auth = useAuth();

  return (
    <Show when={props.showAuth} fallback={<CustomerHomePage />}>
      <div class="mx-auto max-w-4xl px-4 py-4">
        <button
          type="button"
          onClick={() => props.onShowAuth(false)}
          class="mb-4 cursor-pointer rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-xs font-semibold text-stone-800 hover:bg-stone-100"
        >
          ← Back
        </button>
        <Show when={auth.authenticated()} fallback={<DesktopAuthPage />}>
          <DesktopAccountPage />
        </Show>
      </div>
    </Show>
  );
}

export function MobileApp() {
  const [roleView, setRoleView] = createSignal<"customer" | "worker">("customer");
  const [showAuth, setShowAuth] = createSignal(false);
  const [bearerToken, setBearerToken] = createSignal<string | null>(readStoredToken());

  const apiBaseUrl = import.meta.env.VITE_API_URL ?? "http://localhost:4000";

  const apiClient = createApiClient({
    baseUrl: apiBaseUrl,
    credentials: "omit",
    getHeaders: (): Record<string, string> => {
      const token = bearerToken();
      return token ? { Authorization: `Bearer ${token}` } : {};
    },
  });

  const authClient = createAuthApiClient({
    baseUrl: apiBaseUrl,
    credentials: "omit",
    getToken: () => bearerToken(),
    onTokenChange: (token) => {
      setBearerToken(token);
      writeStoredToken(token);
    },
  });

  return (
    <div class="min-h-dvh bg-stone-50">
      <div class="flex items-center justify-center gap-2 border-b border-stone-200 bg-white px-4 py-2 text-xs">
        <button
          type="button"
          class={`rounded-lg px-3 py-1 font-medium ${roleView() === "customer" ? "bg-stone-900 text-white" : "bg-stone-100 text-stone-700"}`}
          onClick={() => setRoleView("customer")}
        >
          Customer View
        </button>
        <button
          type="button"
          class={`rounded-lg px-3 py-1 font-medium ${roleView() === "worker" ? "bg-stone-900 text-white" : "bg-stone-100 text-stone-700"}`}
          onClick={() => setRoleView("worker")}
        >
          Worker View
        </button>
      </div>

      <Show
        when={roleView() === "customer"}
        fallback={
          <main class="mx-auto max-w-md px-4 py-6 text-stone-900">
            <h1 class="text-xl font-semibold">Worker Schedule</h1>
            <p class="mt-2 text-sm text-stone-600">
              Multi-center staff workspace across the 3 beauty centers.
            </p>
          </main>
        }
      >
        <CustomerPlatformProvider
          adapter={{
            platform: "mobile",
            apiBaseUrl,
            apiClient,
            authClient,
            onSignInRequest: () => setShowAuth(true),
          }}
        >
          <LocaleProvider initialLocale="en">
            <AuthProvider>
              <MobileCustomerContent showAuth={showAuth()} onShowAuth={setShowAuth} />
            </AuthProvider>
          </LocaleProvider>
        </CustomerPlatformProvider>
      </Show>
    </div>
  );
}
