import type { AdminClientMergePreviewOutput, AdminMergedClientProfile } from "@in-and-out/domain";
import { For, Show } from "solid-js";

export interface ClientMergePreviewCardProps {
  preview: AdminClientMergePreviewOutput;
  confirmOpen: boolean;
  executing: boolean;
  onRequestConfirm: () => void;
  onCancelConfirm: () => void;
  onConfirmMerge: () => void;
}

function formatDateEs(ms: number | null): string {
  if (!ms) return "—";
  return new Date(ms).toLocaleDateString("es-ES", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function ResultingProfileBox(props: { profile: AdminMergedClientProfile }) {
  return (
    <div class="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5 text-xs">
      <div class="mb-2 text-[11px] font-semibold tracking-wide text-emerald-800 uppercase">
        Ficha resultante tras la fusión
      </div>
      <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <div>
          <span class="text-stone-500">Nombre: </span>
          <strong class="text-stone-900">
            {[props.profile.name, props.profile.surname].filter(Boolean).join(" ") || "—"}
          </strong>
        </div>
        <div>
          <span class="text-stone-500">Email: </span>
          <strong class="text-stone-900">{props.profile.email || "—"}</strong>
        </div>
        <div>
          <span class="text-stone-500">Teléfono: </span>
          <strong class="text-stone-900">{props.profile.tel || "—"}</strong>
        </div>
        <div class="tabular-nums">
          <span class="text-stone-500">Alta / Última visita: </span>
          <strong class="text-stone-900">
            {formatDateEs(props.profile.created)} · {formatDateEs(props.profile.lastVisited)}
          </strong>
        </div>
      </div>
      <Show when={props.profile.notes}>
        <div class="mt-2 border-t border-emerald-200/60 pt-2 whitespace-pre-line text-stone-700">
          <span class="font-semibold text-stone-600">Notas combinadas: </span>
          {props.profile.notes}
        </div>
      </Show>
    </div>
  );
}

export function ClientMergePreviewCard(props: ClientMergePreviewCardProps) {
  const impactItems = () => [
    { label: "Citas", count: props.preview.impact.bookings },
    { label: "Caja", count: props.preview.impact.cash },
    { label: "Bonos", count: props.preview.impact.bonus },
    { label: "Pedidos", count: props.preview.impact.orders },
    { label: "Comunicaciones", count: props.preview.impact.communications },
    { label: "Reseñas", count: props.preview.impact.reviews },
    { label: "Cuentas web", count: props.preview.impact.authUsers },
  ];

  const mainLabel = () =>
    [props.preview.maintain.name, props.preview.maintain.surname].filter(Boolean).join(" ") ||
    props.preview.maintain.id;

  const mergeCount = () => props.preview.merges.length;
  const dupLabels = () =>
    props.preview.merges
      .map((m) => [m.name, m.surname].filter(Boolean).join(" ") || m.id)
      .join(", ");

  return (
    <div class="space-y-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs">
      <div>
        <h2 class="text-sm font-semibold text-stone-900">
          Vista previa de la fusión ({mergeCount() + 1}→1)
        </h2>
        <p class="mt-0.5 text-xs text-stone-500">
          Se absorberán <strong>{mergeCount()}</strong>{" "}
          {mergeCount() === 1 ? "ficha duplicada" : "fichas duplicadas"} y se transferirán{" "}
          <strong>{props.preview.impact.totalRecords}</strong> registros al cliente principal.
          <Show
            when={
              props.preview.impact.activeSessionsKept > 0 ||
              props.preview.impact.activeSessionsRevoked > 0
            }
          >
            {" "}
            Sesiones online activas: se mantiene{" "}
            <strong>{props.preview.impact.activeSessionsKept}</strong> (última usada)
            <Show when={props.preview.impact.activeSessionsRevoked > 0}>
              {" "}
              y se cierran <strong>{props.preview.impact.activeSessionsRevoked}</strong>
            </Show>
            .
          </Show>
        </p>
      </div>

      <Show when={props.preview.warnings.length > 0}>
        <div class="space-y-1 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
          <div class="font-semibold">Revisar antes de fusionar:</div>
          <For each={props.preview.warnings}>{(w) => <div>• {w}</div>}</For>
        </div>
      </Show>

      <div>
        <div class="mb-2 text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
          Registros a transferir desde {mergeCount() === 1 ? "el duplicado" : `los ${mergeCount()} duplicados`}
        </div>
        <div class="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
          <For each={impactItems()}>
            {(item) => (
              <div class="rounded-xl border border-stone-200 bg-stone-50/70 px-3 py-2 text-center">
                <div class="text-[11px] text-stone-500">{item.label}</div>
                <div
                  class={`mt-0.5 text-base font-bold tabular-nums ${
                    item.count > 0 ? "text-stone-900" : "text-stone-400"
                  }`}
                >
                  {item.count}
                </div>
              </div>
            )}
          </For>
        </div>
      </div>

      <ResultingProfileBox profile={props.preview.resultingProfile} />

      <Show
        when={props.confirmOpen}
        fallback={
          <div class="flex justify-end">
            <button
              type="button"
              disabled={props.executing}
              onClick={() => props.onRequestConfirm()}
              class="cursor-pointer rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {mergeCount() > 1
                ? `Fusionar ${mergeCount() + 1} fichas en 1`
                : "Fusionar clientes"}
            </button>
          </div>
        }
      >
        <div class="flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50/90 p-3.5 sm:flex-row sm:items-center sm:justify-between">
          <p class="text-xs font-medium text-rose-900">
            Se fusionará <strong>{dupLabels()}</strong> dentro de <strong>{mainLabel()}</strong>.
            Las fichas duplicadas quedarán marcadas como eliminadas (
            <code class="font-mono">mergedInto</code>) y solo permanecerá activa la última sesión
            online utilizada.
          </p>
          <div class="flex shrink-0 items-center gap-2">
            <button
              type="button"
              disabled={props.executing}
              onClick={() => props.onCancelConfirm()}
              class="cursor-pointer rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={props.executing}
              onClick={() => props.onConfirmMerge()}
              class="cursor-pointer rounded-lg bg-rose-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {props.executing ? "Fusionando..." : "Confirmar fusión"}
            </button>
          </div>
        </div>
      </Show>
    </div>
  );
}
