import type {
  AuthSessionUser,
  CustomerAccountOverview,
  CustomerOrderSummary,
  RequestCustomerOrderInvoiceInput,
  RequestCustomerOrderInvoiceResponse,
} from "@in-and-out/domain";
import { Button } from "@in-and-out/ui";
import { createEffect, createSignal, Show, type Accessor } from "solid-js";
import { useCustomerPlatform } from "../../CustomerHomePage";
import { COPY, useLocale } from "../i18n";
import { buildApiDownloadUrl, formatMadridDayLabel } from "./accountFormatting";

export interface OrderInvoiceModalProps {
  targetOrder: Accessor<CustomerOrderSummary | null>;
  user: Accessor<AuthSessionUser>;
  savedBillingProfile: Accessor<CustomerAccountOverview["lastBillInfo"]>;
  requestOrderInvoice?: (
    input: RequestCustomerOrderInvoiceInput,
  ) => Promise<RequestCustomerOrderInvoiceResponse>;
  onClose: () => void;
  onInvoiceCreated: (response: RequestCustomerOrderInvoiceResponse) => void;
}

interface OrderInvoiceFormProps {
  invoiceName: Accessor<string>;
  setInvoiceName: (value: string) => void;
  invoiceNif: Accessor<string>;
  setInvoiceNif: (value: string) => void;
  invoiceAddress: Accessor<string>;
  setInvoiceAddress: (value: string) => void;
  invoiceCity: Accessor<string>;
  setInvoiceCity: (value: string) => void;
  invoiceCap: Accessor<string>;
  setInvoiceCap: (value: string) => void;
  invoiceError: Accessor<string | null>;
  invoiceSubmitting: Accessor<boolean>;
  onCancel: () => void;
  onSubmit: (event: SubmitEvent) => void;
}

function OrderInvoiceForm(props: OrderInvoiceFormProps) {
  const { t } = useLocale();

  return (
    <form onSubmit={(e) => props.onSubmit(e)} class="space-y-3.5 p-6">
      <div>
        <label for="invoice-bill-name" class="block text-xs font-semibold text-[#111111]">
          {t(COPY.account.invoiceFieldName)}
        </label>
        <input
          id="invoice-bill-name"
          type="text"
          required
          maxlength="140"
          value={props.invoiceName()}
          onInput={(e) => props.setInvoiceName(e.currentTarget.value)}
          class="mt-1 w-full rounded-xl border border-stone-300 bg-stone-50/60 px-3.5 py-2 text-sm text-[#111111] focus:border-[#56ab29] focus:bg-white focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none"
        />
      </div>

      <div>
        <label for="invoice-bill-nif" class="block text-xs font-semibold text-[#111111]">
          {t(COPY.account.invoiceFieldNif)}
        </label>
        <input
          id="invoice-bill-nif"
          type="text"
          required
          maxlength="40"
          value={props.invoiceNif()}
          onInput={(e) => props.setInvoiceNif(e.currentTarget.value)}
          class="mt-1 w-full rounded-xl border border-stone-300 bg-stone-50/60 px-3.5 py-2 text-sm text-[#111111] focus:border-[#56ab29] focus:bg-white focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none"
        />
      </div>

      <div>
        <label for="invoice-bill-address" class="block text-xs font-semibold text-[#111111]">
          {t(COPY.account.invoiceFieldAddress)}
        </label>
        <input
          id="invoice-bill-address"
          type="text"
          required
          maxlength="200"
          value={props.invoiceAddress()}
          onInput={(e) => props.setInvoiceAddress(e.currentTarget.value)}
          class="mt-1 w-full rounded-xl border border-stone-300 bg-stone-50/60 px-3.5 py-2 text-sm text-[#111111] focus:border-[#56ab29] focus:bg-white focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none"
        />
      </div>

      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label for="invoice-bill-city" class="block text-xs font-semibold text-[#111111]">
            {t(COPY.account.invoiceFieldCity)}
          </label>
          <input
            id="invoice-bill-city"
            type="text"
            required
            maxlength="120"
            value={props.invoiceCity()}
            onInput={(e) => props.setInvoiceCity(e.currentTarget.value)}
            class="mt-1 w-full rounded-xl border border-stone-300 bg-stone-50/60 px-3.5 py-2 text-sm text-[#111111] focus:border-[#56ab29] focus:bg-white focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none"
          />
        </div>
        <div>
          <label for="invoice-bill-cap" class="block text-xs font-semibold text-[#111111]">
            {t(COPY.account.invoiceFieldCap)}
          </label>
          <input
            id="invoice-bill-cap"
            type="text"
            required
            maxlength="24"
            value={props.invoiceCap()}
            onInput={(e) => props.setInvoiceCap(e.currentTarget.value)}
            class="mt-1 w-full rounded-xl border border-stone-300 bg-stone-50/60 px-3.5 py-2 text-sm text-[#111111] focus:border-[#56ab29] focus:bg-white focus:ring-2 focus:ring-[#56ab29]/20 focus:outline-none"
          />
        </div>
      </div>

      <Show when={props.invoiceError()}>
        {(err) => (
          <p
            role="alert"
            class="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs text-rose-800"
          >
            {err()}
          </p>
        )}
      </Show>

      <div class="flex flex-wrap justify-end gap-2 pt-2">
        <Button
          type="button"
          variant="outline"
          onClick={() => props.onCancel()}
          disabled={props.invoiceSubmitting()}
          class="px-4 py-2 text-xs font-semibold"
        >
          {t(COPY.account.invoiceCancelButton)}
        </Button>
        <Button
          type="submit"
          disabled={props.invoiceSubmitting()}
          class="bg-[#56ab29] px-4 py-2 text-xs font-semibold text-white hover:bg-[#36671b]"
        >
          {props.invoiceSubmitting()
            ? t(COPY.account.invoiceSubmitting)
            : t(COPY.account.invoiceSubmitButton)}
        </Button>
      </div>
    </form>
  );
}

interface OrderInvoiceSuccessViewProps {
  result: RequestCustomerOrderInvoiceResponse;
  onClose: () => void;
}

function OrderInvoiceSuccessView(props: OrderInvoiceSuccessViewProps) {
  const { t } = useLocale();
  const platform = useCustomerPlatform();

  return (
    <div class="space-y-4 p-6 text-center">
      <div class="mx-auto inline-flex rounded-full bg-[#d3edc4] px-3 py-1 text-xs font-semibold text-[#36671b]">
        {t(COPY.account.invoiceBadge)} {props.result.billNumber}
      </div>
      <div>
        <h4 class="text-base font-semibold text-[#111111]">
          {t(COPY.account.invoiceSuccessTitle)}
        </h4>
        <p class="mt-1 text-xs leading-relaxed text-[#7d7d7d]">
          {t(COPY.account.invoiceSuccessDesc)}
        </p>
        <p class="mt-1 text-xs font-medium text-[#111111]">{props.result.email}</p>
      </div>
      <div class="flex flex-wrap justify-center gap-2 pt-1">
        <a
          href={buildApiDownloadUrl(platform().apiBaseUrl, props.result.downloadPath)}
          target="_blank"
          rel="noopener"
          download={`factura-${props.result.billNumber}.pdf`}
          class="inline-flex items-center gap-1.5 rounded-xl bg-[#111111] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#56ab29]"
        >
          <span>{t(COPY.account.downloadInvoicePdf)}</span>
          <span aria-hidden="true">↓</span>
        </a>
        <Button
          type="button"
          variant="outline"
          onClick={() => props.onClose()}
          class="px-4 py-2 text-xs font-semibold"
        >
          {t(COPY.account.qrCloseButton)}
        </Button>
      </div>
    </div>
  );
}

interface OrderInvoiceDialogProps {
  order: Accessor<CustomerOrderSummary>;
  user: Accessor<AuthSessionUser>;
  savedBillingProfile: Accessor<CustomerAccountOverview["lastBillInfo"]>;
  requestOrderInvoice?: (
    input: RequestCustomerOrderInvoiceInput,
  ) => Promise<RequestCustomerOrderInvoiceResponse>;
  onClose: () => void;
  onInvoiceCreated: (response: RequestCustomerOrderInvoiceResponse) => void;
}

function OrderInvoiceDialog(props: OrderInvoiceDialogProps) {
  const { locale, t } = useLocale();
  const platform = useCustomerPlatform();

  const [invoiceName, setInvoiceName] = createSignal("");
  const [invoiceNif, setInvoiceNif] = createSignal("");
  const [invoiceAddress, setInvoiceAddress] = createSignal("");
  const [invoiceCity, setInvoiceCity] = createSignal("");
  const [invoiceCap, setInvoiceCap] = createSignal("");
  const [invoiceSubmitting, setInvoiceSubmitting] = createSignal(false);
  const [invoiceError, setInvoiceError] = createSignal<string | null>(null);
  const [invoiceResult, setInvoiceResult] =
    createSignal<RequestCustomerOrderInvoiceResponse | null>(null);

  let initializedOrderId = "";
  createEffect(() => {
    const orderId = props.order().id;
    if (orderId === initializedOrderId) return;
    initializedOrderId = orderId;
    const saved = props.savedBillingProfile();
    const currentUser = props.user();
    const fallbackName = [currentUser.name, currentUser.surname].filter(Boolean).join(" ").trim();
    setInvoiceName(saved?.name || fallbackName);
    setInvoiceNif(saved?.nif || "");
    setInvoiceAddress(saved?.address || "");
    setInvoiceCity(saved?.city || "");
    setInvoiceCap(saved?.cap || "");
    setInvoiceError(null);
    setInvoiceResult(null);
  });

  const handleClose = () => {
    if (invoiceSubmitting()) return;
    props.onClose();
  };

  const submitInvoiceRequest = async (event: SubmitEvent) => {
    event.preventDefault();
    if (invoiceSubmitting()) return;

    setInvoiceSubmitting(true);
    setInvoiceError(null);

    const payload: RequestCustomerOrderInvoiceInput = {
      orderId: props.order().id,
      billInfo: {
        name: invoiceName().trim(),
        nif: invoiceNif().trim(),
        address: invoiceAddress().trim(),
        city: invoiceCity().trim(),
        cap: invoiceCap().trim(),
      },
    };

    try {
      const response = props.requestOrderInvoice
        ? await props.requestOrderInvoice(payload)
        : await platform().apiClient!.account.requestOrderInvoice.mutate(payload);

      setInvoiceResult(response);
      props.onInvoiceCreated(response);
    } catch (error) {
      setInvoiceError(error instanceof Error ? error.message : t(COPY.account.invoiceErrorGeneric));
    } finally {
      setInvoiceSubmitting(false);
    }
  };

  return (
    <div
      class="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="order-invoice-modal-title"
    >
      <button
        type="button"
        aria-label={t(COPY.account.invoiceCancelButton)}
        onClick={handleClose}
        class="animate-backdrop-in fixed inset-0 cursor-pointer bg-black/60 backdrop-blur-xs"
      />

      <div class="animate-fade-up relative z-10 w-full max-w-md overflow-hidden rounded-3xl border border-black/10 bg-white shadow-2xl">
        <div class="bg-[#111111] px-6 py-5 text-[#eeeeee]">
          <h3
            id="order-invoice-modal-title"
            class="font-serif text-xl leading-tight font-normal text-white"
          >
            {t(COPY.account.invoiceModalTitle)} ·{" "}
            {formatMadridDayLabel(props.order().timestamp, locale())}
          </h3>
          <p class="mt-1.5 text-xs leading-relaxed text-[#eeeeee]/80">
            {t(COPY.account.invoiceModalDayNotice)}
          </p>
        </div>

        <Show
          when={invoiceResult()}
          fallback={
            <OrderInvoiceForm
              invoiceName={invoiceName}
              setInvoiceName={setInvoiceName}
              invoiceNif={invoiceNif}
              setInvoiceNif={setInvoiceNif}
              invoiceAddress={invoiceAddress}
              setInvoiceAddress={setInvoiceAddress}
              invoiceCity={invoiceCity}
              setInvoiceCity={setInvoiceCity}
              invoiceCap={invoiceCap}
              setInvoiceCap={setInvoiceCap}
              invoiceError={invoiceError}
              invoiceSubmitting={invoiceSubmitting}
              onCancel={handleClose}
              onSubmit={(e) => void submitInvoiceRequest(e)}
            />
          }
        >
          {(res) => <OrderInvoiceSuccessView result={res()} onClose={handleClose} />}
        </Show>
      </div>
    </div>
  );
}

export function OrderInvoiceModal(props: OrderInvoiceModalProps) {
  return (
    <Show when={props.targetOrder()}>
      {(targetOrder) => (
        <OrderInvoiceDialog
          order={targetOrder}
          user={props.user}
          savedBillingProfile={props.savedBillingProfile}
          requestOrderInvoice={props.requestOrderInvoice}
          onClose={props.onClose}
          onInvoiceCreated={props.onInvoiceCreated}
        />
      )}
    </Show>
  );
}
