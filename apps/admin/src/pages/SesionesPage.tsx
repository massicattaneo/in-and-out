import type { AdminApiClient } from "@in-and-out/api-client";
import type {
  AdminDesktopSessionItem,
  DesktopActorKind,
  ListAdminDesktopSessionsOutput,
} from "@in-and-out/domain";
import { createMemo, createSignal, onMount, Show } from "solid-js";
import { formatBulkRevokeFeedback, matchesSessionQuery } from "./sesiones/sessionFormatting";
import { SessionsHeader } from "./sesiones/SessionsHeader";
import { SessionsFilterBar, SessionsSummaryCards } from "./sesiones/SessionsOverview";
import { SessionsTable } from "./sesiones/SessionsTable";

export interface SesionesPageProps {
  adminClient: AdminApiClient;
}

const EMPTY_COUNTS: ListAdminDesktopSessionsOutput["counts"] = {
  activeTotal: 0,
  activeAdmin: 0,
  activeCenter: 0,
  activeWorker: 0,
};

export function SesionesPage(props: SesionesPageProps) {
  const [loading, setLoading] = createSignal(true);
  const [error, setError] = createSignal<string | null>(null);
  const [feedback, setFeedback] = createSignal<string | null>(null);
  const [sessionsPayload, setSessionsPayload] = createSignal<ListAdminDesktopSessionsOutput | null>(
    null,
  );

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
      setSessionsPayload(res);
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
    const items = sessionsPayload()?.sessions ?? [];
    const normalizedQuery = query().trim().toLowerCase();
    if (!normalizedQuery) return items;
    return items.filter((session) => matchesSessionQuery(session, normalizedQuery));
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
      setFeedback(formatBulkRevokeFeedback(res.revokedCount));
      await loadSessions();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudieron cerrar las sesiones.");
    } finally {
      setRevokingBulk(false);
    }
  };

  const counts = () => sessionsPayload()?.counts ?? EMPTY_COUNTS;

  return (
    <div class="flex h-full min-h-0 flex-col">
      <div class="min-h-0 flex-1 overflow-y-auto p-4 md:p-6">
        <div class="mx-auto max-w-6xl space-y-5">
          <SessionsHeader
            loading={loading()}
            confirmBulkOpen={confirmBulkOpen()}
            revokingBulk={revokingBulk()}
            kindFilter={kindFilter()}
            activeTotal={counts().activeTotal}
            onRefresh={() => void loadSessions()}
            onOpenBulkConfirm={() => setConfirmBulkOpen(true)}
            onCancelBulkConfirm={() => setConfirmBulkOpen(false)}
            onConfirmBulkRevoke={() => void handleRevokeOthers()}
          />

          <SessionsSummaryCards counts={counts()} />

          <SessionsFilterBar
            statusFilter={statusFilter()}
            kindFilter={kindFilter()}
            query={query()}
            onStatusChange={handleStatusChange}
            onKindChange={handleKindChange}
            onQueryInput={setQuery}
          />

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

          <SessionsTable
            loading={loading()}
            hasLoadedData={sessionsPayload() !== null}
            sessions={filteredSessions()}
            revokingSid={revokingSid()}
            onRevokeOne={(session) => void handleRevokeOne(session)}
          />
        </div>
      </div>
    </div>
  );
}
