import type { AdminQuarterPreviewResponse } from "@in-and-out/domain";
import { formatEuro } from "../quarterUtils";

export interface QuarterBillsSummaryCardsProps {
  preemittedCount: number;
  toEmitCount: number;
  vatSummary: AdminQuarterPreviewResponse["vatSummary"];
}

export function QuarterBillsSummaryCards(props: QuarterBillsSummaryCardsProps) {
  return (
    <div class="grid grid-cols-3 gap-2">
      <div class="rounded-xl border border-stone-200 bg-stone-50/70 p-2.5">
        <p class="text-[11px] font-medium text-stone-500">Emitidas</p>
        <p class="mt-0.5 text-base font-bold text-stone-900 tabular-nums">
          {props.preemittedCount}
        </p>
      </div>
      <div class="rounded-xl border border-stone-200 bg-stone-50/70 p-2.5">
        <p class="text-[11px] font-medium text-stone-500">Por emitir</p>
        <p class="mt-0.5 text-base font-bold text-stone-900 tabular-nums">{props.toEmitCount}</p>
      </div>
      <div
        class={`rounded-xl border p-2.5 ${
          props.vatSummary.isCredit
            ? "border-sky-200 bg-sky-50/80"
            : "border-[#56ab29]/30 bg-[#56ab29]/10"
        }`}
      >
        <p
          class={`text-[11px] font-medium ${
            props.vatSummary.isCredit ? "text-sky-800" : "text-[#3d7c1c]"
          }`}
        >
          {props.vatSummary.isCredit ? "IVA a compensar" : "IVA a ingresar"}
        </p>
        <p class="mt-0.5 text-base font-bold text-stone-900 tabular-nums">
          {formatEuro(Math.abs(props.vatSummary.netVatPayableEur))}
        </p>
      </div>
    </div>
  );
}
