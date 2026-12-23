import type { AdminStatisticsPaymentMixItem } from "@in-and-out/domain";
import { createMemo, For } from "solid-js";
import { formatCompactEur, formatEurWhole, formatInt, formatPct } from "../statsFormatters";

interface PaymentMixCardProps {
  paymentMix: AdminStatisticsPaymentMixItem[];
  totalRevenueEur: number;
}

interface PaymentDonutSegment extends AdminStatisticsPaymentMixItem {
  color: string;
  dashArray: string;
  dashOffset: number;
}

const PAYMENT_COLORS: Record<"tarjeta" | "efectivo" | "online", string> = {
  tarjeta: "#56ab29",
  efectivo: "#111111",
  online: "#0ea5e9",
};

const DONUT_RADIUS = 58;
const DONUT_CIRCUMFERENCE = 2 * Math.PI * DONUT_RADIUS;

function buildPaymentDonutSegments(items: AdminStatisticsPaymentMixItem[]): PaymentDonutSegment[] {
  const total = items.reduce((sum, item) => sum + item.amountEur, 0);
  let offset = 0;
  return items.map((item) => {
    const ratio = total > 0 ? item.amountEur / total : 0;
    const dash = ratio * DONUT_CIRCUMFERENCE;
    const segment: PaymentDonutSegment = {
      ...item,
      color: PAYMENT_COLORS[item.method],
      dashArray: `${dash} ${DONUT_CIRCUMFERENCE - dash}`,
      dashOffset: -offset,
    };
    offset += dash;
    return segment;
  });
}

export function PaymentMixCard(props: PaymentMixCardProps) {
  const donutSegments = createMemo(() => buildPaymentDonutSegments(props.paymentMix));

  return (
    <section class="rounded-2xl border border-stone-200/90 bg-white p-5 shadow-2xs lg:col-span-5">
      <h3 class="text-sm font-semibold text-stone-950">Mix de Métodos de Pago</h3>
      <p class="mt-0.5 text-xs text-stone-500">Distribución de cobros en caja y tienda online.</p>

      <div class="mt-4 flex flex-col items-center gap-5 sm:flex-row">
        <div class="relative h-36 w-36 shrink-0">
          <svg viewBox="0 0 140 140" class="h-full w-full -rotate-90">
            <circle
              cx="70"
              cy="70"
              r={DONUT_RADIUS}
              fill="none"
              stroke="#f5f5f4"
              stroke-width="16"
            />
            <For each={donutSegments()}>
              {(seg) => (
                <circle
                  cx="70"
                  cy="70"
                  r={DONUT_RADIUS}
                  fill="none"
                  stroke={seg.color}
                  stroke-width="16"
                  stroke-dasharray={seg.dashArray}
                  stroke-dashoffset={seg.dashOffset}
                />
              )}
            </For>
          </svg>
          <div class="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
            <span class="text-[10px] font-medium text-stone-400 uppercase">Total</span>
            <span class="text-sm font-bold text-stone-950">
              {formatCompactEur(props.totalRevenueEur)}
            </span>
          </div>
        </div>

        <div class="w-full flex-1 space-y-2.5">
          <For each={donutSegments()}>
            {(seg) => (
              <div class="flex items-center justify-between gap-2 rounded-xl border border-stone-100 bg-stone-50/70 px-3 py-2 text-xs">
                <div class="flex items-center gap-2">
                  <span
                    class="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ "background-color": seg.color }}
                  />
                  <div>
                    <div class="font-semibold text-stone-900">{seg.label}</div>
                    <div class="text-[11px] text-stone-500">{formatInt(seg.count)} cobros</div>
                  </div>
                </div>
                <div class="text-right">
                  <div class="font-bold text-stone-950">{formatEurWhole(seg.amountEur)}</div>
                  <div class="text-[11px] text-stone-500">{formatPct(seg.sharePct)}</div>
                </div>
              </div>
            )}
          </For>
        </div>
      </div>
    </section>
  );
}
