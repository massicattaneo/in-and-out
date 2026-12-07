import type { DesktopApiClient } from "@in-and-out/api-client";
import type { DesktopCatalogFinderItem, LegacyCenterId } from "@in-and-out/domain";
import { createEffect, createSignal, For, Show } from "solid-js";
import { DesktopModal } from "./DesktopModal";
import { formatCurrencyEur } from "./cashDateUtils";

export type ClientSaleModalConfig =
  | {
      kind: "cart";
      items: readonly DesktopCatalogFinderItem[];
      totalPrice: number;
    }
  | {
      kind: "bonusCard";
      title: string;
      price: number;
      cart: string[];
      treatments: string[];
      customTitleEditable: boolean;
    }
  | {
      kind: "creditBonus";
      defaultTitle: string;
    }
  | {
      kind: "promo";
      title: string;
      price: number;
      cart: string[];
    };

export interface ClientSaleModalProps {
  open: boolean;
  config: ClientSaleModalConfig | null;
  clientId: string;
  editableCenters: readonly { id: LegacyCenterId; label: string }[];
  desktopClient: DesktopApiClient;
  onClose: () => void;
  onCompleted: (clearedCart: boolean) => void;
}

/** Unified modal for confirming cart purchases, preset/custom bonuses, gift credit cards, and promotions. */
export function ClientSaleModal(props: ClientSaleModalProps) {
  const [titleOrDesc, setTitleOrDesc] = createSignal("");
  const [amountStr, setAmountStr] = createSignal("");
  const [payType, setPayType] = createSignal<"tarjeta" | "efectivo" | "">("");
  const [centerId, setCenterId] = createSignal<LegacyCenterId>("salitre");
  const [errorMsg, setErrorMsg] = createSignal<string | null>(null);
  const [submitting, setSubmitting] = createSignal(false);

  createEffect(() => {
    if (!props.open || !props.config) return;
    setErrorMsg(null);
    setPayType("");
    setCenterId(props.editableCenters[0]?.id ?? "salitre");

    if (props.config.kind === "cart") {
      setTitleOrDesc(props.config.items.map((i) => i.label).join(", "));
      setAmountStr(props.config.totalPrice.toFixed(2));
    } else if (props.config.kind === "bonusCard") {
      setTitleOrDesc(props.config.title);
      setAmountStr(props.config.price.toFixed(2));
    } else if (props.config.kind === "creditBonus") {
      setTitleOrDesc(props.config.defaultTitle || "Tarjeta regalo");
      setAmountStr("");
    } else {
      setTitleOrDesc(props.config.title);
      setAmountStr(props.config.price.toFixed(2));
    }
  });

  const modalTitle = () => {
    switch (props.config?.kind) {
      case "cart":
        return "Termina compra";
      case "bonusCard":
        return "Bono";
      case "creditBonus":
        return "Tarjeta regalo";
      case "promo":
        return "Compra promoción";
      default:
        return "Venta";
    }
  };

  const titleFieldLabel = () => {
    if (props.config?.kind === "bonusCard") return "Título bono *";
    if (props.config?.kind === "creditBonus") return "Título *";
    return "Descripción *";
  };

  const amountFieldLabel = () => {
    if (props.config?.kind === "creditBonus") return "Valor (€) *";
    if (props.config?.kind === "cart") return "Pagado (cambiando se aplicará descuento) *";
    return "Pagado (€) *";
  };

  const handleSubmit = async (event: SubmitEvent) => {
    event.preventDefault();
    const cfg = props.config;
    if (submitting() || !cfg) return;

    const cleanTitle = titleOrDesc().trim();
    if (!cleanTitle) {
      setErrorMsg("El título/descripción es obligatorio.");
      return;
    }

    const parsedAmount = Number(amountStr().replace(",", ".").trim());
    if (!amountStr().trim() || !Number.isFinite(parsedAmount) || parsedAmount < 0) {
      setErrorMsg("Introduce un importe válido.");
      return;
    }
    if (cfg.kind === "creditBonus" && parsedAmount <= 0) {
      setErrorMsg("El valor de la tarjeta regalo debe ser mayor que 0.");
      return;
    }

    const chosenType = payType();
    if (chosenType !== "tarjeta" && chosenType !== "efectivo") {
      setErrorMsg("Selecciona Tarjeta o Efectivo.");
      return;
    }

    setErrorMsg(null);
    setSubmitting(true);
    try {
      if (cfg.kind === "cart") {
        await props.desktopClient.clients.purchaseCart.mutate({
          clientId: props.clientId,
          cart: cfg.items.map((i) => i.id),
          description: cleanTitle,
          amount: parsedAmount,
          type: chosenType,
          centerId: centerId(),
        });
        props.onCompleted(true);
      } else if (cfg.kind === "creditBonus") {
        await props.desktopClient.clients.sellBonus.mutate({
          clientId: props.clientId,
          title: cleanTitle,
          cashDescription: `TARJETA REGALO (${parsedAmount.toFixed(2)} Euro)`,
          amount: parsedAmount,
          price: parsedAmount,
          credit: parsedAmount,
          type: chosenType,
          cart: ["TAR-1"],
          treatments: [],
          centerId: centerId(),
        });
        props.onCompleted(false);
      } else if (cfg.kind === "bonusCard") {
        await props.desktopClient.clients.sellBonus.mutate({
          clientId: props.clientId,
          title: cleanTitle,
          cashDescription: `${cleanTitle} (${cfg.price.toFixed(2)} Euro)`,
          amount: parsedAmount,
          price: cfg.price,
          credit: 0,
          type: chosenType,
          cart: cfg.cart,
          treatments: cfg.treatments,
          centerId: centerId(),
        });
        props.onCompleted(cfg.customTitleEditable);
      } else {
        await props.desktopClient.clients.sellBonus.mutate({
          clientId: props.clientId,
          title: cleanTitle,
          cashDescription: `${cleanTitle} (${parsedAmount.toFixed(2)} Euro)`,
          amount: parsedAmount,
          price: cfg.price,
          credit: 0,
          type: chosenType,
          cart: cfg.cart,
          treatments: cfg.cart.filter((id) => id.startsWith("TRT-")),
          centerId: centerId(),
        });
        props.onCompleted(false);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "No se pudo completar la operación.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DesktopModal
      open={props.open && Boolean(props.config)}
      titleId="client-sale-modal-title"
      title={modalTitle()}
      busy={submitting()}
      maxWidthClass="max-w-md"
      onClose={() => props.onClose()}
    >
      <form class="space-y-3.5 p-5" onSubmit={(e) => void handleSubmit(e)}>
        <Show when={props.config && props.config.kind !== "creditBonus" && "price" in props.config}>
          <div class="rounded-lg bg-stone-100 px-3 py-2 text-xs font-medium text-stone-700">
            VALOR:{" "}
            <strong class="text-stone-900 tabular-nums">
              {formatCurrencyEur(
                props.config?.kind === "cart"
                  ? props.config.totalPrice
                  : props.config && "price" in props.config
                    ? props.config.price
                    : 0,
              )}
            </strong>
          </div>
        </Show>

        <Show when={props.config?.kind === "cart"}>
          <div class="rounded-lg bg-stone-100 px-3 py-2 text-xs font-medium text-stone-700">
            VALOR:{" "}
            <strong class="text-stone-900 tabular-nums">
              {formatCurrencyEur(props.config?.kind === "cart" ? props.config.totalPrice : 0)}
            </strong>
          </div>
        </Show>

        <div>
          <label for="client-sale-title" class="block text-xs font-medium text-stone-700">
            {titleFieldLabel()}
          </label>
          <Show
            when={props.config?.kind === "cart"}
            fallback={
              <input
                id="client-sale-title"
                type="text"
                value={titleOrDesc()}
                disabled={
                  submitting() ||
                  (props.config?.kind === "bonusCard" && !props.config.customTitleEditable)
                }
                onInput={(e) => setTitleOrDesc(e.currentTarget.value)}
                class="mt-1 w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm text-stone-900 focus:border-[#56ab29] focus:outline-none disabled:bg-stone-100 disabled:text-stone-600"
              />
            }
          >
            <textarea
              id="client-sale-title"
              rows={3}
              value={titleOrDesc()}
              disabled={submitting()}
              onInput={(e) => setTitleOrDesc(e.currentTarget.value)}
              class="mt-1 w-full resize-y rounded-lg border border-stone-300 px-3 py-1.5 text-sm text-stone-900 focus:border-[#56ab29] focus:outline-none"
            />
          </Show>
        </div>

        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label for="client-sale-amount" class="block text-xs font-medium text-stone-700">
              {amountFieldLabel()}
            </label>
            <input
              id="client-sale-amount"
              type="number"
              step="0.01"
              min="0"
              value={amountStr()}
              disabled={submitting()}
              autofocus
              onInput={(e) => setAmountStr(e.currentTarget.value)}
              class="mt-1 w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm text-stone-900 tabular-nums focus:border-[#56ab29] focus:outline-none"
            />
          </div>

          <Show when={props.editableCenters.length > 0}>
            <div>
              <label for="client-sale-center" class="block text-xs font-medium text-stone-700">
                Centro
              </label>
              <select
                id="client-sale-center"
                value={centerId()}
                disabled={submitting()}
                onChange={(e) => setCenterId(e.currentTarget.value as LegacyCenterId)}
                class="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm text-stone-900 focus:border-[#56ab29] focus:outline-none"
              >
                <For each={props.editableCenters}>
                  {(c) => <option value={c.id}>{c.label}</option>}
                </For>
              </select>
            </div>
          </Show>
        </div>

        <fieldset>
          <legend class="block text-xs font-medium text-stone-700">Tipo *</legend>
          <div class="mt-1.5 grid grid-cols-2 gap-2">
            <label class="flex cursor-pointer items-center gap-2 rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-xs font-medium text-stone-800">
              <input
                type="radio"
                name="client-sale-type"
                value="tarjeta"
                checked={payType() === "tarjeta"}
                onChange={() => setPayType("tarjeta")}
                class="accent-[#56ab29]"
              />
              <span>Tarjeta</span>
            </label>
            <label class="flex cursor-pointer items-center gap-2 rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-xs font-medium text-stone-800">
              <input
                type="radio"
                name="client-sale-type"
                value="efectivo"
                checked={payType() === "efectivo"}
                onChange={() => setPayType("efectivo")}
                class="accent-[#56ab29]"
              />
              <span>Efectivo</span>
            </label>
          </div>
        </fieldset>

        <Show when={errorMsg()}>
          {(err) => (
            <p
              role="alert"
              class="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
            >
              {err()}
            </p>
          )}
        </Show>

        <div class="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            disabled={submitting()}
            onClick={() => props.onClose()}
            class="cursor-pointer rounded-lg border border-stone-300 bg-white px-3.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={submitting()}
            class="cursor-pointer rounded-lg bg-[#56ab29] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#499322] disabled:opacity-50"
          >
            {submitting() ? "Guardando..." : "Guardar"}
          </button>
        </div>
      </form>
    </DesktopModal>
  );
}
