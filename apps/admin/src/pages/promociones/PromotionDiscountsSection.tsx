import { formatEur, type AdminPromotionTargetOption } from "@in-and-out/domain";
import { For, Show } from "solid-js";
import type { PromotionDiscountRule, PromotionOperator } from "./createPromocionesState";

export interface PromotionDiscountsSectionProps {
  operator: PromotionOperator;
  onOperatorChange: (operator: PromotionOperator) => void;
  targetSearch: string;
  onTargetSearchChange: (value: string) => void;
  filteredTargetOptions: AdminPromotionTargetOption[];
  targets: AdminPromotionTargetOption[];
  discounts: PromotionDiscountRule[];
  estimatedTotal: number;
  onAddTarget: (id: string) => void;
  onUpdateMultiplier: (id: string, percentValue: number) => void;
  onUpdateQty: (id: string, delta: number) => void;
  onRemoveDiscount: (id: string) => void;
}

interface DiscountRuleRowProps {
  rule: PromotionDiscountRule;
  target: AdminPromotionTargetOption | undefined;
  onUpdateMultiplier: (id: string, percentValue: number) => void;
  onUpdateQty: (id: string, delta: number) => void;
  onRemove: (id: string) => void;
}

function DiscountRuleRow(props: DiscountRuleRowProps) {
  return (
    <div class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200 bg-stone-50/60 px-3 py-2">
      <div class="min-w-0 flex-1 text-xs">
        <span class="font-semibold text-stone-900">{props.target?.label ?? props.rule.id}</span>
        <Show when={props.target}>
          {(target) => (
            <span class="ml-1.5 text-[11px] text-stone-500">
              ({formatEur(target().price * props.rule.multiplier)} / ud.)
            </span>
          )}
        </Show>
      </div>
      <div class="flex items-center gap-2">
        <label class="inline-flex items-center gap-1 text-xs text-stone-600">
          <span>%</span>
          <input
            aria-label={`Porcentaje para ${props.target?.label ?? props.rule.id}`}
            type="number"
            min="0"
            max="1000"
            step="1"
            value={Math.round(props.rule.multiplier * 100)}
            onInput={(e) => props.onUpdateMultiplier(props.rule.id, Number(e.currentTarget.value))}
            class="w-16 rounded-lg border border-stone-300 bg-white px-2 py-1 text-right text-xs font-semibold"
          />
        </label>
        <div class="inline-flex items-center rounded-lg border border-stone-300 bg-white">
          <button
            type="button"
            onClick={() => props.onUpdateQty(props.rule.id, -1)}
            class="cursor-pointer px-2 py-0.5 text-xs font-bold hover:bg-stone-100"
          >
            −
          </button>
          <span class="min-w-7 text-center text-xs font-semibold">{props.rule.quantity}x</span>
          <button
            type="button"
            onClick={() => props.onUpdateQty(props.rule.id, 1)}
            class="cursor-pointer px-2 py-0.5 text-xs font-bold hover:bg-stone-100"
          >
            +
          </button>
        </div>
        <button
          type="button"
          onClick={() => props.onRemove(props.rule.id)}
          class="cursor-pointer rounded-lg border border-stone-200 bg-white px-2 py-0.5 text-xs text-rose-700 hover:bg-rose-50"
        >
          Quitar
        </button>
      </div>
    </div>
  );
}

export function PromotionDiscountsSection(props: PromotionDiscountsSectionProps) {
  return (
    <section class="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 class="text-sm font-semibold text-stone-900">Descuentos e ítems incluidos</h3>
          <p class="text-xs text-stone-500">
            El porcentaje indica el precio final a cobrar (ej. 80% = 20% de descuento).
          </p>
        </div>
        <div class="flex items-center gap-2">
          <label for="promo-operator" class="text-xs font-semibold text-stone-600 uppercase">
            Operador:
          </label>
          <select
            id="promo-operator"
            value={props.operator}
            onChange={(e) => props.onOperatorChange(e.currentTarget.value === "or" ? "or" : "and")}
            class="rounded-lg border border-stone-300 bg-stone-50 px-2.5 py-1 text-xs font-semibold uppercase"
          >
            <option value="and">AND (pack combinado)</option>
            <option value="or">OR (individual)</option>
          </select>
        </div>
      </div>

      <div class="mt-3">
        <input
          type="text"
          value={props.targetSearch}
          onInput={(e) => props.onTargetSearchChange(e.currentTarget.value)}
          placeholder="Buscar tratamiento, producto o bono..."
          class="w-full rounded-xl border border-stone-300 bg-stone-50/50 px-3 py-2 text-xs text-stone-900 placeholder:text-stone-400 focus:border-[#56ab29] focus:bg-white focus:outline-none"
        />
        <Show when={props.targetSearch.trim().length > 0}>
          <div class="mt-1.5 max-h-44 overflow-y-auto rounded-xl border border-stone-200 bg-white shadow-sm">
            <For each={props.filteredTargetOptions}>
              {(target) => (
                <button
                  type="button"
                  onClick={() => props.onAddTarget(target.id)}
                  class="flex w-full cursor-pointer items-center justify-between px-3 py-2 text-left text-xs hover:bg-[#f2f9ee]"
                >
                  <span>
                    <span class="mr-1.5 rounded bg-stone-100 px-1.5 py-0.5 text-[10px] font-semibold text-stone-600">
                      {target.groupLabel}
                    </span>
                    {target.label}
                  </span>
                  <span class="font-semibold text-stone-600">{formatEur(target.price)}</span>
                </button>
              )}
            </For>
          </div>
        </Show>
      </div>

      <Show when={props.operator === "and" && props.discounts.length > 0}>
        <div class="mt-3 flex justify-end text-xs font-semibold text-stone-700">
          Precio total estimado:{" "}
          <span class="ml-1 text-[#36671b]">{formatEur(props.estimatedTotal)}</span>
        </div>
      </Show>

      <div class="mt-3 space-y-2">
        <Show
          when={props.discounts.length > 0}
          fallback={<p class="text-xs text-stone-400">Sin ítems añadidos a esta promoción.</p>}
        >
          <For each={props.discounts}>
            {(rule) => (
              <DiscountRuleRow
                rule={rule}
                target={props.targets.find((candidate) => candidate.id === rule.id)}
                onUpdateMultiplier={props.onUpdateMultiplier}
                onUpdateQty={props.onUpdateQty}
                onRemove={props.onRemoveDiscount}
              />
            )}
          </For>
        </Show>
      </div>
    </section>
  );
}
