import type { DesktopApiClient } from "@in-and-out/api-client";
import type { DesktopClientDetail, DesktopClientWorkspaceResponse } from "@in-and-out/domain";
import { Show } from "solid-js";
import { CashEntryModal } from "../CashEntryModal";
import {
  CompletePayBonusModal,
  ConfirmActionDialog,
  GiftOrderToClientModal,
  PromptCodeDialog,
  UseCreditBonusModal,
} from "../ClientActionDialogs";
import { ClientFormModal } from "../ClientFormModal";
import { ClientSaleModal, type ClientSaleModalConfig } from "../ClientSaleModal";
import { getMadridDateTimeParts } from "../cashDateUtils";
import type { ClientActionsController } from "./createClientActions";

type EditableCenter = DesktopClientWorkspaceResponse["editableCenters"][number];

export interface ClientDetailModalsProps {
  clientId: string;
  client: DesktopClientDetail | null;
  editableCenters: EditableCenter[];
  desktopClient: DesktopApiClient;
  editOpen: boolean;
  cashModalOpen: boolean;
  saleModalConfig: ClientSaleModalConfig | null;
  actions: ClientActionsController;
  onCloseEdit: () => void;
  onClientSaved: (updated: DesktopClientDetail) => void;
  onCloseCashModal: () => void;
  onCashSaved: () => void;
  onCloseSaleModal: () => void;
  onSaleCompleted: (clearedCart: boolean) => void;
}

function ClientActionModals(props: {
  desktopClient: DesktopApiClient;
  editableCenters: EditableCenter[];
  actions: ClientActionsController;
}) {
  return (
    <>
      <ConfirmActionDialog
        open={Boolean(props.actions.confirmState())}
        title={props.actions.confirmState()?.title ?? ""}
        message={props.actions.confirmState()?.message ?? ""}
        confirmLabel={props.actions.confirmState()?.confirmLabel}
        danger={props.actions.confirmState()?.danger}
        busy={props.actions.actionBusy()}
        error={props.actions.actionError()}
        onClose={props.actions.closeConfirm}
        onConfirm={props.actions.submitters.submitConfirm}
      />

      <PromptCodeDialog
        open={Boolean(props.actions.promptState())}
        title={props.actions.promptState()?.title ?? ""}
        message={props.actions.promptState()?.message ?? ""}
        busy={props.actions.actionBusy()}
        error={props.actions.actionError()}
        onClose={props.actions.closePrompt}
        onSubmit={props.actions.submitters.submitPrompt}
      />

      <CompletePayBonusModal
        open={Boolean(props.actions.payBonusTarget())}
        defaultAmount={props.actions.payBonusTarget()?.remainingAmountToPay ?? 0}
        editableCenters={props.editableCenters}
        busy={props.actions.actionBusy()}
        error={props.actions.actionError()}
        onClose={props.actions.closePayBonus}
        onSubmit={props.actions.submitters.submitPayBonus}
      />

      <UseCreditBonusModal
        open={Boolean(props.actions.creditBonusTarget())}
        busy={props.actions.actionBusy()}
        error={props.actions.actionError()}
        onClose={props.actions.closeCreditBonus}
        onSubmit={props.actions.submitters.submitCreditBonus}
      />

      <GiftOrderToClientModal
        open={Boolean(props.actions.giftTarget())}
        itemTitle={props.actions.giftTarget()?.entry.title ?? ""}
        desktopClient={props.desktopClient}
        busy={props.actions.actionBusy()}
        error={props.actions.actionError()}
        onClose={props.actions.closeGiftTarget}
        onConfirm={props.actions.submitters.submitGiftOrder}
      />
    </>
  );
}

export function ClientDetailModals(props: ClientDetailModalsProps) {
  return (
    <>
      <ClientFormModal
        open={props.editOpen}
        mode="edit"
        client={props.client}
        desktopClient={props.desktopClient}
        onClose={() => props.onCloseEdit()}
        onSaved={(updated) => props.onClientSaved(updated)}
      />

      <Show when={props.client}>
        {(detail) => (
          <CashEntryModal
            open={props.cashModalOpen}
            mode="create"
            selectedDate={getMadridDateTimeParts().dateStr}
            client={{
              id: detail().id,
              name: detail().name,
              surname: detail().surname,
              tel: detail().tel,
              email: detail().email,
              user: detail().user,
            }}
            editableCenters={props.editableCenters.map((c) => ({
              ...c,
              color: "#cdfaff",
            }))}
            desktopClient={props.desktopClient}
            onClose={() => props.onCloseCashModal()}
            onSaved={() => props.onCashSaved()}
          />
        )}
      </Show>

      <ClientSaleModal
        open={Boolean(props.saleModalConfig)}
        config={props.saleModalConfig}
        clientId={props.clientId}
        editableCenters={props.editableCenters}
        desktopClient={props.desktopClient}
        onClose={() => props.onCloseSaleModal()}
        onCompleted={(clearedCart) => props.onSaleCompleted(clearedCart)}
      />

      <ClientActionModals
        desktopClient={props.desktopClient}
        editableCenters={props.editableCenters}
        actions={props.actions}
      />
    </>
  );
}
