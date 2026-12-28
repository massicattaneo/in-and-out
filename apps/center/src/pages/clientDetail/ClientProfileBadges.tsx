import { assertNever, type DesktopClientDetail } from "@in-and-out/domain";
import { A } from "@solidjs/router";
import { Show } from "solid-js";
import { formatCompactSpanishDate } from "./clientDetailFormatting";

type ClientStats = NonNullable<DesktopClientDetail["stats"]>;

function resolveClientTierBadge(tier: ClientStats["tier"]) {
  switch (tier) {
    case "vip":
      return {
        label: "Clienta VIP",
        cls: "bg-stone-900 text-amber-300 border-stone-900",
      };
    case "frequent":
      return {
        label: "Frecuente",
        cls: "bg-[#f2f9ee] text-[#2d5717] border-[#56ab29]/30",
      };
    case "regular":
      return {
        label: "Habitual",
        cls: "bg-stone-100 text-stone-700 border-stone-200",
      };
    case "new":
      return {
        label: "Nueva",
        cls: "bg-sky-50 text-sky-700 border-sky-200",
      };
    case null:
      return null;
    default:
      return assertNever(tier, "ClientDetailPanel.tierMeta");
  }
}

function resolveAtRiskDisabledTooltip(params: {
  wantsNewsletter: boolean;
  emailBounced?: boolean;
}): string {
  if (params.emailBounced) {
    return "Email no válida — corrige el correo antes de escribir";
  }
  if (!params.wantsNewsletter) {
    return "Newsletter: No — esta clienta no desea recibir correos promocionales";
  }
  return "Clienta habitual que lleva más de 60 días sin venir";
}

export function RequestReviewBadge(props: {
  clientId: string;
  clientEmail: string;
  emailBounced?: boolean;
  reviewCenterId?: string | null;
  isWorker?: boolean;
}) {
  const canEmailReview = () =>
    !props.isWorker && !props.emailBounced && Boolean(props.clientEmail.trim());
  const reviewHref = () => {
    const template = props.reviewCenterId ? `googleReview:${props.reviewCenterId}` : "googleReview";
    return `/clientes/${encodeURIComponent(props.clientId)}/comunicaciones?template=${encodeURIComponent(template)}`;
  };
  const fallbackTooltip = () => {
    if (props.emailBounced) return "Email no válida — corrige el correo antes de escribir";
    if (!props.clientEmail.trim()) {
      return "Sin email registrado — puedes pedirle la valoración en el centro";
    }
    return "Cita reciente en las últimas 2 semanas sin valoración";
  };

  return (
    <Show
      when={canEmailReview()}
      fallback={
        <span
          title={fallbackTooltip()}
          class={`inline-flex items-center rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-800 ${
            props.emailBounced ? "cursor-not-allowed opacity-75" : ""
          }`}
        >
          Pedir valoración
        </span>
      }
    >
      <A
        href={reviewHref()}
        title="Redactar correo para pedir valoración"
        class="inline-flex items-center gap-1 rounded-full border border-sky-300 bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-900 transition hover:border-[#56ab29] hover:bg-[#f2f9ee] hover:text-[#36671b]"
      >
        <span>Pedir valoración</span>
        <span aria-hidden="true">↗</span>
      </A>
    </Show>
  );
}

export function ClientVisitStatsRow(props: {
  stats: ClientStats;
  clientId: string;
  clientEmail: string;
  wantsNewsletter: boolean;
  emailBounced?: boolean;
  canRequestReview?: boolean;
  reviewCenterId?: string | null;
  isWorker?: boolean;
}) {
  const tierMeta = () => resolveClientTierBadge(props.stats.tier);
  const canEmailAtRisk = () =>
    !props.isWorker &&
    props.wantsNewsletter &&
    !props.emailBounced &&
    Boolean(props.clientEmail.trim());
  const disabledTooltip = () =>
    resolveAtRiskDisabledTooltip({
      wantsNewsletter: props.wantsNewsletter,
      emailBounced: props.emailBounced,
    });

  return (
    <div class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-stone-100 pt-2 text-[11px] text-stone-600">
      <Show when={tierMeta()}>
        {(meta) => (
          <span
            class={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold ${meta().cls}`}
          >
            {meta().label}
          </span>
        )}
      </Show>
      <Show when={props.canRequestReview}>
        <RequestReviewBadge
          clientId={props.clientId}
          clientEmail={props.clientEmail}
          emailBounced={props.emailBounced}
          reviewCenterId={props.reviewCenterId}
          isWorker={props.isWorker}
        />
      </Show>
      <Show when={props.stats.atRisk}>
        <Show
          when={canEmailAtRisk()}
          fallback={
            <span
              title={disabledTooltip()}
              class={`inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800 ${
                !props.wantsNewsletter || props.emailBounced ? "cursor-not-allowed opacity-75" : ""
              }`}
            >
              Hace tiempo sin venir
            </span>
          }
        >
          <A
            href={`/clientes/${encodeURIComponent(props.clientId)}/comunicaciones?template=atRiskEmail`}
            title="Redactar correo de reactivación"
            class="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-900 transition hover:border-[#56ab29] hover:bg-[#f2f9ee] hover:text-[#36671b]"
          >
            <span>Hace tiempo sin venir</span>
            <span aria-hidden="true">↗</span>
          </A>
        </Show>
      </Show>
      <span>
        <strong class="font-medium text-stone-700">Visitas:</strong> {props.stats.visitsCountYear}{" "}
        año · {props.stats.visitsCount} total
      </span>
      <Show when={props.stats.avgDaysBetweenVisits !== null}>
        <span>
          <strong class="font-medium text-stone-700">Cadencia:</strong> cada{" "}
          {String(props.stats.avgDaysBetweenVisits).replace(".", ",")} días
        </span>
      </Show>
      <Show when={props.stats.firstVisited}>
        <span>
          <strong class="font-medium text-stone-700">Primera visita:</strong>{" "}
          {formatCompactSpanishDate(props.stats.firstVisited)}
        </span>
      </Show>
      <Show when={props.stats.favoriteCenterLabel}>
        <span>
          <strong class="font-medium text-stone-700">Centro habitual:</strong>{" "}
          {props.stats.favoriteCenterLabel}
        </span>
      </Show>
      <Show when={props.stats.favoriteWorkerName}>
        <span>
          <strong class="font-medium text-stone-700">Esteticista:</strong>{" "}
          {props.stats.favoriteWorkerName}
          <Show
            when={
              props.stats.lastWorkerName &&
              props.stats.lastWorkerName !== props.stats.favoriteWorkerName
            }
          >
            {" "}
            (última: {props.stats.lastWorkerName})
          </Show>
        </span>
      </Show>
      <Show when={props.stats.favoriteTreatmentTitle}>
        <span class="max-w-xs truncate" title={props.stats.favoriteTreatmentTitle ?? undefined}>
          <strong class="font-medium text-stone-700">Favorito:</strong>{" "}
          {props.stats.favoriteTreatmentTitle}
        </span>
      </Show>
    </div>
  );
}
