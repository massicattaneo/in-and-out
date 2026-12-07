import {
  DESKTOP_BUY_EXPIRATION_LABEL,
  DESKTOP_REACTIVATE_EXPIRED_CODE,
  type DesktopClientBonus,
  type DesktopClientBonusTreatmentItem,
} from "@in-and-out/domain";
import { createSignal, For, Show } from "solid-js";
import { PromptCodeDialog } from "./ClientActionDialogs";
import {
  formatCurrencyEur,
  formatLongSpanishDate,
  formatShortSpanishDate,
  getMadridDateTimeParts,
} from "./cashDateUtils";

function formatTimestampShort(timestampMs: number): string {
  if (!timestampMs) return "—";
  return formatShortSpanishDate(getMadridDateTimeParts(timestampMs).dateStr);
}

function formatTimestampLong(timestampMs: number): string {
  if (!timestampMs) return "—";
  return formatLongSpanishDate(getMadridDateTimeParts(timestampMs).dateStr);
}

export interface ClientBonusCardProps {
  bonus: DesktopClientBonus;
  expanded: boolean;
  mutedStyle?: boolean;
  onToggle: () => void;
  onUseSession: (bonus: DesktopClientBonus, item: DesktopClientBonusTreatmentItem) => void;
  onReactivateSession: (bonus: DesktopClientBonus, item: DesktopClientBonusTreatmentItem) => void;
  onUseCredit: (bonus: DesktopClientBonus) => void;
  onCompletePay: (bonus: DesktopClientBonus) => void;
  onDeleteWithCash: (bonus: DesktopClientBonus) => void;
}

/** Expandable accordion card for an active, finished, or expired client bonus. */
export function ClientBonusCard(props: ClientBonusCardProps) {
  const [reopened, setReopened] = createSignal(false);
  const [reopenPromptOpen, setReopenPromptOpen] = createSignal(false);
  const [reopenError, setReopenError] = createSignal<string | null>(null);

  const isLockedExpired = () => props.bonus.expired && !props.bonus.finished && !reopened();

  return (
    <div
      class={`overflow-hidden rounded-xl border shadow-xs ${
        props.mutedStyle ? "border-stone-300 bg-stone-200/80" : "border-stone-200/80 bg-white"
      }`}
    >
      <button
        type="button"
        aria-expanded={props.expanded}
        onClick={() => props.onToggle()}
        class="flex w-full cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5 text-left transition hover:bg-black/[0.03]"
      >
        <span class="min-w-0 flex-1 truncate text-sm font-medium text-stone-800">
          {props.bonus.title}
        </span>
        <div class="flex shrink-0 items-center gap-3">
          <span class="text-xs text-stone-500 tabular-nums">
            {formatTimestampShort(props.bonus.created)}
          </span>
          <span
            class={`text-xs text-stone-500 transition-transform ${
              props.expanded ? "rotate-180" : ""
            }`}
            aria-hidden="true"
          >
            ▾
          </span>
        </div>
      </button>

      <Show when={props.expanded}>
        <div class="border-t border-stone-200/80 bg-white px-3.5 py-3 text-xs">
          <Show
            when={!isLockedExpired()}
            fallback={
              <div class="space-y-2 py-1">
                <p class="font-semibold text-rose-600 uppercase">
                  ESTA COMPRA ES MÁS ANTIGUA DE {DESKTOP_BUY_EXPIRATION_LABEL.toUpperCase()}
                </p>
                <p class="text-stone-700">COMPRADO: {formatTimestampLong(props.bonus.created)}</p>
                <button
                  type="button"
                  onClick={() => {
                    setReopenError(null);
                    setReopenPromptOpen(true);
                  }}
                  class="cursor-pointer rounded-lg bg-[#56ab29] px-3.5 py-1.5 text-xs font-semibold text-white uppercase hover:bg-[#499322]"
                >
                  REACTIVAR
                </button>
              </div>
            }
          >
            <Show
              when={!props.bonus.isCreditBonus}
              fallback={
                <div>
                  <table class="w-full border-collapse text-xs">
                    <tbody>
                      <tr class="border-b border-stone-100">
                        <td class="py-1.5 text-stone-600">
                          {formatTimestampLong(props.bonus.created)}
                        </td>
                        <td class="py-1.5 font-medium text-stone-800">comprado</td>
                        <td class="py-1.5 text-right font-semibold text-stone-900 tabular-nums">
                          {formatCurrencyEur(props.bonus.credit)}
                        </td>
                      </tr>
                      <For each={props.bonus.creditTransactions}>
                        {(tx) => (
                          <tr class="border-b border-stone-100 bg-stone-100/80">
                            <td class="py-1.5 text-stone-600">{formatTimestampLong(tx.created)}</td>
                            <td class="py-1.5 text-stone-800">{tx.note}</td>
                            <td class="py-1.5 text-right font-medium text-stone-900 tabular-nums">
                              {formatCurrencyEur(tx.amount)}
                            </td>
                          </tr>
                        )}
                      </For>
                      <tr>
                        <td class="pt-2" />
                        <td class="pt-2 font-semibold text-stone-700">restante</td>
                        <td class="pt-2 text-right font-semibold text-stone-900 tabular-nums">
                          {formatCurrencyEur(props.bonus.remainingCredit)}
                        </td>
                      </tr>
                    </tbody>
                  </table>

                  <div class="mt-3 flex flex-wrap items-center gap-2 border-t border-stone-100 pt-2.5">
                    <button
                      type="button"
                      disabled={props.bonus.finished}
                      onClick={() => props.onUseCredit(props.bonus)}
                      class="cursor-pointer rounded-lg bg-[#56ab29] px-3 py-1.5 text-xs font-semibold text-white uppercase transition hover:bg-[#499322] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      UTILIZAR BONO
                    </button>
                    <Show when={props.bonus.canDeleteWithCash}>
                      <button
                        type="button"
                        onClick={() => props.onDeleteWithCash(props.bonus)}
                        class="cursor-pointer rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white uppercase transition hover:bg-rose-700"
                      >
                        ELIMINAR BONO Y CAJA
                      </button>
                    </Show>
                  </div>
                </div>
              }
            >
              <div>
                <div class="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div class="space-y-0.5 text-xs text-stone-700">
                    <div>
                      <span class="font-semibold">VALOR:</span>{" "}
                      <span class="tabular-nums">{formatCurrencyEur(props.bonus.price)}</span>
                    </div>
                    <div>
                      <span class="font-semibold">PAGADO:</span>{" "}
                      <span class="tabular-nums">{formatCurrencyEur(props.bonus.payed)}</span>
                    </div>
                  </div>

                  <div class="flex flex-wrap items-center gap-2">
                    <Show when={props.bonus.canDeleteWithCash}>
                      <button
                        type="button"
                        onClick={() => props.onDeleteWithCash(props.bonus)}
                        class="cursor-pointer rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white uppercase hover:bg-rose-700"
                      >
                        ELIMINAR BONO Y CAJA
                      </button>
                    </Show>
                    <Show when={props.bonus.remainingAmountToPay > 0}>
                      <button
                        type="button"
                        onClick={() => props.onCompletePay(props.bonus)}
                        class="cursor-pointer rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white uppercase hover:bg-amber-700"
                      >
                        TERMINAR DE PAGAR
                      </button>
                    </Show>
                  </div>
                </div>

                <div class="space-y-1">
                  <For each={props.bonus.treatments}>
                    {(item) => (
                      <div
                        class={`flex items-center gap-2 rounded-md px-2 py-1.5 transition ${
                          item.unpaid ? "bg-rose-100/80 hover:bg-rose-200/70" : "hover:bg-stone-100"
                        }`}
                      >
                        <Show
                          when={item.used}
                          fallback={
                            <button
                              type="button"
                              aria-label={`Utilizar sesión ${item.title}`}
                              onClick={() => props.onUseSession(props.bonus, item)}
                              class="flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-full bg-stone-400 text-white transition hover:bg-[#56ab29]"
                            >
                              <span aria-hidden="true" class="text-[11px] leading-none">
                                ○
                              </span>
                            </button>
                          }
                        >
                          <button
                            type="button"
                            aria-label={`Reactivar sesión ${item.title}`}
                            disabled={props.bonus.finished}
                            onClick={() => props.onReactivateSession(props.bonus, item)}
                            class="flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#56ab29] text-white transition hover:bg-[#499322] disabled:cursor-default disabled:opacity-75"
                          >
                            <span aria-hidden="true" class="text-[11px] leading-none font-bold">
                              ✓
                            </span>
                          </button>
                        </Show>

                        <span class="min-w-0 flex-1 text-sm text-stone-900">
                          {item.title}
                          <Show when={item.unpaid}>
                            <span class="ml-1 text-xs text-stone-600">- No pagado</span>
                          </Show>
                        </span>

                        <Show when={item.used && item.usedAt}>
                          <span class="shrink-0 text-xs text-stone-500">
                            {formatTimestampLong(item.usedAt!)}
                            <Show when={item.centerId}> [{item.centerId}]</Show>
                          </span>
                        </Show>
                      </div>
                    )}
                  </For>
                </div>
              </div>
            </Show>
          </Show>
        </div>
      </Show>

      <PromptCodeDialog
        open={reopenPromptOpen()}
        title="Reactivar compra caducada"
        message="Por favor ingresa el código para verlo:"
        error={reopenError()}
        onClose={() => setReopenPromptOpen(false)}
        onSubmit={(code) => {
          if (code === DESKTOP_REACTIVATE_EXPIRED_CODE) {
            setReopened(true);
            setReopenPromptOpen(false);
          } else {
            setReopenError("Código incorrecto.");
          }
        }}
      />
    </div>
  );
}
