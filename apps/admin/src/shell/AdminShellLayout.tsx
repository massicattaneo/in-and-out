import { Show, type JSX } from "solid-js";
import { AdminHeader } from "./AdminHeader";
import { AdminOtpLoginView } from "./AdminOtpLoginView";
import type { OtpLoginState } from "./createOtpLoginState";

export interface AdminShellLayoutProps {
  authenticated: boolean;
  loadingWorkspace: boolean;
  loadError: string | null;
  otpLogin: OtpLoginState;
  onRetryConnection: () => void;
  onSignOut: () => void;
  children?: JSX.Element;
}

function ConnectionErrorBanner(props: { error: string; onRetry: () => void }) {
  return (
    <div class="m-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
      <div class="font-semibold">Error de conexión con el servidor</div>
      <div class="mt-1">{props.error}</div>
      <button
        type="button"
        onClick={() => props.onRetry()}
        class="mt-3 rounded-lg bg-rose-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-800"
      >
        Reintentar
      </button>
    </div>
  );
}

export function AdminShellLayout(props: AdminShellLayoutProps) {
  return (
    <div class="flex h-screen flex-col overflow-hidden bg-[#eeeeee] text-[#111111]">
      <AdminHeader authenticated={props.authenticated} onSignOut={() => props.onSignOut()} />

      <main class="min-h-0 flex-1 overflow-hidden">
        <Show when={props.loadError}>
          {(err) => (
            <ConnectionErrorBanner error={err()} onRetry={() => props.onRetryConnection()} />
          )}
        </Show>

        <Show
          when={!props.loadingWorkspace}
          fallback={<p class="p-4 text-sm text-stone-500">Conectando con el servidor...</p>}
        >
          <Show
            when={props.authenticated}
            fallback={<AdminOtpLoginView otpLogin={props.otpLogin} />}
          >
            {props.children}
          </Show>
        </Show>
      </main>
    </div>
  );
}
