import {
  adminHolidaySummaryInputSchema,
  adminHourBookInputSchema,
  adminSendWorkerAppGuideInputSchema,
  adminSendWorktimeReminderInputSchema,
  adminSendWorktimeReminderOutputSchema,
  adminWorktimeSummaryInputSchema,
  apiError,
  COMPANY_FISCAL_INFO,
  createAdminWorkerInputSchema,
  deleteAdminWorkerInputSchema,
  listAdminWorkersInputSchema,
  unwrapOrThrowTRPC,
  updateAdminWorkerInputSchema,
} from "@in-and-out/domain";
import { errAsync, ResultAsync } from "neverthrow";
import { buildWorkerWorktimeReminderEmailMessage } from "../../auth/mailer.js";
import {
  getAdminHolidaySummary,
  getAdminHourBook,
  getAdminWorktimeSummary,
} from "../../repositories/adminHr.js";
import {
  createAdminWorker,
  listAdminWorkers,
  sendWorkerAppGuideEmails,
  softDeleteAdminWorker,
  updateAdminWorker,
} from "../../repositories/adminWorkers.js";
import { fromMongoPromise } from "../helpers.js";
import { desktopAdminProcedure, router } from "../trpc.js";

export const adminWorkersRouter = router({
  list: desktopAdminProcedure.input(listAdminWorkersInputSchema).query(({ ctx, input }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "workersList",
          execute: ({ mongodb }) =>
            fromMongoPromise(listAdminWorkers(mongodb, input), "Failed to load workers"),
        })
        .run()
        .map(({ workersList }) => workersList),
    );
  }),
  create: desktopAdminProcedure.input(createAdminWorkerInputSchema).mutation(({ ctx, input }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "createdWorker",
          execute: ({ mongodb }) => createAdminWorker(mongodb, input),
        })
        .run()
        .map(({ createdWorker }) => createdWorker),
    );
  }),
  update: desktopAdminProcedure.input(updateAdminWorkerInputSchema).mutation(({ ctx, input }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "updatedWorker",
          execute: ({ mongodb }) => updateAdminWorker(mongodb, input),
        })
        .run()
        .map(({ updatedWorker }) => updatedWorker),
    );
  }),
  delete: desktopAdminProcedure.input(deleteAdminWorkerInputSchema).mutation(({ ctx, input }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "deletedWorker",
          execute: ({ mongodb }) => softDeleteAdminWorker(mongodb, input.id),
        })
        .run()
        .map(({ deletedWorker }) => deletedWorker),
    );
  }),
  sendAppGuide: desktopAdminProcedure
    .input(adminSendWorkerAppGuideInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "guideResult",
            execute: ({ mongodb }) =>
              sendWorkerAppGuideEmails(mongodb, input, {
                mailer: ctx.invoiceRequestMailer ?? ctx.mailer,
                replyTo: ctx.emailInvoices?.info?.user?.trim() || COMPANY_FISCAL_INFO.defaultReplyTo,
              }),
          })
          .run()
          .map(({ guideResult }) => guideResult),
      );
    }),
});

export const adminHrRouter = router({
  holidaySummary: desktopAdminProcedure
    .input(adminHolidaySummaryInputSchema)
    .query(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "holidaySummary",
            execute: ({ mongodb }) =>
              fromMongoPromise(
                getAdminHolidaySummary(mongodb, input),
                "Failed to load holiday summary",
              ),
          })
          .run()
          .map(({ holidaySummary }) => holidaySummary),
      );
    }),
  worktimeSummary: desktopAdminProcedure
    .input(adminWorktimeSummaryInputSchema)
    .query(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "worktimeSummary",
            execute: ({ mongodb }) =>
              fromMongoPromise(
                getAdminWorktimeSummary(mongodb, input),
                "Failed to load worktime summary",
              ),
          })
          .run()
          .map(({ worktimeSummary }) => worktimeSummary),
      );
    }),
  hourBook: desktopAdminProcedure.input(adminHourBookInputSchema).query(({ ctx, input }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "hourBook",
          execute: ({ mongodb }) =>
            fromMongoPromise(getAdminHourBook(mongodb, input), "Failed to load hour book"),
        })
        .run()
        .map(({ hourBook }) => hourBook),
    );
  }),
  sendWorktimeReminder: desktopAdminProcedure
    .input(adminSendWorktimeReminderInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "reminderResult",
            execute: () => {
              const mailer = ctx.invoiceRequestMailer ?? ctx.mailer;
              if (!mailer) {
                return errAsync(
                  apiError({
                    code: "INTERNAL_SERVER_ERROR",
                    service: "admin-hr",
                    message: "El servicio de correo no está disponible.",
                  }),
                );
              }
              const replyTo =
                ctx.emailInvoices?.info?.user?.trim() || COMPANY_FISCAL_INFO.defaultReplyTo;
              const payload = buildWorkerWorktimeReminderEmailMessage({
                email: input.recipientEmail,
                subject: input.subject,
                bodyText: input.bodyText,
                replyTo,
              });
              return ResultAsync.fromPromise(
                mailer.sendEmail(payload).then(() =>
                  adminSendWorktimeReminderOutputSchema.parse({
                    sentTo: input.recipientEmail,
                    sentAt: Date.now(),
                  }),
                ),
                (error) =>
                  apiError({
                    code: "INTERNAL_SERVER_ERROR",
                    service: "admin-hr",
                    message: "No se pudo enviar el correo recordatorio.",
                    originalError: error,
                  }),
              );
            },
          })
          .run()
          .map(({ reminderResult }) => reminderResult),
      );
    }),
});
