import { formatEur, roundCurrency, type AdminPromotionTargetOption } from "@in-and-out/domain";
import { createEffect, createSignal, For, Index, Show, untrack } from "solid-js";
import type {
  EstimatedPromotionDiscount,
  PromotionDiscountRule,
  PromotionOperator,
} from "./createPromocionesState";
import { computeDiscountedUnitPrice, computeDiscountPercent } from "./promotionDraft";

export interface PromotionDiscountsSectionProps {
  operator: PromotionOperator;
  onOperatorChange: (operator: PromotionOperator) => void;
  targetSearch: string;
  onTargetSearchChange: (value: string) => void;
  filteredTargetOptions: AdminPromotionTargetOption[];
  targets: AdminPromotionTargetOption[];
  discounts: PromotionDiscountRule[];
  estimatedDiscount: EstimatedPromotionDiscount;
  onAddTarget: (id: string) => void;
  onUpdateMultiplier: (id: string, percentValue: number) => void;
  onUpdatePrice: (id: string, discountedPrice: number, basePrice: number) => void;
  onUpdateQty: (id: string, delta: number) => void;
  onRemoveDiscount: (id: string) => void;
}

interface DiscountRuleRowProps {
  rule: PromotionDiscountRule;
  target: AdminPromotionTargetOption | undefined;
  onUpdateMultiplier: (id: string, percentValue: number) => void;
  onUpdatePrice: (id: string, discountedPrice: number, basePrice: number) => void;
  onUpdateQty: (id: string, delta: number) => void;
  onRemove: (id: string) => void;
}

function formatEditablePrice(price: number | null): string {
  if (price === null || !Number.isFinite(price)) return "";
  return String(roundCurrency(price));
}

function DiscountPriceInput(props: {
  ruleId: string;
  label: string;
  basePrice: number;
  multiplier: number;
  onUpdatePrice: (id: string, discountedPrice: number, basePrice: number) => void;
}) {
  const unitPrice = () => computeDiscountedUnitPrice(props.basePrice, props.multiplier);
  const [inputValue, setInputValue] = createSignal(formatEditablePrice(unitPrice()));
  let prevRuleId: string | undefined;

  createEffect(() => {
    const ruleId = props.ruleId;
    const nextPrice = unitPrice();
    const currentText = untrack(inputValue).trim();
    const parsed = Number.parseFloat(currentText);
    const idChanged = prevRuleId !== undefined && ruleId !== prevRuleId;
    prevRuleId = ruleId;
    if (
      idChanged ||
      currentText === "" ||
      !Number.isFinite(parsed) ||
      roundCurrency(parsed) !== nextPrice
    ) {
      setInputValue(formatEditablePrice(nextPrice));
    }
  });

  const handleInput = (raw: string) => {
    setInputValue(raw);
    const trimmed = raw.trim();
    if (!trimmed) return;
    const parsed = Number.parseFloat(trimmed);
    if (!Number.isFinite(parsed) || parsed < 0) return;
    props.onUpdatePrice(props.ruleId, parsed, props.basePrice);
  };

  const handleBlur = () => {
    setInputValue(formatEditablePrice(unitPrice()));
  };

  return (
    <label class="inline-flex items-center gap-1 text-xs text-stone-600">
      <input
        aria-label={`Precio promocional (€) para ${props.label}`}
        type="number"
        min="0"
        max={roundCurrency(props.basePrice * 10)}
        step="1"
        value={inputValue()}
        onInput={(e) => handleInput(e.currentTarget.value)}
        onBlur={handleBlur}
        class="w-20 rounded-lg border border-stone-300 bg-white px-2 py-1 text-right text-xs font-semibold tabular-nums"
      />
      <span>€</span>
    </label>
  );
}

function DiscountRuleRow(props: DiscountRuleRowProps) {
  const discountPercent = () => computeDiscountPercent(props.rule.multiplier);
  const hasPricedTarget = () => Boolean(props.target && props.target.price > 0);

  return (
    <div class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200 bg-stone-50/60 px-3 py-2">
      <div class="min-w-0 flex-1 text-xs">
        <span class="font-semibold text-stone-900">{props.target?.label ?? props.rule.id}</span>
        <Show when={props.target}>
          {(target) => (
            <span class="ml-1.5 text-[11px] text-stone-500">
              (PVP {formatEur(target().price)}
              <Show when={discountPercent() > 0}>
                <span class="font-semibold text-[#36671b]"> · −{discountPercent()}%</span>
              </Show>
              )
            </span>
          )}
        </Show>
      </div>
      <div class="flex items-center gap-2">
        <Show
          when={hasPricedTarget() ? props.target : undefined}
          fallback={
            <label class="inline-flex items-center gap-1 text-xs text-stone-600">
              <span>%</span>
              <input
                aria-label={`Porcentaje para ${props.target?.label ?? props.rule.id}`}
                type="number"
                min="0"
                max="1000"
                step="1"
                value={Math.round(props.rule.multiplier * 100)}
                onInput={(e) =>
                  props.onUpdateMultiplier(props.rule.id, Number(e.currentTarget.value))
                }
                class="w-16 rounded-lg border border-stone-300 bg-white px-2 py-1 text-right text-xs font-semibold"
              />
            </label>
          }
        >
          {(target) => (
            <DiscountPriceInput
              ruleId={props.rule.id}
              label={target().label}
              basePrice={target().price}
              multiplier={props.rule.multiplier}
              onUpdatePrice={props.onUpdatePrice}
            />
          )}
        </Show>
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
            Indica el precio final promocional por unidad (el descuento se calcula automáticamente).
          </p>
        </div>
        <div class="flex items-center gap-2">
          <label for="promo-operator" class="text-xs font-semibold text-stone-600">
            Tipo de promo:
          </label>
          <select
            id="promo-operator"
            value={props.operator}
            onChange={(e) => props.onOperatorChange(e.currentTarget.value === "or" ? "or" : "and")}
            class="rounded-lg border border-stone-300 bg-stone-50 px-2.5 py-1 text-xs font-semibold text-stone-800"
          >
            <option value="and">Pack combinado (todos juntos)</option>
            <option value="or">Por separado (cada ítem)</option>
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
          Descuento estimado:{" "}
          <span class="ml-1 text-[#36671b]">
            {formatEur(props.estimatedDiscount.amountEur)} ({props.estimatedDiscount.percent}%)
          </span>
        </div>
      </Show>

      <div class="mt-3 space-y-2">
        <Show
          when={props.discounts.length > 0}
          fallback={<p class="text-xs text-stone-400">Sin ítems añadidos a esta promoción.</p>}
        >
          <Index each={props.discounts}>
            {(rule) => (
              <DiscountRuleRow
                rule={rule()}
                target={props.targets.find((candidate) => candidate.id === rule().id)}
                onUpdateMultiplier={props.onUpdateMultiplier}
                onUpdatePrice={props.onUpdatePrice}
                onUpdateQty={props.onUpdateQty}
                onRemove={props.onRemoveDiscount}
              />
            )}
          </Index>
        </Show>
      </div>
    </section>
  );
}
