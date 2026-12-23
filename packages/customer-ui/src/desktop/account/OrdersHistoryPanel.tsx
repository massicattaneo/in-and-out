import type { CustomerOrderSummary } from "@in-and-out/domain";
import { For, Show, type Accessor } from "solid-js";
import { useCustomerPlatform } from "../../CustomerHomePage";
import { COPY, useLocale } from "../i18n";
import {
  buildOrderPdfUrl,
  formatEuroPrice,
  getGiftBasePath,
  getGiftCardHref,
} from "../treatmentHelpers";
import {
  buildApiDownloadUrl,
  formatTimeOnly,
  groupOrdersByMadridDay,
  type OrderDayGroup,
  type OrderDayInvoice,
} from "./accountFormatting";

export interface OrdersHistoryPanelProps {
  orders: Accessor<CustomerOrderSummary[]>;
  loading: Accessor<boolean>;
  localInvoicesByDate: Accessor<Record<string, OrderDayInvoice>>;
  onRequestInvoice: (order: CustomerOrderSummary) => void;
}

interface OrderSummaryCardProps {
  order: CustomerOrderSummary;
}

function OrderSummaryCard(props: OrderSummaryCardProps) {
  const { locale, t } = useLocale();
  const platform = useCustomerPlatform();

  return (
    <div class="rounded-xl border border-stone-200/90 bg-white p-3.5">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div class="text-sm font-semibold text-[#111111]">
            #{props.order.id.slice(-8).toUpperCase()} · {formatEuroPrice(props.order.amount)}
          </div>
          <div class="mt-0.5 text-xs text-[#7d7d7d]">
            {formatTimeOnly(props.order.timestamp, locale())}
          </div>
        </div>
        <span
          class={`rounded-full px-3 py-1 text-xs font-semibold ${
            props.order.payed ? "bg-[#d3edc4] text-[#36671b]" : "bg-amber-100 text-amber-800"
          }`}
        >
          {props.order.payed ? t(COPY.account.orderPaid) : t(COPY.account.orderPending)}
        </span>
      </div>
      <Show when={props.order.payed || props.order.gifts.length > 0}>
        <div class="mt-3 flex flex-wrap items-center gap-2">
          <Show when={props.order.payed}>
            <a
              href={buildOrderPdfUrl(platform().apiBaseUrl, props.order.id, {
                locale: locale(),
                download: true,
                token: props.order.receiptToken,
              })}
              target="_blank"
              rel="noopener"
              download={`pedido-${props.order.id.slice(-8).toLowerCase()}.pdf`}
              class="inline-flex items-center gap-1.5 rounded-xl bg-[#111111] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#56ab29]"
            >
              <span>{t(COPY.account.downloadOrderPdf)}</span>
              <span aria-hidden="true">↓</span>
            </a>
          </Show>
          <Show when={props.order.gifts.length > 0 && props.order.payed}>
            <For each={props.order.gifts}>
              {(gift) => (
                <a
                  href={getGiftCardHref(gift.id, locale())}
                  class="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-[#eeeeee] px-3 py-1.5 text-xs font-semibold text-[#111111] transition-colors hover:border-[#56ab29]"
                >
                  <span>
                    {t(COPY.account.viewGiftCard)}: {gift.name}
                  </span>
                  <span>→</span>
                </a>
              )}
            </For>
          </Show>
        </div>
      </Show>
    </div>
  );
}

interface OrderDayGroupCardProps {
  group: OrderDayGroup;
  onRequestInvoice: (order: CustomerOrderSummary) => void;
}

function OrderDayGroupCard(props: OrderDayGroupCardProps) {
  const { locale, t } = useLocale();
  const platform = useCustomerPlatform();

  return (
    <section class="rounded-2xl border border-stone-200 bg-stone-50/45 p-4">
      <div class="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-stone-200/80 pb-3">
        <div class="flex items-center gap-2">
          <h3 class="text-sm font-semibold text-[#111111]">{props.group.dateLabel}</h3>
          <Show when={props.group.orders.length > 1}>
            <span class="rounded-full bg-stone-200/80 px-2 py-0.5 text-[11px] font-medium text-stone-600">
              {props.group.orders.length} {locale() === "en" ? "orders" : "pedidos"}
            </span>
          </Show>
        </div>

        <Show when={props.group.billableOrder}>
          {(billable) => (
            <Show
              when={props.group.invoice}
              fallback={
                <button
                  type="button"
                  onClick={() => props.onRequestInvoice(billable())}
                  class="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#111111] transition-colors hover:border-[#56ab29] hover:text-[#36671b]"
                >
                  <span>{t(COPY.account.requestInvoice)}</span>
                </button>
              }
            >
              {(inv) => (
                <a
                  href={buildApiDownloadUrl(platform().apiBaseUrl, inv().downloadPath)}
                  target="_blank"
                  rel="noopener"
                  download={`factura-${inv().billNumber}.pdf`}
                  class="inline-flex items-center gap-1.5 rounded-xl border border-[#56ab29]/40 bg-[#d3edc4]/60 px-3.5 py-1.5 text-xs font-semibold text-[#36671b] transition-colors hover:bg-[#56ab29] hover:text-white"
                >
                  <span>
                    {t(COPY.account.downloadInvoicePdf)} ({inv().billNumber})
                  </span>
                  <span aria-hidden="true">↓</span>
                </a>
              )}
            </Show>
          )}
        </Show>
      </div>

      <div class="space-y-2.5">
        <For each={props.group.orders}>{(order) => <OrderSummaryCard order={order} />}</For>
      </div>
    </section>
  );
}

export function OrdersHistoryPanel(props: OrdersHistoryPanelProps) {
  const { locale, t } = useLocale();
  const orderGroups = () =>
    groupOrdersByMadridDay(props.orders(), props.localInvoicesByDate(), locale());

  return (
    <div class="rounded-3xl border border-stone-200 bg-white p-3 shadow-xs sm:p-6">
      <Show
        when={!props.loading()}
        fallback={<p class="text-sm text-[#7d7d7d]">{t(COPY.account.loadingOverview)}</p>}
      >
        <Show
          when={props.orders().length > 0}
          fallback={
            <div class="py-8 text-center">
              <p class="text-sm text-[#7d7d7d]">{t(COPY.account.noOrders)}</p>
              <a
                href={getGiftBasePath(locale())}
                class="mt-4 inline-flex rounded-xl bg-[#56ab29] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#36671b]"
              >
                {t(COPY.account.exploreGifts)}
              </a>
            </div>
          }
        >
          <div class="space-y-5">
            <For each={orderGroups()}>
              {(group) => (
                <OrderDayGroupCard group={group} onRequestInvoice={props.onRequestInvoice} />
              )}
            </For>
          </div>
        </Show>
      </Show>
    </div>
  );
}
