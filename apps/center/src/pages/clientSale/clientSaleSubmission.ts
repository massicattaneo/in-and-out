import type { DesktopApiClient } from "@in-and-out/api-client";
import {
  assertNever,
  type DesktopCatalogFinderItem,
  type LegacyCenterId,
} from "@in-and-out/domain";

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

export type SalePaymentMethod = "tarjeta" | "efectivo";

export interface SaleFormValidationInput {
  config: ClientSaleModalConfig;
  titleOrDesc: string;
  amountStr: string;
  payType: SalePaymentMethod | "";
}

export type SaleValidationResult =
  | { ok: true; title: string; amount: number; payType: SalePaymentMethod }
  | { ok: false; error: string };

export interface ExecuteClientSaleParams {
  desktopClient: DesktopApiClient;
  clientId: string;
  centerId: LegacyCenterId;
  config: ClientSaleModalConfig;
  title: string;
  amount: number;
  payType: SalePaymentMethod;
}

export function getSaleInitialFormValues(config: ClientSaleModalConfig): {
  titleOrDesc: string;
  amountStr: string;
} {
  switch (config.kind) {
    case "cart":
      return {
        titleOrDesc: config.items.map((item) => item.label).join(", "),
        amountStr: config.totalPrice.toFixed(2),
      };
    case "bonusCard":
      return { titleOrDesc: config.title, amountStr: config.price.toFixed(2) };
    case "creditBonus":
      return { titleOrDesc: config.defaultTitle || "Tarjeta regalo", amountStr: "" };
    case "promo":
      return { titleOrDesc: config.title, amountStr: config.price.toFixed(2) };
    default:
      return assertNever(config, "ClientSaleModal.initEffect");
  }
}

export function getSaleModalTitle(config: ClientSaleModalConfig | null): string {
  if (!config) return "Venta";
  switch (config.kind) {
    case "cart":
      return "Termina compra";
    case "bonusCard":
      return "Bono";
    case "creditBonus":
      return "Tarjeta regalo";
    case "promo":
      return "Compra promoción";
    default:
      return assertNever(config, "ClientSaleModal.modalTitle");
  }
}

export function getSaleTitleFieldLabel(config: ClientSaleModalConfig | null): string {
  if (config?.kind === "bonusCard") return "Título bono *";
  if (config?.kind === "creditBonus") return "Título *";
  return "Descripción *";
}

export function getSaleAmountFieldLabel(config: ClientSaleModalConfig | null): string {
  if (config?.kind === "creditBonus") return "Valor (€) *";
  if (config?.kind === "cart") return "Pagado (cambiando se aplicará descuento) *";
  return "Pagado (€) *";
}

export function getDisplaySaleValue(config: ClientSaleModalConfig | null): number | null {
  if (!config || config.kind === "creditBonus") return null;
  if (config.kind === "cart") return config.totalPrice;
  return config.price;
}

export function isSaleTitleLocked(config: ClientSaleModalConfig | null): boolean {
  return config?.kind === "bonusCard" && !config.customTitleEditable;
}

function parseNonNegativeAmount(raw: string): number | null {
  const normalized = raw.replace(",", ".").trim();
  if (!normalized) return null;
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return parsed;
}

export function validateClientSaleInput(input: SaleFormValidationInput): SaleValidationResult {
  const cleanTitle = input.titleOrDesc.trim();
  if (!cleanTitle) {
    return { ok: false, error: "El título/descripción es obligatorio." };
  }

  const parsedAmount = parseNonNegativeAmount(input.amountStr);
  if (parsedAmount === null) {
    return { ok: false, error: "Introduce un importe válido." };
  }
  if (input.config.kind === "creditBonus" && parsedAmount <= 0) {
    return { ok: false, error: "El valor de la tarjeta regalo debe ser mayor que 0." };
  }

  if (input.payType !== "tarjeta" && input.payType !== "efectivo") {
    return { ok: false, error: "Selecciona Tarjeta o Efectivo." };
  }

  return { ok: true, title: cleanTitle, amount: parsedAmount, payType: input.payType };
}

type BonusSaleConfig = Exclude<ClientSaleModalConfig, { kind: "cart" }>;

function buildBonusSaleMutation(
  params: Omit<ExecuteClientSaleParams, "config"> & { config: BonusSaleConfig },
) {
  const { config, clientId, centerId, title, amount, payType } = params;
  const base = { clientId, title, amount, type: payType, centerId };

  switch (config.kind) {
    case "creditBonus":
      return {
        clearedCart: false,
        payload: {
          ...base,
          cashDescription: `TARJETA REGALO (${amount.toFixed(2)} Euro)`,
          price: amount,
          credit: amount,
          cart: ["TAR-1"],
          treatments: [] as string[],
        },
      };
    case "bonusCard":
      return {
        clearedCart: config.customTitleEditable,
        payload: {
          ...base,
          cashDescription: `${title} (${config.price.toFixed(2)} Euro)`,
          price: config.price,
          credit: 0,
          cart: config.cart,
          treatments: config.treatments,
        },
      };
    case "promo":
      return {
        clearedCart: false,
        payload: {
          ...base,
          cashDescription: `${title} (${amount.toFixed(2)} Euro)`,
          price: config.price,
          credit: 0,
          cart: config.cart,
          treatments: config.cart.filter((id) => id.startsWith("TRT-")),
        },
      };
    default:
      return assertNever(config, "ClientSaleModal.handleSubmit");
  }
}

export async function executeClientSale(params: ExecuteClientSaleParams): Promise<boolean> {
  const { config, desktopClient, clientId, centerId, title, amount, payType } = params;
  if (config.kind === "cart") {
    await desktopClient.clients.purchaseCart.mutate({
      clientId,
      cart: config.items.map((item) => item.id),
      description: title,
      amount,
      type: payType,
      centerId,
    });
    return true;
  }

  const { payload, clearedCart } = buildBonusSaleMutation({
    ...params,
    config,
  });
  await desktopClient.clients.sellBonus.mutate(payload);
  return clearedCart;
}
