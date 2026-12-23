import type {
  AdminNewsletterCampaignItem,
  ListAdminNewsletterCampaignsOutput,
} from "@in-and-out/domain";
import { For, Show } from "solid-js";
import {
  computeCampaignProgressPct,
  formatNewsletterDateTime,
  NEWSLETTER_STATUS_META,
} from "./newsletterFormatting";

interface NewsletterCampaignRowProps {
  campaign: AdminNewsletterCampaignItem;
  cancellingId: string | null;
  onCancel: (campaign: AdminNewsletterCampaignItem) => void;
}

function NewsletterCampaignRow(props: NewsletterCampaignRowProps) {
  const pct = () =>
    computeCampaignProgressPct(props.campaign.sentCount, props.campaign.totalRecipients);
  const meta = () => NEWSLETTER_STATUS_META[props.campaign.status];

  return (
    <tr class="hover:bg-stone-50/60">
      <td class="px-3 py-3">
        <div class="font-semibold text-stone-900">{props.campaign.subject}</div>
        <div class="text-[11px] text-stone-500">
          {props.campaign.headline} · por {props.campaign.createdBy}
        </div>
      </td>
      <td class="px-3 py-3">
        <span
          class={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium ${meta().cls}`}
        >
          {meta().label}
        </span>
        <Show when={props.campaign.provider}>
          <div class="mt-0.5 text-[10px] text-stone-400 uppercase">{props.campaign.provider}</div>
        </Show>
      </td>
      <td class="px-3 py-3">
        <div class="flex items-center gap-2">
          <div class="h-1.5 w-24 overflow-hidden rounded-full bg-stone-200">
            <div class="h-full rounded-full bg-[#56ab29]" style={{ width: `${pct()}%` }} />
          </div>
          <span class="font-medium text-stone-700">
            {props.campaign.sentCount}/{props.campaign.totalRecipients}
          </span>
        </div>
        <Show when={props.campaign.failedCount > 0}>
          <div class="mt-0.5 text-[10px] text-red-600">{props.campaign.failedCount} fallidas</div>
        </Show>
      </td>
      <td class="px-3 py-3 text-[11px] text-stone-600">
        <div>Desde: {props.campaign.sendFromDate}</div>
        <div class="text-stone-400">
          Último lote: {formatNewsletterDateTime(props.campaign.lastBatchAtMs)}
        </div>
      </td>
      <td class="px-3 py-3 text-right">
        <Show
          when={props.campaign.status === "scheduled" || props.campaign.status === "sending"}
          fallback={<span class="text-stone-400">—</span>}
        >
          <button
            type="button"
            disabled={props.cancellingId === props.campaign.id}
            onClick={() => props.onCancel(props.campaign)}
            class="cursor-pointer rounded-lg border border-red-200 bg-white px-2.5 py-1 text-[11px] font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
          >
            {props.cancellingId === props.campaign.id ? "Cancelando..." : "Cancelar"}
          </button>
        </Show>
      </td>
    </tr>
  );
}

export interface NewsletterCampaignQueueProps {
  campaignsFeed: ListAdminNewsletterCampaignsOutput | null;
  loadingCampaigns: boolean;
  hasPendingCampaigns: boolean;
  dispatchingBatch: boolean;
  cancellingId: string | null;
  onRefresh: () => void;
  onDispatchBatch: () => void;
  onCancel: (campaign: AdminNewsletterCampaignItem) => void;
}

export function NewsletterCampaignQueue(props: NewsletterCampaignQueueProps) {
  return (
    <section class="rounded-2xl border border-stone-200/90 bg-white p-5 shadow-2xs">
      <div class="flex flex-wrap items-center justify-between gap-3 pb-4">
        <div>
          <h2 class="text-sm font-semibold text-stone-950">Cola e Historial de Campañas</h2>
          <p class="mt-0.5 text-xs text-stone-500">
            Las campañas activas se envían progresivamente cada día a las 08:00 (límite:{" "}
            {props.campaignsFeed?.dailyLimit ?? 285}/día).
          </p>
        </div>
        <div class="flex items-center gap-2">
          <button
            type="button"
            onClick={() => props.onRefresh()}
            disabled={props.loadingCampaigns}
            class="cursor-pointer rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-50"
          >
            Actualizar
          </button>
          <Show when={props.hasPendingCampaigns}>
            <button
              type="button"
              disabled={props.dispatchingBatch}
              onClick={() => props.onDispatchBatch()}
              class="cursor-pointer rounded-xl border border-[#56ab29]/40 bg-[#f2f9ee] px-3 py-1.5 text-xs font-semibold text-[#2d5717] hover:bg-[#e7f4e0] disabled:opacity-50"
            >
              {props.dispatchingBatch ? "Enviando lote..." : "Procesar lote de hoy ahora"}
            </button>
          </Show>
        </div>
      </div>

      <Show
        when={!props.loadingCampaigns || props.campaignsFeed !== null}
        fallback={<p class="py-6 text-center text-xs text-stone-500">Cargando campañas...</p>}
      >
        <Show
          when={(props.campaignsFeed?.campaigns.length ?? 0) > 0}
          fallback={
            <p class="py-6 text-center text-xs text-stone-500">
              Aún no se ha programado ninguna campaña de newsletter.
            </p>
          }
        >
          <div class="overflow-x-auto">
            <table class="min-w-full divide-y divide-stone-200 text-xs">
              <thead class="bg-stone-50 text-left text-[11px] font-semibold tracking-wide text-stone-500 uppercase">
                <tr>
                  <th class="px-3 py-2.5">Campaña</th>
                  <th class="px-3 py-2.5">Estado</th>
                  <th class="px-3 py-2.5">Progreso</th>
                  <th class="px-3 py-2.5">Inicio / Último lote</th>
                  <th class="px-3 py-2.5 text-right">Acción</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-stone-100">
                <For each={props.campaignsFeed?.campaigns ?? []}>
                  {(campaign) => (
                    <NewsletterCampaignRow
                      campaign={campaign}
                      cancellingId={props.cancellingId}
                      onCancel={(item) => props.onCancel(item)}
                    />
                  )}
                </For>
              </tbody>
            </table>
          </div>
        </Show>
      </Show>
    </section>
  );
}
