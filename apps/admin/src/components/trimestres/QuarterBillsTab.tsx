import type { AdminApiClient } from "@in-and-out/api-client";
import { Show } from "solid-js";
import { createQuarterBillsState } from "./quarterBills/createQuarterBillsState";
import { Modelo303BreakdownCard } from "./quarterBills/Modelo303BreakdownCard";
import { QuarterBillEmissionActions } from "./quarterBills/QuarterBillEmissionActions";
import { QuarterBillsSummaryCards } from "./quarterBills/QuarterBillsSummaryCards";
import { QuarterCentersBreakdownTable } from "./quarterBills/QuarterCentersBreakdownTable";
import { QuarterExemptExpensesCard } from "./quarterBills/QuarterExemptExpensesCard";
import { QuarterRelatedEntriesBanner } from "./quarterBills/QuarterRelatedEntriesBanner";

export interface QuarterBillsTabProps {
  adminClient: AdminApiClient;
  apiBaseUrl: string;
  fromMs: number;
  toMs: number;
  quarterKey?: string;
  periodLabel: string;
  canEmit: boolean;
  refreshNonce: number;
  onBillsUpdated: () => void;
}

export function QuarterBillsTab(props: QuarterBillsTabProps) {
  const state = createQuarterBillsState(props);

  return (
    <div class="space-y-3">
      <Show when={state.error()}>
        {(msg) => (
          <p
            role="alert"
            class="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
          >
            {msg()}
          </p>
        )}
      </Show>

      <Show when={state.statusMessage()}>
        {(msg) => (
          <p
            role="status"
            class="rounded-xl border border-[#56ab29]/30 bg-[#56ab29]/10 px-3 py-2 text-xs font-medium text-[#3d7c1c]"
          >
            {msg()}
          </p>
        )}
      </Show>

      <Show
        when={!state.loading() && state.preview()}
        fallback={
          <div class="py-10 text-center text-xs text-stone-400">
            Calculando liquidación Modelo 303 e IVA...
          </div>
        }
      >
        {(quarterPreview) => (
          <>
            <QuarterBillsSummaryCards
              preemittedCount={quarterPreview().preemittedCount}
              toEmitCount={quarterPreview().toEmitCount}
              vatSummary={quarterPreview().vatSummary}
            />

            <Show when={!quarterPreview().canPreview}>
              <QuarterRelatedEntriesBanner
                relatedToUpdateCount={quarterPreview().relatedToUpdateCount}
                canEmit={props.canEmit}
                busyAction={state.busyAction()}
                onGenerateRelated={() =>
                  void state.generateBills(quarterPreview().relatedToUpdateIds, "related")
                }
              />
            </Show>

            <Show when={quarterPreview().canPreview}>
              <QuarterCentersBreakdownTable
                centersBreakdown={quarterPreview().centersBreakdown}
                totals={quarterPreview().totals}
              />

              <Modelo303BreakdownCard
                vatSummary={quarterPreview().vatSummary}
                quarterKey={props.quarterKey}
                carryOverInput={state.carryOverInput()}
                isBusy={state.busyAction() !== null}
                onCarryOverInput={state.setCarryOverInput}
                onSaveCarryOver={() => void state.saveCarryOver()}
              />

              <QuarterExemptExpensesCard
                expensesByType={quarterPreview().expensesByType}
                vatSummary={quarterPreview().vatSummary}
              />

              <QuarterBillEmissionActions
                toEmitCount={quarterPreview().toEmitCount}
                emittedBillsCount={quarterPreview().allBillNumbers.length}
                canEmit={props.canEmit}
                busyAction={state.busyAction()}
                confirmEmitOpen={state.confirmEmitOpen()}
                onOpenConfirmEmit={() => state.setConfirmEmitOpen(true)}
                onCloseConfirmEmit={() => state.setConfirmEmitOpen(false)}
                onConfirmEmit={() => void state.generateBills(quarterPreview().toEmitIds, "emit")}
                onDownloadPdf={() => void state.downloadBillsPdf()}
              />
            </Show>
          </>
        )}
      </Show>
    </div>
  );
}
