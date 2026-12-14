import type { AdminApiClient } from "@in-and-out/api-client";
import type {
  AdminDesktopSessionItem,
  DesktopActorKind,
  ListAdminDesktopSessionsOutput,
} from "@in-and-out/domain";
import { createMemo, createSignal, For, onMount, Show } from "solid-js";

export interface SesionesPageProps {
  adminClient: AdminApiClient;
}

const KIND_LABELS: Record<DesktopActorKind, string> = {
  admin: "Admin",
  center: "Centro",
  worker: "Empleado",
};

const KIND_BADGE_CLASSES: Record<DesktopActorKind, string> = {
  admin: "bg-amber-100 text-amber-800 border-amber-200",
  center: "bg-sky-100 text-sky-800 border-sky-200",
  worker: "bg-emerald-100 text-emerald-800 border-emerald-200",
};

function formatDateTime(ts: number | null | undefined): string {
  if (!ts) return "—";
  try {
    return new Intl.DateTimeFormat("es-ES", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(ts));
  } catch {
    return new Date(ts).toISOString();
  }
}

function formatRelativeActivity(ts: number | null | undefined): string {
  if (!ts) return "Sin actividad registrada";
  const diffMin = Math.max(0, Math.round((Date.now() - ts) / 60_000));
  if (diffMin < 2) return "Ahora mismo";
  if (diffMin < 60) return `Hace ${diffMin} min`;
  const diffH = Math.round(diffMin / 60);
  if (diffH < 24) return `Hace ${diffH} h`;
  const diffD = Math.round(diffH / 24);
  return `Hace ${diffD} día${diffD === 1 ? "" : "s"}`;
}

function summarizeUserAgent(ua: string | null): string {
  if (!ua) return "Dispositivo sin identificar";
  let browser = "Navegador";
  if (ua.includes("Edg/")) browser = "Edge";
  else if (ua.includes("Chrome/") && !ua.includes("Chromium/")) browser = "Chrome";
  else if (ua.includes("Firefox/")) browser = "Firefox";
  else if (ua.includes("Safari/") && !ua.includes("Chrome/")) browser = "Safari";

  let os = "";
  if (ua.includes("iPhone") || ua.includes("iPad")) os = "iOS";
  else if (ua.includes("Android")) os = "Android";
  else if (ua.includes("Mac OS X")) os = "macOS";
  else if (ua.includes("Windows")) os = "Windows";
  else if (ua.includes("Linux")) os = "Linux";

  return os ? `${browser} · ${os}` : browser;
}

export function SesionesPage(props: SesionesPageProps) {
  const [loading, setLoading] = createSignal(true);
  const [error, setError] = createSignal<string | null>(null);
  const [feedback, setFeedback] = createSignal<string | null>(null);
  const [data, setData] = createSignal<ListAdminDesktopSessionsOutput | null>(null);

  const [statusFilter, setStatusFilter] = createSignal<"active" | "all">("active");
  const [kindFilter, setKindFilter] = createSignal<"all" | DesktopActorKind>("all");
  const [query, setQuery] = createSignal("");

  const [revokingSid, setRevokingSid] = createSignal<string | null>(null);
  const [confirmBulkOpen, setConfirmBulkOpen] = createSignal(false);
  const [revokingBulk, setRevokingBulk] = createSignal(false);

  const loadSessions = async () => {
    setLoading(true);
    setError(null);
    try {
      const kind = kindFilter();
      const res = await props.adminClient.sessions.list.query({
        status: statusFilter(),
        ...(kind !== "all" ? { kind } : {}),
      });
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudieron cargar las sesiones activas.");
    } finally {
      setLoading(false);
    }
  };

  onMount(() => {
    void loadSessions();
  });

  const handleStatusChange = (next: "active" | "all") => {
    setStatusFilter(next);
    void loadSessions();
  };

  const handleKindChange = (next: "all" | DesktopActorKind) => {
    setKindFilter(next);
    void loadSessions();
  };

  const filteredSessions = createMemo<AdminDesktopSessionItem[]>(() => {
    const items = data()?.sessions ?? [];
    const q = query().trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (s) =>
        s.userName.toLowerCase().includes(q) ||
        s.userId.toLowerCase().includes(q) ||
        (s.ip?.toLowerCase().includes(q) ?? false) ||
        (s.userAgent?.toLowerCase().includes(q) ?? false),
    );
  });

  const handleRevokeOne = async (session: AdminDesktopSessionItem) => {
    setRevokingSid(session.sid);
    setError(null);
    setFeedback(null);
    try {
      await props.adminClient.sessions.revoke.mutate({ sid: session.sid });
      setFeedback(`Sesión de ${session.userName} revocada.`);
      await loadSessions();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo revocar la sesión.");
    } finally {
      setRevokingSid(null);
    }
  };

  const handleRevokeOthers = async () => {
    setRevokingBulk(true);
    setError(null);
    setFeedback(null);
    try {
      const kind = kindFilter();
      const res = await props.adminClient.sessions.revokeBulk.mutate({
        ...(kind !== "all" ? { kind } : {}),
        exceptCurrent: true,
      });
      setConfirmBulkOpen(false);
      setFeedback(
        res.revokedCount === 0
          ? "No había otras sesiones activas que cerrar."
          : `Se han cerrado ${res.revokedCount} sesión${res.revokedCount === 1 ? "" : "es"}.`,
      );
      await loadSessions();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudieron cerrar las sesiones.");
    } finally {
      setRevokingBulk(false);
    }
  };

  const counts = () =>
    data()?.counts ?? { activeTotal: 0, activeAdmin: 0, activeCenter: 0, activeWorker: 0 };

  return (
    <div class="flex h-full min-h-0 flex-col">
      <div class="min-h-0 flex-1 overflow-y-auto p-4 md:p-6">
        <div class="mx-auto max-w-6xl space-y-5">
          {/* Header */}
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 class="text-xl font-semibold text-stone-900">Sesiones y seguridad</h1>
              <p class="mt-1 text-sm text-stone-500">
                Supervisa y revoca sesiones activas de administradores, centros y empleados.
              </p>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <button
                type="button"
                class="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-50"
                disabled={loading()}
                onClick={() => void loadSessions()}
              >
                {loading() ? "Actualizando..." : "Actualizar"}
              </button>
              <Show
                when={!confirmBulkOpen()}
                fallback={
                  <div class="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-sm">
                    <span class="font-medium text-red-800">
                      ¿Cerrar todas las demás
                      {kindFilter() !== "all"
                        ? ` (${KIND_LABELS[kindFilter() as DesktopActorKind]})`
                        : ""}
                      ?
                    </span>
                    <button
                      type="button"
                      class="rounded bg-red-600 px-2.5 py-0.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                      disabled={revokingBulk()}
                      onClick={() => void handleRevokeOthers()}
                    >
                      {revokingBulk() ? "Cerrando..." : "Confirmar"}
                    </button>
                    <button
                      type="button"
                      class="rounded border border-stone-300 bg-white px-2 py-0.5 text-xs text-stone-700 hover:bg-stone-50"
                      disabled={revokingBulk()}
                      onClick={() => setConfirmBulkOpen(false)}
                    >
                      Cancelar
                    </button>
                  </div>
                }
              >
                <button
                  type="button"
                  class="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-100 disabled:opacity-50"
                  disabled={counts().activeTotal <= 1}
                  onClick={() => setConfirmBulkOpen(true)}
                >
                  Cerrar todas las demás
                </button>
              </Show>
            </div>
          </div>

          {/* KPI cards */}
          <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div class="rounded-xl border border-stone-200 bg-white p-4">
              <div class="text-xs font-medium tracking-wide text-stone-500 uppercase">
                Activas totales
              </div>
              <div class="mt-1 text-2xl font-semibold text-stone-900">{counts().activeTotal}</div>
            </div>
            <div class="rounded-xl border border-stone-200 bg-white p-4">
              <div class="text-xs font-medium tracking-wide text-amber-700 uppercase">Admins</div>
              <div class="mt-1 text-2xl font-semibold text-stone-900">{counts().activeAdmin}</div>
            </div>
            <div class="rounded-xl border border-stone-200 bg-white p-4">
              <div class="text-xs font-medium tracking-wide text-sky-700 uppercase">Centros</div>
              <div class="mt-1 text-2xl font-semibold text-stone-900">{counts().activeCenter}</div>
            </div>
            <div class="rounded-xl border border-stone-200 bg-white p-4">
              <div class="text-xs font-medium tracking-wide text-emerald-700 uppercase">
                Empleados
              </div>
              <div class="mt-1 text-2xl font-semibold text-stone-900">{counts().activeWorker}</div>
            </div>
          </div>

          {/* Filters */}
          <div class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-200 bg-white p-3">
            <div class="flex flex-wrap items-center gap-2">
              <div class="inline-flex rounded-lg border border-stone-200 bg-stone-50 p-0.5 text-xs font-medium">
                <button
                  type="button"
                  class={`rounded-md px-2.5 py-1 ${
                    statusFilter() === "active"
                      ? "bg-white text-stone-900 shadow-xs"
                      : "text-stone-600 hover:text-stone-900"
                  }`}
                  onClick={() => handleStatusChange("active")}
                >
                  Solo activas
                </button>
                <button
                  type="button"
                  class={`rounded-md px-2.5 py-1 ${
                    statusFilter() === "all"
                      ? "bg-white text-stone-900 shadow-xs"
                      : "text-stone-600 hover:text-stone-900"
                  }`}
                  onClick={() => handleStatusChange("all")}
                >
                  Todas
                </button>
              </div>

              <div class="inline-flex rounded-lg border border-stone-200 bg-stone-50 p-0.5 text-xs font-medium">
                <For each={["all", "admin", "center", "worker"] as const}>
                  {(k) => (
                    <button
                      type="button"
                      class={`rounded-md px-2.5 py-1 ${
                        kindFilter() === k
                          ? "bg-white text-stone-900 shadow-xs"
                          : "text-stone-600 hover:text-stone-900"
                      }`}
                      onClick={() => handleKindChange(k)}
                    >
                      {k === "all" ? "Todos" : `${KIND_LABELS[k]}s`}
                    </button>
                  )}
                </For>
              </div>
            </div>

            <input
              type="search"
              value={query()}
              onInput={(e) => setQuery(e.currentTarget.value)}
              placeholder="Buscar por nombre, IP o navegador..."
              class="w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm text-stone-800 placeholder:text-stone-400 focus:border-stone-500 focus:outline-none sm:w-64"
            />
          </div>

          <Show when={error()}>
            <div class="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error()}
            </div>
          </Show>

          <Show when={feedback()}>
            <div class="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
              {feedback()}
            </div>
          </Show>

          {/* Sessions Table */}
          <div class="overflow-hidden rounded-xl border border-stone-200 bg-white">
            <Show
              when={!loading() || data() !== null}
              fallback={
                <div class="p-8 text-center text-sm text-stone-500">Cargando sesiones...</div>
              }
            >
              <Show
                when={filteredSessions().length > 0}
                fallback={
                  <div class="p-8 text-center text-sm text-stone-500">
                    No hay sesiones que coincidan con los filtros seleccionados.
                  </div>
                }
              >
                <div class="overflow-x-auto">
                  <table class="min-w-full divide-y divide-stone-200 text-sm">
                    <thead class="bg-stone-50 text-left text-xs font-semibold tracking-wide text-stone-500 uppercase">
                      <tr>
                        <th class="px-4 py-3">Cuenta</th>
                        <th class="px-4 py-3">Estado</th>
                        <th class="px-4 py-3">Dispositivo / IP</th>
                        <th class="px-4 py-3">Última actividad</th>
                        <th class="px-4 py-3">Inicio / Expira</th>
                        <th class="px-4 py-3 text-right">Acción</th>
                      </tr>
                    </thead>
                    <tbody class="divide-y divide-stone-100">
                      <For each={filteredSessions()}>
                        {(session) => (
                          <tr class="hover:bg-stone-50/60">
                            <td class="px-4 py-3">
                              <div class="flex flex-wrap items-center gap-2">
                                <span class="font-medium text-stone-900">{session.userName}</span>
                                <span
                                  class={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${KIND_BADGE_CLASSES[session.kind]}`}
                                >
                                  {KIND_LABELS[session.kind]}
                                </span>
                                <Show when={session.isCurrent}>
                                  <span class="inline-flex items-center rounded-full bg-stone-900 px-2 py-0.5 text-[11px] font-medium text-white">
                                    Tu sesión
                                  </span>
                                </Show>
                              </div>
                            </td>
                            <td class="px-4 py-3">
                              <Show when={session.status === "active"}>
                                <span class="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                                  <span class="h-2 w-2 rounded-full bg-emerald-500" />
                                  Activa
                                </span>
                              </Show>
                              <Show when={session.status === "revoked"}>
                                <span class="inline-flex items-center gap-1.5 text-xs font-medium text-red-700">
                                  <span class="h-2 w-2 rounded-full bg-red-500" />
                                  Revocada
                                </span>
                                <div class="text-[11px] text-stone-400">
                                  {formatDateTime(session.revokedAtMs)}
                                </div>
                              </Show>
                              <Show when={session.status === "expired"}>
                                <span class="inline-flex items-center gap-1.5 text-xs font-medium text-stone-500">
                                  <span class="h-2 w-2 rounded-full bg-stone-400" />
                                  Expirada
                                </span>
                              </Show>
                            </td>
                            <td class="px-4 py-3">
                              <div class="text-stone-800">
                                {summarizeUserAgent(session.userAgent)}
                              </div>
                              <div class="font-mono text-xs text-stone-400">
                                {session.ip ?? "IP no registrada"}
                              </div>
                            </td>
                            <td class="px-4 py-3">
                              <div class="text-stone-800">
                                {formatRelativeActivity(
                                  session.lastSeenAtMs ?? session.createdAtMs,
                                )}
                              </div>
                              <div class="text-xs text-stone-400">
                                {formatDateTime(session.lastSeenAtMs ?? session.createdAtMs)}
                              </div>
                            </td>
                            <td class="px-4 py-3 text-xs text-stone-600">
                              <div>Inicio: {formatDateTime(session.createdAtMs)}</div>
                              <div class="text-stone-400">
                                Expira: {formatDateTime(session.expiresAtMs)}
                              </div>
                            </td>
                            <td class="px-4 py-3 text-right">
                              <Show
                                when={session.status === "active"}
                                fallback={<span class="text-xs text-stone-400">—</span>}
                              >
                                <button
                                  type="button"
                                  disabled={session.isCurrent || revokingSid() === session.sid}
                                  title={
                                    session.isCurrent
                                      ? "Usa Cerrar sesión en la barra superior para cerrar tu propia sesión"
                                      : "Revocar esta sesión inmediatamente"
                                  }
                                  class="rounded-lg border border-red-200 bg-white px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40"
                                  onClick={() => void handleRevokeOne(session)}
                                >
                                  {revokingSid() === session.sid ? "Revocando..." : "Revocar"}
                                </button>
                              </Show>
                            </td>
                          </tr>
                        )}
                      </For>
                    </tbody>
                  </table>
                </div>
              </Show>
            </Show>
          </div>
        </div>
      </div>
    </div>
  );
}
