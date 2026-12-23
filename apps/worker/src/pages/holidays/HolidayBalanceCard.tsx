import type { WorkerHolidayCategory, WorkerHolidaysOutput } from "@in-and-out/domain";
import { createMemo, For, Show } from "solid-js";
import { formatDaysValue, formatSpanishShortDate } from "../../utils/format";

export interface HolidayBalanceCardProps {
  year: number;
  balance: WorkerHolidaysOutput["balance"];
  ledgerEntries: WorkerHolidaysOutput["ledgerEntries"];
  showLedger: boolean;
  onToggleLedger: () => void;
}

const CATEGORY_LABELS: Record<WorkerHolidayCategory, string> = {
  annual: "Cuota anual",
  carryover: "Remanente",
  extra: "Días extra",
  adjustment: "Ajuste",
};

interface HolidayLedgerSectionProps {
  year: number;
  ledgerEntries: WorkerHolidaysOutput["ledgerEntries"];
  showLedger: boolean;
  onToggleLedger: () => void;
}

function HolidayLedgerSection(props: HolidayLedgerSectionProps) {
  return (
    <div class="mt-3 border-t border-stone-100 pt-3">
      <button
        type="button"
        aria-expanded={props.showLedger}
        onClick={() => props.onToggleLedger()}
        class="flex min-h-[40px] w-full cursor-pointer items-center justify-between rounded-xl px-2 py-1.5 text-xs font-semibold text-stone-600 transition hover:bg-stone-50 hover:text-stone-900"
      >
        <span>Movimientos de saldo ({props.ledgerEntries.length})</span>
        <span aria-hidden="true" class="text-stone-400">
          {props.showLedger ? "▲" : "▼"}
        </span>
      </button>

      <Show when={props.showLedger}>
        <div class="mt-2 space-y-2">
          <Show
            when={props.ledgerEntries.length > 0}
            fallback={
              <p class="py-3 text-center text-xs text-stone-500">
                No hay movimientos registrados para {props.year}.
              </p>
            }
          >
            <For each={props.ledgerEntries}>
              {(entry) => (
                <div class="rounded-2xl border border-stone-100 bg-stone-50/70 px-3 py-2.5">
                  <div class="flex items-start justify-between gap-2">
                    <div class="min-w-0">
                      <div class="text-xs font-semibold text-stone-900">{entry.description}</div>
                      <div class="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-stone-500">
                        <span>{CATEGORY_LABELS[entry.category]}</span>
                        <Show when={entry.expiresAt}>
                          {(exp) => (
                            <span class="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                              Caduca {formatSpanishShortDate(exp())}
                            </span>
                          )}
                        </Show>
                      </div>
                    </div>
                    <div class="shrink-0 text-right">
                      <div
                        class={`text-sm font-bold ${
                          entry.days >= 0 ? "text-[#36671b]" : "text-rose-700"
                        }`}
                      >
                        {entry.days >= 0 ? "+" : ""}
                        {formatDaysValue(entry.days)} d
                      </div>
                      <Show when={entry.days > 0}>
                        <div class="text-[10px] text-stone-500">
                          Quedan {formatDaysValue(entry.remainingDays)} d
                        </div>
                      </Show>
                    </div>
                  </div>
                </div>
              )}
            </For>
          </Show>
        </div>
      </Show>
    </div>
  );
}

export function HolidayBalanceCard(props: HolidayBalanceCardProps) {
  const nextExpiryLabel = createMemo(() => {
    const balance = props.balance;
    if (!balance.nextExpiryDate || balance.expiringSoonDays <= 0) return null;
    return {
      days: balance.expiringSoonDays,
      date: formatSpanishShortDate(balance.nextExpiryDate),
    };
  });

  return (
    <div class="rounded-3xl border border-stone-200/80 bg-white p-4 shadow-2xs">
      <div class="grid grid-cols-2 gap-2.5">
        <div class="rounded-2xl border border-[#d3edc4] bg-[#f5faf2] p-3">
          <div class="text-[11px] font-semibold text-[#36671b]/80">Disponibles</div>
          <div class="mt-1 text-2xl leading-none font-bold text-[#36671b]">
            {formatDaysValue(props.balance.availableDays)}
          </div>
        </div>
        <div class="rounded-2xl border border-stone-200/80 bg-stone-50 p-3">
          <div class="text-[11px] font-semibold text-stone-500">Pendientes</div>
          <div
            class={`mt-1 text-2xl leading-none font-bold ${
              props.balance.pendingDays > 0 ? "text-amber-600" : "text-stone-800"
            }`}
          >
            {formatDaysValue(props.balance.pendingDays)}
          </div>
        </div>
        <div class="rounded-2xl border border-stone-200/80 bg-stone-50 p-3">
          <div class="text-[11px] font-semibold text-stone-500">Disfrutados</div>
          <div class="mt-1 text-2xl leading-none font-bold text-stone-800">
            {formatDaysValue(props.balance.usedDays)}
          </div>
        </div>
        <div class="rounded-2xl border border-stone-200/80 bg-stone-50 p-3">
          <div class="text-[11px] font-semibold text-stone-500">Asignados</div>
          <div class="mt-1 text-2xl leading-none font-bold text-stone-800">
            {formatDaysValue(props.balance.allocatedDays)}
          </div>
        </div>
      </div>

      <Show when={nextExpiryLabel()}>
        {(exp) => (
          <div class="mt-3 flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-900">
            <span aria-hidden="true">⏳</span>
            <span>
              <strong>{formatDaysValue(exp().days)} días</strong> caducan el{" "}
              <strong>{exp().date}</strong>. Se consumirán automáticamente primero.
            </span>
          </div>
        )}
      </Show>

      <HolidayLedgerSection
        year={props.year}
        ledgerEntries={props.ledgerEntries}
        showLedger={props.showLedger}
        onToggleLedger={props.onToggleLedger}
      />
    </div>
  );
}
