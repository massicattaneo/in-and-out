import type { CheckoutOrderConfirmation } from "@in-and-out/domain";
import { Button } from "@in-and-out/ui";
import { For, Show } from "solid-js";
import { COPY, useLocale } from "../i18n";
import {
  buildOrderPdfUrl,
  formatEuroPrice,
  getAccountBasePath,
  getGiftCardHref,
  getTreatmentsBasePath,
} from "../treatmentHelpers";

export interface CheckoutConfirmationSectionProps {
  confirmLoading: boolean;
  confirmation: CheckoutOrderConfirmation | null;
  confirmError: string | null;
  returnOrderId: string | null;
  returnToken: string | null;
  apiBaseUrl: string | undefined;
  authenticated: boolean;
  onRetry: (orderId: string, token?: string | null) => void;
}

function CheckoutConfirmedGiftCards(props: { gifts: CheckoutOrderConfirmation["gifts"] }) {
  const { locale, t } = useLocale();

  return (
    <Show when={props.gifts.length > 0}>
      <div class="space-y-3">
        <h3 class="text-sm font-bold tracking-wide text-[#111111] uppercase">
          {t(COPY.checkout.giftCardsReadyTitle)}
        </h3>
        <div class="grid gap-3 sm:grid-cols-2">
          <For each={props.gifts}>
            {(gift) => (
              <div class="flex flex-col justify-between gap-3 rounded-2xl border border-[#56ab29]/30 bg-[#f5f9f2] p-4">
                <div>
                  <div class="text-sm font-bold text-[#111111]">{gift.name}</div>
                  <div class="mt-0.5 text-xs text-[#36671b] tabular-nums">
                    {formatEuroPrice(gift.amountEur)}
                  </div>
                </div>
                <div class="flex flex-wrap gap-2">
                  <a
                    href={getGiftCardHref(gift.id, locale())}
                    class="inline-flex items-center rounded-xl bg-[#111111] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-black"
                  >
                    {t(COPY.checkout.openGiftCard)} →
                  </a>
                </div>
              </div>
            )}
          </For>
        </div>
      </div>
    </Show>
  );
}

function CheckoutConfirmedOrderCard(props: {
  order: CheckoutOrderConfirmation;
  apiBaseUrl: string | undefined;
  returnToken: string | null;
  authenticated: boolean;
}) {
  const { locale, t } = useLocale();

  return (
    <div class="space-y-3 sm:space-y-6">
      <div class="flex flex-wrap items-start justify-between gap-4 border-b border-stone-200 pb-6">
        <div>
          <span class="inline-flex items-center gap-1.5 rounded-full bg-[#d3edc4] px-3 py-1 text-xs font-semibold text-[#36671b]">
            ✓ {t(COPY.checkout.successBadge)}
          </span>
          <h2 class="font-display mt-3 text-2xl font-bold text-[#111111] uppercase sm:text-3xl">
            {t(COPY.checkout.successTitle)}
          </h2>
          <p class="mt-1.5 text-sm text-[#555555]">
            {t(COPY.checkout.successDesc)} <strong>{props.order.email}</strong>.
          </p>
        </div>

        <div class="rounded-2xl bg-[#f7f7f6] px-5 py-3.5 text-right">
          <div class="text-[11px] font-semibold tracking-wider text-[#7d7d7d] uppercase">
            {t(COPY.checkout.orderReferenceLabel)}
          </div>
          <div class="mt-0.5 text-base font-bold text-[#111111] tabular-nums">
            #{props.order.orderId.slice(-8).toUpperCase()}
          </div>
          <div class="mt-1 text-xs font-semibold text-[#36671b] tabular-nums">
            {t(COPY.checkout.totalPaidLabel)}: {formatEuroPrice(props.order.amountCents / 100)}
          </div>
        </div>
      </div>

      <Show when={props.order.items.length > 0}>
        <ul class="divide-y divide-stone-100 rounded-2xl border border-stone-200 bg-[#fafaf9] px-4">
          <For each={props.order.items}>
            {(item) => (
              <li class="flex items-center justify-between py-3 text-sm">
                <span class="font-medium text-[#111111]">
                  {item.quantity}× {item.title}
                </span>
              </li>
            )}
          </For>
        </ul>
      </Show>

      <CheckoutConfirmedGiftCards gifts={props.order.gifts} />

      <div class="flex flex-wrap gap-3 pt-2">
        <Show when={props.order.payed}>
          <a
            href={buildOrderPdfUrl(props.apiBaseUrl, props.order.orderId, {
              locale: locale(),
              download: true,
              token: props.order.receiptToken ?? props.returnToken ?? undefined,
            })}
            target="_blank"
            rel="noopener"
            download={`pedido-${props.order.orderId.slice(-8).toLowerCase()}.pdf`}
            class="inline-flex items-center gap-1.5 rounded-xl bg-[#111111] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#56ab29]"
          >
            <span>{t(COPY.checkout.downloadOrderReceipt)}</span>
            <span aria-hidden="true">↓</span>
          </a>
        </Show>
        <Show when={props.authenticated}>
          <a
            href={getAccountBasePath(locale())}
            class="inline-flex items-center rounded-xl bg-[#56ab29] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#36671b]"
          >
            {t(COPY.checkout.goToAccount)}
          </a>
        </Show>
        <a
          href={getTreatmentsBasePath(locale())}
          class="inline-flex items-center rounded-xl border border-stone-300 bg-white px-5 py-2.5 text-sm font-semibold text-[#111111] transition-colors hover:border-[#56ab29]"
        >
          {t(COPY.checkout.exploreTreatments)}
        </a>
      </div>
    </div>
  );
}

export function CheckoutConfirmationSection(props: CheckoutConfirmationSectionProps) {
  const { t } = useLocale();

  return (
    <section class="rounded-3xl border border-black/8 bg-white p-6 shadow-xs sm:p-10">
      <Show
        when={!props.confirmLoading}
        fallback={
          <div class="py-12 text-center">
            <div class="mx-auto h-10 w-10 animate-spin rounded-full border-3 border-[#d3edc4] border-t-[#56ab29]" />
            <h2 class="mt-5 text-lg font-bold text-[#111111]">
              {t(COPY.checkout.verifyingPaymentTitle)}
            </h2>
            <p class="mt-1.5 text-sm text-[#7d7d7d]">{t(COPY.checkout.verifyingPaymentDesc)}</p>
          </div>
        }
      >
        <Show
          when={props.confirmation}
          fallback={
            <div class="py-8 text-center">
              <div class="mx-auto max-w-lg rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
                {props.confirmError ?? t(COPY.checkout.errors.confirm_failed)}
              </div>
              <Show when={props.returnOrderId}>
                {(oid) => (
                  <Button
                    variant="brand"
                    class="mt-5"
                    onClick={() => props.onRetry(oid(), props.returnToken)}
                  >
                    {t(COPY.checkout.retryConfirmButton)}
                  </Button>
                )}
              </Show>
            </div>
          }
        >
          {(order) => (
            <CheckoutConfirmedOrderCard
              order={order()}
              apiBaseUrl={props.apiBaseUrl}
              returnToken={props.returnToken}
              authenticated={props.authenticated}
            />
          )}
        </Show>
      </Show>
    </section>
  );
}
