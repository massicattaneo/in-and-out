import type { AdminApiClient } from "@in-and-out/api-client";
import type {
  AdminMongoMediaAuditOutput,
  AdminMongoMediaCleanupOutput,
} from "@in-and-out/domain";
import { createSignal, For, Show } from "solid-js";

export interface MongoMediaCleanupSectionProps {
  adminClient: AdminApiClient;
}

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}

function MongoAuditSummaryCards(props: { audit: AdminMongoMediaAuditOutput }) {
  const totalBytes = () => props.audit.referencedTotalBytes + props.audit.unusedTotalBytes;
  return (
    <div class="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
      <div class="rounded-xl border border-stone-200 bg-stone-50/70 px-3 py-2.5">
        <div class="text-[11px] font-medium text-stone-500">Total en MongoDB</div>
        <div class="mt-0.5 text-base font-bold text-stone-900 tabular-nums">
          {props.audit.totalAssets}
        </div>
        <div class="text-[11px] text-stone-500 tabular-nums">{formatBytes(totalBytes())}</div>
      </div>
      <div class="rounded-xl border border-stone-200 bg-stone-50/70 px-3 py-2.5">
        <div class="text-[11px] font-medium text-stone-500">En uso</div>
        <div class="mt-0.5 text-base font-bold text-emerald-700 tabular-nums">
          {props.audit.referencedCount}
        </div>
        <div class="text-[11px] font-medium text-emerald-700/85 tabular-nums">
          {formatBytes(props.audit.referencedTotalBytes)}
        </div>
      </div>
      <div class="rounded-xl border border-stone-200 bg-stone-50/70 px-3 py-2.5">
        <div class="text-[11px] font-medium text-stone-500">Sin usar</div>
        <div class="mt-0.5 text-base font-bold text-rose-700 tabular-nums">
          {props.audit.unusedCount}
        </div>
        <div class="text-[11px] font-medium text-rose-700/85 tabular-nums">
          {formatBytes(props.audit.unusedTotalBytes)}
        </div>
      </div>
      <div class="rounded-xl border border-stone-200 bg-stone-50/70 px-3 py-2.5">
        <div class="text-[11px] font-medium text-stone-500">A liberar</div>
        <div class="mt-0.5 text-base font-bold text-stone-900 tabular-nums">
          {formatBytes(props.audit.unusedTotalBytes)}
        </div>
        <div class="text-[11px] text-stone-500">de {formatBytes(totalBytes())}</div>
      </div>
    </div>
  );
}

function MongoUnusedAssetsPreview(props: { audit: AdminMongoMediaAuditOutput }) {
  const [showList, setShowList] = createSignal(false);

  return (
    <div class="space-y-2.5">
      <Show when={props.audit.folderBreakdown.length > 0}>
        <div class="flex flex-wrap gap-1.5">
          <For each={props.audit.folderBreakdown}>
            {(folder) => (
              <span class="rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1 text-[11px] text-stone-700">
                <span class="font-semibold">{folder.folder}</span>:{" "}
                <span class="tabular-nums">
                  {folder.unusedCount}/{folder.totalCount} sin usar
                </span>
              </span>
            )}
          </For>
        </div>
      </Show>

      <Show when={props.audit.recentProtectedCount > 0}>
        <p class="text-[11px] text-stone-500">
          {props.audit.recentProtectedCount}{" "}
          {props.audit.recentProtectedCount === 1
            ? "imagen subida en los últimos 15 min protegida temporalmente."
            : "imágenes subidas en los últimos 15 min protegidas temporalmente."}
        </p>
      </Show>

      <Show when={props.audit.unusedAssets.length > 0}>
        <div>
          <button
            type="button"
            onClick={() => setShowList((v) => !v)}
            class="cursor-pointer text-xs font-semibold text-stone-700 underline underline-offset-2 hover:text-stone-950"
          >
            {showList()
              ? "Ocultar listado de archivos"
              : `Ver las ${props.audit.unusedAssets.length} imágenes sin usar`}
          </button>

          <Show when={showList()}>
            <div class="mt-2 max-h-56 divide-y divide-stone-100 overflow-y-auto rounded-xl border border-stone-200 bg-stone-50/60">
              <For each={props.audit.unusedAssets}>
                {(asset) => (
                  <div class="flex items-center justify-between gap-3 px-3 py-1.5 text-[11px]">
                    <span class="truncate font-mono text-stone-700" title={asset.path}>
                      {asset.path}
                    </span>
                    <span class="shrink-0 text-stone-500 tabular-nums">
                      {formatBytes(asset.sizeBytes)}
                    </span>
                  </div>
                )}
              </For>
            </div>
          </Show>
        </div>
      </Show>
    </div>
  );
}

function MongoCleanupConfirmActions(props: {
  unusedCount: number;
  unusedTotalBytes: number;
  confirmOpen: boolean;
  cleaning: boolean;
  onRequestConfirm: () => void;
  onCancelConfirm: () => void;
  onConfirmCleanup: () => void;
}) {
  return (
    <Show
      when={props.confirmOpen}
      fallback={
        <div class="flex flex-wrap items-center justify-end gap-2 pt-1">
          <button
            type="button"
            disabled={props.cleaning}
            onClick={() => props.onRequestConfirm()}
            class="cursor-pointer rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Limpiar {props.unusedCount} imágenes no usadas ({formatBytes(props.unusedTotalBytes)})
          </button>
        </div>
      }
    >
      <div class="flex flex-col gap-2.5 rounded-xl border border-rose-200 bg-rose-50/90 p-3.5 sm:flex-row sm:items-center sm:justify-between">
        <p class="text-xs font-medium text-rose-900">
          Se eliminarán permanentemente <strong>{props.unusedCount} imágenes</strong> de MongoDB (
          {formatBytes(props.unusedTotalBytes)}). Antes de borrar se volverá a comprobar que ninguna
          esté en uso.
        </p>
        <div class="flex shrink-0 items-center gap-2">
          <button
            type="button"
            disabled={props.cleaning}
            onClick={() => props.onCancelConfirm()}
            class="cursor-pointer rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={props.cleaning}
            onClick={() => props.onConfirmCleanup()}
            class="cursor-pointer rounded-lg bg-rose-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {props.cleaning ? "Eliminando..." : "Confirmar eliminación"}
          </button>
        </div>
      </div>
    </Show>
  );
}

export function MongoMediaCleanupSection(props: MongoMediaCleanupSectionProps) {
  const [auditing, setAuditing] = createSignal(false);
  const [cleaning, setCleaning] = createSignal(false);
  const [confirmOpen, setConfirmOpen] = createSignal(false);
  const [audit, setAudit] = createSignal<AdminMongoMediaAuditOutput | null>(null);
  const [cleanupResult, setCleanupResult] = createSignal<AdminMongoMediaCleanupOutput | null>(null);
  const [error, setError] = createSignal<string | null>(null);

  const handleAudit = async () => {
    if (auditing() || cleaning()) return;
    setAuditing(true);
    setError(null);
    setConfirmOpen(false);
    setCleanupResult(null);
    try {
      const result = await props.adminClient.settings.auditUnusedMongoMedia.mutate();
      setAudit(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo analizar MongoDB.");
    } finally {
      setAuditing(false);
    }
  };

  const handleCleanup = async () => {
    const currentAudit = audit();
    if (!currentAudit || currentAudit.unusedAssets.length === 0 || cleaning()) return;
    setCleaning(true);
    setError(null);
    try {
      const paths = currentAudit.unusedAssets.map((asset) => asset.path);
      const result = await props.adminClient.settings.cleanupUnusedMongoMedia.mutate({ paths });
      setCleanupResult(result);
      setConfirmOpen(false);
      const refreshed = await props.adminClient.settings.auditUnusedMongoMedia.mutate();
      setAudit(refreshed);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudieron limpiar las imágenes de MongoDB.",
      );
    } finally {
      setCleaning(false);
    }
  };

  return (
    <section class="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs">
      <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 class="text-sm font-semibold text-stone-900">Limpieza de imágenes en MongoDB</h2>
          <p class="mt-0.5 text-xs text-stone-500">
            Detecta y elimina imágenes huérfanas guardadas en{" "}
            <code class="font-mono text-stone-700">media_assets</code> que ya no están vinculadas a
            ningún registro activo.
          </p>
        </div>

        <button
          type="button"
          disabled={auditing() || cleaning()}
          onClick={() => void handleAudit()}
          class="inline-flex shrink-0 cursor-pointer items-center justify-center rounded-xl border border-stone-300 bg-stone-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-stone-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {auditing() ? "Analizando MongoDB..." : "Analizar imágenes MongoDB"}
        </button>
      </div>

      <Show when={error()}>
        {(msg) => (
          <div
            role="alert"
            class="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
          >
            {msg()}
          </div>
        )}
      </Show>

      <Show when={cleanupResult()}>
        {(res) => (
          <div
            role="status"
            class="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900"
          >
            <span class="font-semibold">
              Limpieza completada: {res().deletedCount}{" "}
              {res().deletedCount === 1 ? "imagen eliminada" : "imágenes eliminadas"} (
              {formatBytes(res().deletedBytes)} liberados).
            </span>
            <Show when={res().skippedReferencedCount > 0}>
              <span> ({res().skippedReferencedCount} omitidas por seguir en uso)</span>
            </Show>
          </div>
        )}
      </Show>

      <Show when={audit()}>
        {(current) => (
          <div class="mt-4 space-y-3 border-t border-stone-100 pt-4">
            <MongoAuditSummaryCards audit={current()} />
            <MongoUnusedAssetsPreview audit={current()} />

            <Show
              when={current().unusedCount > 0}
              fallback={
                <p class="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
                  Todo limpio: todas las imágenes guardadas en MongoDB están en uso.
                </p>
              }
            >
              <MongoCleanupConfirmActions
                unusedCount={current().unusedCount}
                unusedTotalBytes={current().unusedTotalBytes}
                confirmOpen={confirmOpen()}
                cleaning={cleaning()}
                onRequestConfirm={() => setConfirmOpen(true)}
                onCancelConfirm={() => setConfirmOpen(false)}
                onConfirmCleanup={() => void handleCleanup()}
              />
            </Show>
          </div>
        )}
      </Show>
    </section>
  );
}
