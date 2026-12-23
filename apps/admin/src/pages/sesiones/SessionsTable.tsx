import type { AdminDesktopSessionItem } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import {
  formatRelativeSessionActivity,
  formatSessionDateTime,
  KIND_BADGE_CLASSES,
  KIND_LABELS,
  summarizeSessionUserAgent,
} from "./sessionFormatting";

export interface SessionsTableProps {
  loading: boolean;
  hasLoadedData: boolean;
  sessions: AdminDesktopSessionItem[];
  revokingSid: string | null;
  onRevokeOne: (session: AdminDesktopSessionItem) => void;
}

function SessionStatusCell(props: { session: AdminDesktopSessionItem }) {
  return (
    <td class="px-4 py-3">
      <Show when={props.session.status === "active"}>
        <span class="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
          <span class="h-2 w-2 rounded-full bg-emerald-500" />
          Activa
        </span>
      </Show>
      <Show when={props.session.status === "revoked"}>
        <span class="inline-flex items-center gap-1.5 text-xs font-medium text-red-700">
          <span class="h-2 w-2 rounded-full bg-red-500" />
          Revocada
        </span>
        <div class="text-[11px] text-stone-400">
          {formatSessionDateTime(props.session.revokedAtMs)}
        </div>
      </Show>
      <Show when={props.session.status === "expired"}>
        <span class="inline-flex items-center gap-1.5 text-xs font-medium text-stone-500">
          <span class="h-2 w-2 rounded-full bg-stone-400" />
          Expirada
        </span>
      </Show>
    </td>
  );
}

function SessionTableRow(props: {
  session: AdminDesktopSessionItem;
  revokingSid: string | null;
  onRevokeOne: (session: AdminDesktopSessionItem) => void;
}) {
  return (
    <tr class="hover:bg-stone-50/60">
      <td class="px-4 py-3">
        <div class="flex flex-wrap items-center gap-2">
          <span class="font-medium text-stone-900">{props.session.userName}</span>
          <span
            class={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${KIND_BADGE_CLASSES[props.session.kind]}`}
          >
            {KIND_LABELS[props.session.kind]}
          </span>
          <Show when={props.session.isCurrent}>
            <span class="inline-flex items-center rounded-full bg-stone-900 px-2 py-0.5 text-[11px] font-medium text-white">
              Tu sesión
            </span>
          </Show>
        </div>
      </td>
      <SessionStatusCell session={props.session} />
      <td class="px-4 py-3">
        <div class="text-stone-800">{summarizeSessionUserAgent(props.session.userAgent)}</div>
        <div class="font-mono text-xs text-stone-400">{props.session.ip ?? "IP no registrada"}</div>
      </td>
      <td class="px-4 py-3">
        <div class="text-stone-800">
          {formatRelativeSessionActivity(props.session.lastSeenAtMs ?? props.session.createdAtMs)}
        </div>
        <div class="text-xs text-stone-400">
          {formatSessionDateTime(props.session.lastSeenAtMs ?? props.session.createdAtMs)}
        </div>
      </td>
      <td class="px-4 py-3 text-xs text-stone-600">
        <div>Inicio: {formatSessionDateTime(props.session.createdAtMs)}</div>
        <div class="text-stone-400">Expira: {formatSessionDateTime(props.session.expiresAtMs)}</div>
      </td>
      <td class="px-4 py-3 text-right">
        <Show
          when={props.session.status === "active"}
          fallback={<span class="text-xs text-stone-400">—</span>}
        >
          <button
            type="button"
            disabled={props.session.isCurrent || props.revokingSid === props.session.sid}
            title={
              props.session.isCurrent
                ? "Usa Cerrar sesión en la barra superior para cerrar tu propia sesión"
                : "Revocar esta sesión inmediatamente"
            }
            class="rounded-lg border border-red-200 bg-white px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40"
            onClick={() => props.onRevokeOne(props.session)}
          >
            {props.revokingSid === props.session.sid ? "Revocando..." : "Revocar"}
          </button>
        </Show>
      </td>
    </tr>
  );
}

export function SessionsTable(props: SessionsTableProps) {
  return (
    <div class="overflow-hidden rounded-xl border border-stone-200 bg-white">
      <Show
        when={!props.loading || props.hasLoadedData}
        fallback={<div class="p-8 text-center text-sm text-stone-500">Cargando sesiones...</div>}
      >
        <Show
          when={props.sessions.length > 0}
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
                <For each={props.sessions}>
                  {(session) => (
                    <SessionTableRow
                      session={session}
                      revokingSid={props.revokingSid}
                      onRevokeOne={props.onRevokeOne}
                    />
                  )}
                </For>
              </tbody>
            </table>
          </div>
        </Show>
      </Show>
    </div>
  );
}
