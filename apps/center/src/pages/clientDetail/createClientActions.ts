import type { DesktopApiClient } from "@in-and-out/api-client";
import type { DesktopClientBonus, DesktopClientDetail, LegacyCenterId } from "@in-and-out/domain";
import { createSignal, type Accessor, type Setter } from "solid-js";
import {
  createBonusActionHandlers,
  createOrderActionHandlers,
  openConfirmActionDialog,
  type ActionDialogSetters,
  type ConfirmDialogState,
  type GiftOrderActionTarget,
  type PromptCodeDialogState,
} from "./clientActionHandlers";

export type { ConfirmDialogState, GiftOrderActionTarget, PromptCodeDialogState };

export interface CompletePayBonusPayload {
  amount: number;
  type: "tarjeta" | "efectivo";
  centerId?: LegacyCenterId;
}

export interface UseCreditBonusPayload {
  amount: number;
  note: string;
}

export interface CreateClientActionsParams {
  getDesktopClient: Accessor<DesktopApiClient>;
  client: Accessor<DesktopClientDetail | null>;
  setClient: Setter<DesktopClientDetail | null>;
  clearCart: () => void;
  refreshWorkspace: () => Promise<void>;
  onClientUpdated?: (updated: DesktopClientDetail) => void;
  navigateToClient: (clientId: string) => void;
}

interface ActionSubmitterParams {
  getDesktopClient: Accessor<DesktopApiClient>;
  confirmState: Accessor<ConfirmDialogState | null>;
  promptState: Accessor<PromptCodeDialogState | null>;
  payBonusTarget: Accessor<DesktopClientBonus | null>;
  creditBonusTarget: Accessor<DesktopClientBonus | null>;
  giftTarget: Accessor<GiftOrderActionTarget | null>;
  dialogs: ActionDialogSetters;
  runAction: (fn: () => Promise<unknown>, onSuccessClose: () => void) => Promise<void>;
  navigateToClient: (clientId: string) => void;
}

function createActionSubmitters(params: ActionSubmitterParams) {
  const submitConfirm = () => {
    const state = params.confirmState();
    if (state) void params.runAction(state.action, () => params.dialogs.setConfirmState(null));
  };

  const submitPrompt = (code: string) => {
    const state = params.promptState();
    if (state) {
      void params.runAction(
        () => state.action(code),
        () => params.dialogs.setPromptState(null),
      );
    }
  };

  const submitPayBonus = (payload: CompletePayBonusPayload) => {
    const target = params.payBonusTarget();
    const completePay = params.getDesktopClient().clients.completeBonusPayment;
    if (!target) return;
    void params.runAction(
      () => completePay.mutate({ bonusId: target.id, ...payload }),
      () => params.dialogs.setPayBonusTarget(null),
    );
  };

  const submitCreditBonus = (payload: UseCreditBonusPayload) => {
    const target = params.creditBonusTarget();
    const useCredit = params.getDesktopClient().clients.useBonusCredit;
    if (!target) return;
    void params.runAction(
      () => useCredit.mutate({ bonusId: target.id, ...payload }),
      () => params.dialogs.setCreditBonusTarget(null),
    );
  };

  const submitGiftOrder = (targetClientId: string) => {
    const target = params.giftTarget();
    const giftMutation = params.getDesktopClient().clients.giftOrderItemToClient;
    if (!target) return;
    void params.runAction(
      async () => {
        const res = await giftMutation.mutate({
          orderId: target.order.id,
          cartIndex: target.entry.index,
          targetClientId,
        });
        params.dialogs.setGiftTarget(null);
        params.navigateToClient(res.recipientClientId);
      },
      () => params.dialogs.setGiftTarget(null),
    );
  };

  return { submitConfirm, submitPrompt, submitPayBonus, submitCreditBonus, submitGiftOrder };
}

function createClientActionDialogs() {
  const [confirmState, setConfirmState] = createSignal<ConfirmDialogState | null>(null);
  const [promptState, setPromptState] = createSignal<PromptCodeDialogState | null>(null);
  const [payBonusTarget, setPayBonusTarget] = createSignal<DesktopClientBonus | null>(null);
  const [creditBonusTarget, setCreditBonusTarget] = createSignal<DesktopClientBonus | null>(null);
  const [giftTarget, setGiftTarget] = createSignal<GiftOrderActionTarget | null>(null);
  const [actionBusy, setActionBusy] = createSignal(false);
  const [actionError, setActionError] = createSignal<string | null>(null);

  const setters: ActionDialogSetters = {
    setActionError,
    setConfirmState,
    setPromptState,
    setPayBonusTarget,
    setCreditBonusTarget,
    setGiftTarget,
  };

  return {
    state: {
      confirmState,
      promptState,
      payBonusTarget,
      creditBonusTarget,
      giftTarget,
      actionBusy,
      actionError,
    },
    closers: {
      closeConfirm: () => setConfirmState(null),
      closePrompt: () => setPromptState(null),
      closePayBonus: () => setPayBonusTarget(null),
      closeCreditBonus: () => setCreditBonusTarget(null),
      closeGiftTarget: () => setGiftTarget(null),
    },
    setActionBusy,
    setters,
  };
}

function createActionRunner(params: {
  actionBusy: Accessor<boolean>;
  setActionBusy: Setter<boolean>;
  setActionError: Setter<string | null>;
  refreshWorkspace: () => Promise<void>;
}) {
  return async (fn: () => Promise<unknown>, onSuccessClose: () => void) => {
    if (params.actionBusy()) return;
    params.setActionBusy(true);
    params.setActionError(null);
    try {
      await fn();
      onSuccessClose();
      await params.refreshWorkspace();
    } catch (err) {
      params.setActionError(err instanceof Error ? err.message : "Error al ejecutar la acción.");
    } finally {
      params.setActionBusy(false);
    }
  };
}

function createDeleteClientHandler(
  params: CreateClientActionsParams,
  dialogs: ActionDialogSetters,
) {
  return () => {
    const current = params.client();
    if (!current || current.inactive) return;
    const fullName = [current.name, current.surname].filter(Boolean).join(" ").trim();
    openConfirmActionDialog(dialogs, {
      title: "¿Eliminar el cliente?",
      message: `¿Estás seguro que quieres eliminar el cliente "${fullName}"?`,
      confirmLabel: "Eliminar",
      danger: true,
      action: async () => {
        const deleted = await params.getDesktopClient().clients.delete.mutate({ id: current.id });
        params.setClient(deleted);
        params.clearCart();
        params.onClientUpdated?.(deleted);
      },
    });
  };
}

export function createClientActions(params: CreateClientActionsParams) {
  const dialogs = createClientActionDialogs();
  const runAction = createActionRunner({
    actionBusy: dialogs.state.actionBusy,
    setActionBusy: dialogs.setActionBusy,
    setActionError: dialogs.setters.setActionError,
    refreshWorkspace: params.refreshWorkspace,
  });

  const onDeleteClient = createDeleteClientHandler(params, dialogs.setters);
  const bonusHandlers = createBonusActionHandlers(params.getDesktopClient, dialogs.setters);
  const orderHandlers = createOrderActionHandlers(params.getDesktopClient, dialogs.setters);
  const submitters = createActionSubmitters({
    getDesktopClient: params.getDesktopClient,
    confirmState: dialogs.state.confirmState,
    promptState: dialogs.state.promptState,
    payBonusTarget: dialogs.state.payBonusTarget,
    creditBonusTarget: dialogs.state.creditBonusTarget,
    giftTarget: dialogs.state.giftTarget,
    dialogs: dialogs.setters,
    runAction,
    navigateToClient: params.navigateToClient,
  });

  return {
    ...dialogs.state,
    ...dialogs.closers,
    onDeleteClient,
    bonusHandlers,
    orderHandlers,
    submitters,
  };
}

export type ClientActionsController = ReturnType<typeof createClientActions>;
