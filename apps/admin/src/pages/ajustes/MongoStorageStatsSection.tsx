import type { AdminApiClient } from "@in-and-out/api-client";
import type {
  AdminMongoCategoryStat,
  AdminMongoStorageStatsOutput,
  MongoStorageCategoryKey,
} from "@in-and-out/domain";
import { createSignal, For, Show } from "solid-js";

export interface MongoStorageStatsSectionProps {
  adminClient: AdminApiClient;
}

const CATEGORY_COLORS: Record<
  MongoStorageCategoryKey,
  { bar: string; dot: string; badge: string }
> = {
  photos: {
    bar: "bg-emerald-500",
    dot: "bg-emerald-500",
    badge: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  invoices: {
    bar: "bg-amber-500",
    dot: "bg-amber-500",
    badge: "bg-amber-50 text-amber-800 border-amber-200",
  },
  data: {
    bar: "bg-sky-500",
    dot: "bg-sky-500",
    badge: "bg-sky-50 text-sky-800 border-sky-200",
  },
  logs_sessions: {
    bar: "bg-violet-500",
    dot: "bg-violet-500",
    badge: "bg-violet-50 text-violet-800 border-violet-200",
  },
  other: {
    bar: "bg-stone-400",
    dot: "bg-stone-400",
    badge: "bg-stone-100 text-stone-700 border-stone-200",
  },
};

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}

function formatInt(value: number): string {
  return value.toLocaleString("es-ES");
}

function MongoStorageSummaryCards(props: { stats: AdminMongoStorageStatsOutput }) {
  const indexPercent = () =>
    props.stats.totalDiskBytes > 0
      ? Math.round((props.stats.totalIndexBytes / props.stats.totalDiskBytes) * 1000) / 10
      : 0;

  return (
    <div class="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
      <div class="rounded-xl border border-stone-200 bg-stone-50/70 px-3 py-2.5">
        <div class="text-[11px] font-medium text-stone-500">Total en disco</div>
        <div class="mt-0.5 text-base font-bold text-stone-900 tabular-nums">
          {formatBytes(props.stats.totalDiskBytes)}
        </div>
        <div class="text-[11px] text-stone-500">Datos + índices</div>
      </div>

      <div class="rounded-xl border border-stone-200 bg-stone-50/70 px-3 py-2.5">
        <div class="text-[11px] font-medium text-stone-500">Datos comprimidos</div>
        <div class="mt-0.5 text-base font-bold text-stone-900 tabular-nums">
          {formatBytes(props.stats.totalStorageBytes)}
        </div>
        <div class="text-[11px] text-stone-500 tabular-nums">
          Lógico: {formatBytes(props.stats.totalDataBytes)}
        </div>
      </div>

      <div class="rounded-xl border border-stone-200 bg-stone-50/70 px-3 py-2.5">
        <div class="text-[11px] font-medium text-stone-500">Índices</div>
        <div class="mt-0.5 text-base font-bold text-stone-900 tabular-nums">
          {formatBytes(props.stats.totalIndexBytes)}
        </div>
        <div class="text-[11px] text-stone-500 tabular-nums">{indexPercent()}% del disco</div>
      </div>

      <div class="rounded-xl border border-stone-200 bg-stone-50/70 px-3 py-2.5">
        <div class="text-[11px] font-medium text-stone-500">Colecciones</div>
        <div class="mt-0.5 text-base font-bold text-stone-900 tabular-nums">
          {formatInt(props.stats.totalCollections)}
        </div>
        <div class="text-[11px] text-stone-500 tabular-nums">
          {formatInt(props.stats.totalDocuments)} docs
        </div>
      </div>
    </div>
  );
}

function MongoCategoryBreakdown(props: { categories: readonly AdminMongoCategoryStat[] }) {
  return (
    <div class="space-y-3">
      <div class="flex h-3 w-full overflow-hidden rounded-full bg-stone-100">
        <For each={props.categories.filter((c) => c.sharePercent > 0)}>
          {(cat) => (
            <div
              class={`${CATEGORY_COLORS[cat.key].bar} transition-all`}
              style={{ width: `${Math.max(cat.sharePercent, 1)}%` }}
              title={`${cat.label}: ${formatBytes(cat.totalDiskBytes)} (${cat.sharePercent}%)`}
            />
          )}
        </For>
      </div>

      <div class="divide-y divide-stone-100 rounded-xl border border-stone-200 bg-stone-50/40">
        <For each={props.categories}>
          {(cat) => (
            <div class="flex flex-col gap-1.5 px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div class="min-w-0">
                <div class="flex items-center gap-2">
                  <span class={`h-2.5 w-2.5 shrink-0 rounded-full ${CATEGORY_COLORS[cat.key].dot}`} />
                  <span class="text-xs font-semibold text-stone-900">{cat.label}</span>
                  <span class="rounded-md border border-stone-200 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-stone-600 tabular-nums">
                    {cat.sharePercent}%
                  </span>
                </div>
                <p class="mt-0.5 pl-4 text-[11px] text-stone-500">{cat.description}</p>
              </div>

              <div class="shrink-0 pl-4 text-left sm:pl-0 sm:text-right">
                <div class="text-xs font-bold text-stone-900 tabular-nums">
                  {formatBytes(cat.totalDiskBytes)}
                </div>
                <div class="text-[11px] text-stone-500 tabular-nums">
                  {formatInt(cat.documentCount)} docs · {cat.collectionCount}{" "}
                  {cat.collectionCount === 1 ? "col." : "cols."} · lóg. {formatBytes(cat.dataBytes)}
                </div>
              </div>
            </div>
          )}
        </For>
      </div>
    </div>
  );
}

function MongoCollectionsDetail(props: {
  stats: AdminMongoStorageStatsOutput;
  databaseName: string;
  measuredAt: string;
}) {
  const [expanded, setExpanded] = createSignal(false);

  const labelForCategory = (key: MongoStorageCategoryKey): string =>
    props.stats.categories.find((c) => c.key === key)?.label ?? key;

  return (
    <div class="pt-0.5">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          class="cursor-pointer text-xs font-semibold text-stone-700 underline underline-offset-2 hover:text-stone-950"
        >
          {expanded()
            ? "Ocultar detalle por colección"
            : `Ver detalle por colección (${props.stats.collections.length})`}
        </button>

        <span class="text-[11px] text-stone-400">
          Base <code class="font-mono text-stone-500">{props.databaseName}</code> ·{" "}
          {new Date(props.measuredAt).toLocaleTimeString("es-ES", {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
          })}
        </span>
      </div>

      <Show when={expanded()}>
        <div class="mt-2 max-h-72 overflow-y-auto rounded-xl border border-stone-200 bg-stone-50/60">
          <table class="w-full text-left text-[11px]">
            <thead class="sticky top-0 border-b border-stone-200 bg-stone-100/95 text-[10px] font-semibold tracking-wide text-stone-600 uppercase">
              <tr>
                <th class="px-3 py-2">Colección</th>
                <th class="px-2 py-2">Categoría</th>
                <th class="px-2 py-2 text-right">Docs</th>
                <th class="px-2 py-2 text-right">Lógico</th>
                <th class="px-2 py-2 text-right">Índices</th>
                <th class="px-3 py-2 text-right">Disco</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-stone-100">
              <For each={props.stats.collections}>
                {(col) => (
                  <tr class="hover:bg-white/70">
                    <td class="px-3 py-1.5 font-mono text-stone-800">{col.name}</td>
                    <td class="px-2 py-1.5">
                      <span
                        class={`inline-block rounded-md border px-1.5 py-0.5 text-[10px] font-medium ${CATEGORY_COLORS[col.category].badge}`}
                      >
                        {labelForCategory(col.category)}
                      </span>
                    </td>
                    <td class="px-2 py-1.5 text-right text-stone-600 tabular-nums">
                      {formatInt(col.documentCount)}
                    </td>
                    <td class="px-2 py-1.5 text-right text-stone-600 tabular-nums">
                      {formatBytes(col.dataBytes)}
                    </td>
                    <td class="px-2 py-1.5 text-right text-stone-600 tabular-nums">
                      {formatBytes(col.indexBytes)}
                    </td>
                    <td class="px-3 py-1.5 text-right font-semibold text-stone-900 tabular-nums">
                      {formatBytes(col.totalDiskBytes)}
                    </td>
                  </tr>
                )}
              </For>
            </tbody>
          </table>
        </div>
      </Show>
    </div>
  );
}

export function MongoStorageStatsSection(props: MongoStorageStatsSectionProps) {
  const [loading, setLoading] = createSignal(false);
  const [stats, setStats] = createSignal<AdminMongoStorageStatsOutput | null>(null);
  const [error, setError] = createSignal<string | null>(null);

  const handleLoadStats = async () => {
    if (loading()) return;
    setLoading(true);
    setError(null);
    try {
      const result = await props.adminClient.settings.getMongoStorageStats.mutate();
      setStats(result);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "No se pudieron cargar las estadísticas de almacenamiento de MongoDB.",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <section class="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs">
      <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 class="text-sm font-semibold text-stone-900">Uso de almacenamiento en MongoDB</h2>
          <p class="mt-0.5 text-xs text-stone-500">
            Consulta el espacio ocupado en la base de datos desglosado entre fotos, facturas, datos
            del negocio, logs y sesiones.
          </p>
        </div>

        <button
          type="button"
          disabled={loading()}
          onClick={() => void handleLoadStats()}
          class="inline-flex shrink-0 cursor-pointer items-center justify-center rounded-xl border border-stone-300 bg-stone-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-stone-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading()
            ? "Calculando..."
            : stats()
              ? "Actualizar estadísticas"
              : "Ver estadísticas de uso"}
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

      <Show when={stats()}>
        {(current) => (
          <div class="mt-4 space-y-3.5 border-t border-stone-100 pt-4">
            <MongoStorageSummaryCards stats={current()} />
            <MongoCategoryBreakdown categories={current().categories} />

            <Show when={current().warnings.length > 0}>
              <div class="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                <span class="font-semibold">Avisos: </span>
                {current().warnings.join(" · ")}
              </div>
            </Show>

            <MongoCollectionsDetail
              stats={current()}
              databaseName={current().databaseName}
              measuredAt={current().measuredAt}
            />
          </div>
        )}
      </Show>
    </section>
  );
}
