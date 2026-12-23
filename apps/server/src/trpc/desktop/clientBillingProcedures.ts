import {
  desktopClientBillDaysInputSchema,
  desktopClientCommunicationsInputSchema,
  desktopPreviewCommunicationInputSchema,
  desktopSaveClientBillInputSchema,
  desktopSendClientBillEmailInputSchema,
  desktopSendCommunicationInputSchema,
  unwrapOrThrowTRPC,
} from "@in-and-out/domain";
import { createBillTokenService } from "../../pdf/billToken.js";
import {
  fetchDesktopClientBillDays,
  saveDesktopClientBill,
  sendDesktopClientBillEmail,
} from "../../repositories/desktopBills.js";
import {
  listClientCommunications,
  renderClientCommunicationPreview,
  sendClientCommunication,
} from "../../repositories/desktopCommunications.js";
import { desktopCenterProcedure } from "../trpc.js";

export const desktopClientBillingProcedures = {
  billDays: desktopCenterProcedure
    .input(desktopClientBillDaysInputSchema)
    .query(({ ctx, input }) => {
      const billTokens = ctx.billTokens ?? createBillTokenService(ctx.authSecret);
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "clientBillDays",
            execute: ({ mongodb }) =>
              fetchDesktopClientBillDays(mongodb, input.clientId, { billTokens }),
          })
          .run()
          .map(({ clientBillDays }) => clientBillDays),
      );
    }),
  saveBillInfo: desktopCenterProcedure
    .input(desktopSaveClientBillInputSchema)
    .mutation(({ ctx, input }) => {
      const billTokens = ctx.billTokens ?? createBillTokenService(ctx.authSecret);
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "saveClientBill",
            execute: ({ mongodb }) => saveDesktopClientBill(mongodb, input, { billTokens }),
          })
          .run()
          .map(({ saveClientBill }) => saveClientBill),
      );
    }),
  sendBillEmail: desktopCenterProcedure
    .input(desktopSendClientBillEmailInputSchema)
    .mutation(({ ctx, input }) => {
      const billTokens = ctx.billTokens ?? createBillTokenService(ctx.authSecret);
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "sendClientBillEmail",
            execute: ({ mongodb }) =>
              sendDesktopClientBillEmail(mongodb, input, {
                billTokens,
                mailer: ctx.mailer,
                apiOrigin: ctx.apiOrigin,
                webOrigin: ctx.webOrigin,
              }),
          })
          .run()
          .map(({ sendClientBillEmail }) => sendClientBillEmail),
      );
    }),
  communications: desktopCenterProcedure
    .input(desktopClientCommunicationsInputSchema)
    .query(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "clientCommunications",
            execute: ({ mongodb }) => listClientCommunications(mongodb, input.clientId),
          })
          .run()
          .map(({ clientCommunications }) => clientCommunications),
      );
    }),
  previewCommunication: desktopCenterProcedure
    .input(desktopPreviewCommunicationInputSchema)
    .query(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "previewCommunication",
            execute: ({ mongodb }) => renderClientCommunicationPreview(mongodb, input),
          })
          .run()
          .map(({ previewCommunication }) => previewCommunication),
      );
    }),
  sendCommunication: desktopCenterProcedure
    .input(desktopSendCommunicationInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "sendCommunication",
            execute: ({ mongodb }) =>
              sendClientCommunication(mongodb, input, {
                mailer: ctx.mailer,
              }),
          })
          .run()
          .map(({ sendCommunication }) => sendCommunication),
      );
    }),
};
