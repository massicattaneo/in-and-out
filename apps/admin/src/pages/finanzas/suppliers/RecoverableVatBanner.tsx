import { estimateRecoverableVatFromGross } from "@in-and-out/domain";
import { Show } from "solid-js";
import { formatEuro } from "../../../components/trimestres/quarterUtils";

export interface RecoverableVatBannerProps {
  pendingSuppliersCount: number;
  pendingPaymentsCount: number;
  totalMissingEur: number;
  onRequestAllPending: () => void;
}

export function RecoverableVatBanner(props: RecoverableVatBannerProps) {
  const recoverableVatEur = () => estimateRecoverableVatFromGross(props.totalMissingEur, 21);

  return (
    <Show when={props.totalMissingEur > 0 && recoverableVatEur() > 0}>
      <div class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-gradient-to-r from-emerald-50 via-white to-lime-50/70 px-4 py-3 shadow-2xs">
        <div class="min-w-0 space-y-0.5">
          <div class="flex flex-wrap items-center gap-2">
            <span class="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold tracking-wide text-emerald-800 uppercase">
              Ahorro IVA estimado (21%)
            </span>
            <span class="text-base font-extrabold text-emerald-900 tabular-nums">
              ~{formatEuro(recoverableVatEur())}
            </span>
            <span class="text-xs font-medium text-stone-600 tabular-nums">
              en {formatEuro(props.totalMissingEur)} sin factura
            </span>
          </div>
          <p class="text-[11px] text-stone-600">
            Recuperando las facturas pendientes de{" "}
            <strong class="text-stone-800">
              {props.pendingSuppliersCount}{" "}
              {props.pendingSuppliersCount === 1 ? "proveedor" : "proveedores"}
            </strong>{" "}
            ({props.pendingPaymentsCount}{" "}
            {props.pendingPaymentsCount === 1 ? "pago" : "pagos"}) podrías deducir hasta{" "}
            <strong class="text-emerald-800">{formatEuro(recoverableVatEur())}</strong> de IVA en el
            Modelo 303{" "}
            <span class="text-stone-400">
              (estimación al tipo general del 21%; puede variar en facturas exentas o al 10%/4%).
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={() => props.onRequestAllPending()}
          class="shrink-0 cursor-pointer rounded-xl bg-[#56ab29] px-3.5 py-2 text-xs font-bold text-white shadow-2xs transition hover:bg-[#499322]"
        >
          Pedir facturas ({props.pendingSuppliersCount})
        </button>
      </div>
    </Show>
  );
}
