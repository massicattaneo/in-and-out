import type { DesktopApiClient } from "@in-and-out/api-client";
import type {
  DesktopClientBonus,
  DesktopClientBonusTreatmentItem,
  DesktopClientOrder,
  DesktopClientOrderActiveCartEntry,
  DesktopClientOrderActiveTreatmentGroup,
} from "@in-and-out/domain";
import type { Accessor, Setter } from "solid-js";
import { formatTimestampLong } from "./clientDetailFormatting";

export interface ConfirmDialogState {
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  action: () => Promise<void>;
}

export interface PromptCodeDialogState {
  title: string;
  message: string;
  action: (code: string) => Promise<void>;
}

export interface GiftOrderActionTarget {
  order: DesktopClientOrder;
  entry: DesktopClientOrderActiveCartEntry;
}

export interface ActionDialogSetters {
  setActionError: Setter<string | null>;
  setConfirmState: Setter<ConfirmDialogState | null>;
  setPromptState: Setter<PromptCodeDialogState | null>;
  setPayBonusTarget: Setter<DesktopClientBonus | null>;
  setCreditBonusTarget: Setter<DesktopClientBonus | null>;
  setGiftTarget: Setter<GiftOrderActionTarget | null>;
}

export function openConfirmActionDialog(dialogs: ActionDialogSetters, state: ConfirmDialogState) {
  dialogs.setActionError(null);
  dialogs.setConfirmState(state);
}

export function createBonusActionHandlers(
  getDesktopClient: Accessor<DesktopApiClient>,
  dialogs: ActionDialogSetters,
) {
  const onUseSession = (bonus: DesktopClientBonus, item: DesktopClientBonusTreatmentItem) => {
    openConfirmActionDialog(dialogs, {
      title: "Confirma",
      message: `¿Quieres utilizar la sesión de "${item.title}"?`,
      action: async () => {
        await getDesktopClient().clients.useBonusSession.mutate({
          bonusId: bonus.id,
          treatmentId: item.treatmentId,
        });
      },
    });
  };

  const onReactivateSession = (
    bonus: DesktopClientBonus,
    item: DesktopClientBonusTreatmentItem,
  ) => {
    dialogs.setActionError(null);
    dialogs.setPromptState({
      title: "Confirma",
      message: `¿Quieres reactivar la sesión de "${item.title}"? Introduce el código:`,
      action: async (code) => {
        await getDesktopClient().clients.reactivateBonusSession.mutate({
          bonusId: bonus.id,
          treatmentId: item.treatmentId,
          code,
        });
      },
    });
  };

  const onDeleteWithCash = (bonus: DesktopClientBonus) => {
    openConfirmActionDialog(dialogs, {
      title: "¿Eliminar el bono?",
      message: `¿Estás seguro que quieres eliminar el bono "${bonus.title}" creado ${formatTimestampLong(
        bonus.created,
      )}?`,
      confirmLabel: "Eliminar bono y caja",
      danger: true,
      action: async () => {
        await getDesktopClient().clients.deleteBonusWithCash.mutate({ bonusId: bonus.id });
      },
    });
  };

  const onUseCredit = (bonus: DesktopClientBonus) => {
    dialogs.setActionError(null);
    dialogs.setCreditBonusTarget(bonus);
  };

  const onCompletePay = (bonus: DesktopClientBonus) => {
    dialogs.setActionError(null);
    dialogs.setPayBonusTarget(bonus);
  };

  return { onUseSession, onReactivateSession, onDeleteWithCash, onUseCredit, onCompletePay };
}

function createOrderTreatmentHandlers(
  getDesktopClient: Accessor<DesktopApiClient>,
  dialogs: ActionDialogSetters,
) {
  const onUseOrderTreatment = (
    order: DesktopClientOrder,
    group: DesktopClientOrderActiveTreatmentGroup,
  ) => {
    openConfirmActionDialog(dialogs, {
      title: "¿Usar compra online?",
      message: `Estás usando el tratamiento "${group.title}". ¿Quieres continuar?`,
      action: async () => {
        await getDesktopClient().clients.useOrderTreatment.mutate({
          orderId: order.id,
          treatmentId: group.treatmentId,
        });
      },
    });
  };

  const onConvertOrderTreatmentBonus = (
    order: DesktopClientOrder,
    group: DesktopClientOrderActiveTreatmentGroup,
  ) => {
    openConfirmActionDialog(dialogs, {
      title: "¿Usar compra online?",
      message: `Los ${group.unusedCount} tratamientos serán convertidos en un bono. ¿Quieres continuar?`,
      action: async () => {
        await getDesktopClient().clients.convertOrderTreatmentBonus.mutate({
          orderId: order.id,
          treatmentId: group.treatmentId,
        });
      },
    });
  };

  return { onUseOrderTreatment, onConvertOrderTreatmentBonus };
}

function createOrderCartEntryHandlers(
  getDesktopClient: Accessor<DesktopApiClient>,
  dialogs: ActionDialogSetters,
) {
  const onConvertOrderBonusCard = (
    order: DesktopClientOrder,
    entry: DesktopClientOrderActiveCartEntry,
  ) => {
    openConfirmActionDialog(dialogs, {
      title: "Usar compra online",
      message: `El bono "${entry.title}" será convertido. ¿Quieres continuar?`,
      action: async () => {
        await getDesktopClient().clients.convertOrderBonusCard.mutate({
          orderId: order.id,
          cartIndex: entry.index,
        });
      },
    });
  };

  const onMarkProductSent = (
    order: DesktopClientOrder,
    entry: DesktopClientOrderActiveCartEntry,
  ) => {
    openConfirmActionDialog(dialogs, {
      title: "¿Usar compra online?",
      message: `Has enviado el producto "${entry.title}". ¿Quieres continuar?`,
      action: async () => {
        await getDesktopClient().clients.markOrderProductSent.mutate({
          orderId: order.id,
          cartIndex: entry.index,
        });
      },
    });
  };

  const onGiftOrderBonusCard = (
    order: DesktopClientOrder,
    entry: DesktopClientOrderActiveCartEntry,
  ) => {
    dialogs.setActionError(null);
    dialogs.setGiftTarget({ order, entry });
  };

  return { onConvertOrderBonusCard, onMarkProductSent, onGiftOrderBonusCard };
}

export function createOrderActionHandlers(
  getDesktopClient: Accessor<DesktopApiClient>,
  dialogs: ActionDialogSetters,
) {
  return {
    ...createOrderTreatmentHandlers(getDesktopClient, dialogs),
    ...createOrderCartEntryHandlers(getDesktopClient, dialogs),
  };
}
