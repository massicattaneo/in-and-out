import type { DesktopApiClient } from "@in-and-out/api-client";
import type { DesktopUser } from "@in-and-out/domain";
import { Show, type JSX } from "solid-js";
import { WorkerOtpLogin } from "../auth/WorkerOtpLogin";
import { WorkerBottomNav } from "./WorkerBottomNav";
import { WorkerHeader } from "./WorkerHeader";

export interface WorkerAppShellProps {
  authenticated: boolean;
  loadingWorkspace: boolean;
  loadError: string | null;
  pendingWorktimeCount: number;
  accounts: DesktopUser[];
  desktopClient: DesktopApiClient;
  onRetryConnection: () => void;
  onSignOut: () => void;
  onAuthenticated: () => Promise<void>;
  children?: JSX.Element;
}

export function WorkerAppShell(props: WorkerAppShellProps) {
  return (
    <div class="flex h-dvh flex-col overflow-hidden bg-[#eeeeee] text-[#111111]">
      <WorkerHeader authenticated={props.authenticated} onSignOut={props.onSignOut} />

      <main class="min-h-0 flex-1 overflow-hidden">
        <Show when={props.loadError}>
          {(err) => (
            <div class="mx-auto max-w-lg p-4">
              <div class="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-sm text-rose-800 shadow-2xs">
                <div class="font-semibold">Error de conexión con el servidor</div>
                <div class="mt-1 text-xs">{err()}</div>
                <button
                  type="button"
                  onClick={() => props.onRetryConnection()}
                  class="mt-3 min-h-[40px] cursor-pointer rounded-xl bg-rose-900 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-800"
                >
                  Reintentar
                </button>
              </div>
            </div>
          )}
        </Show>

        <Show
          when={!props.loadingWorkspace}
          fallback={
            <div class="mx-auto flex h-full max-w-lg flex-col items-center justify-center gap-3 p-6 text-center">
              <div class="h-8 w-8 animate-spin rounded-full border-2 border-stone-300 border-t-[#56ab29]" />
              <p class="text-sm font-medium text-stone-500">Conectando con In&amp;Out...</p>
            </div>
          }
        >
          <Show
            when={props.authenticated}
            fallback={
              <WorkerOtpLogin
                accounts={props.accounts}
                desktopClient={props.desktopClient}
                onAuthenticated={props.onAuthenticated}
              />
            }
          >
            <div class="h-full overflow-y-auto">
              <div class="mx-auto w-full max-w-lg px-4 pt-4 pb-8">{props.children}</div>
            </div>
          </Show>
        </Show>
      </main>

      <Show when={props.authenticated}>
        <WorkerBottomNav pendingWorktimeCount={props.pendingWorktimeCount} />
      </Show>
    </div>
  );
}
