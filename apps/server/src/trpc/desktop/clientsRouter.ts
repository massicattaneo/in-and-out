import {
  apiError,
  desktopAtRiskClientsInputSchema,
  desktopClientCreateInputSchema,
  desktopClientDeleteInputSchema,
  desktopClientDetailInputSchema,
  desktopClientsPageInputSchema,
  desktopClientUpdateInputSchema,
  unwrapOrThrowTRPC,
} from "@in-and-out/domain";
import { errAsync, okAsync } from "neverthrow";
import { fetchDesktopClientWorkspace } from "../../repositories/desktopClientWorkspace.js";
import {
  createDesktopClient,
  deleteDesktopClient,
  fetchDesktopAtRiskClients,
  fetchDesktopClientById,
  fetchDesktopClientsPage,
  updateDesktopClient,
} from "../../repositories/desktopClients.js";
import { fromMongoPromise } from "../helpers.js";
import { desktopCenterProcedure, router } from "../trpc.js";
import { desktopClientBillingProcedures } from "./clientBillingProcedures.js";
import { desktopClientWorkspaceProcedures } from "./clientWorkspaceProcedures.js";

export const desktopClientsRouter = router({
  atRisk: desktopCenterProcedure
    .input(desktopAtRiskClientsInputSchema.optional())
    .query(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "atRiskClients",
            execute: ({ mongodb, desktopUser }) =>
              fromMongoPromise(
                fetchDesktopAtRiskClients(mongodb, desktopUser, { range: input?.range }),
                "Failed to load at-risk clients",
              ),
          })
          .run()
          .map(({ atRiskClients }) => atRiskClients),
      );
    }),
  list: desktopCenterProcedure
    .input(desktopClientsPageInputSchema.optional())
    .query(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "clientsPage",
            execute: ({ mongodb }) =>
              fromMongoPromise(
                fetchDesktopClientsPage(mongodb, {
                  offset: input?.offset,
                  limit: input?.limit,
                  search: input?.search,
                }),
                "Failed to load clients",
              ),
          })
          .run()
          .map(({ clientsPage }) => clientsPage),
      );
    }),
  byId: desktopCenterProcedure.input(desktopClientDetailInputSchema).query(({ ctx, input }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "clientDetail",
          execute: ({ mongodb }) =>
            fromMongoPromise(
              fetchDesktopClientById(mongodb, input.id),
              "Failed to load client details",
            ).andThen((client) =>
              client
                ? okAsync(client)
                : errAsync(
                    apiError({
                      code: "NOT_FOUND",
                      message: "Cliente no encontrado",
                      service: "desktop-clients",
                    }),
                  ),
            ),
        })
        .run()
        .map(({ clientDetail }) => clientDetail),
    );
  }),
  create: desktopCenterProcedure
    .input(desktopClientCreateInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "createClient",
            execute: ({ mongodb, desktopUser }) => createDesktopClient(mongodb, desktopUser, input),
          })
          .run()
          .map(({ createClient }) => createClient),
      );
    }),
  update: desktopCenterProcedure
    .input(desktopClientUpdateInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "updateClient",
            execute: ({ mongodb }) =>
              fromMongoPromise(
                updateDesktopClient(mongodb, input),
                "Failed to update client details",
              ).andThen((client) =>
                client
                  ? okAsync(client)
                  : errAsync(
                      apiError({
                        code: "NOT_FOUND",
                        message: "Cliente no encontrado",
                        service: "desktop-clients",
                      }),
                    ),
              ),
          })
          .run()
          .map(({ updateClient }) => updateClient),
      );
    }),
  delete: desktopCenterProcedure
    .input(desktopClientDeleteInputSchema)
    .mutation(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "deleteClient",
            execute: ({ mongodb }) =>
              fromMongoPromise(
                deleteDesktopClient(mongodb, input.id),
                "Failed to delete client",
              ).andThen((client) =>
                client
                  ? okAsync(client)
                  : errAsync(
                      apiError({
                        code: "NOT_FOUND",
                        message: "Cliente no encontrado",
                        service: "desktop-clients",
                      }),
                    ),
              ),
          })
          .run()
          .map(({ deleteClient }) => deleteClient),
      );
    }),
  workspace: desktopCenterProcedure
    .input(desktopClientDetailInputSchema)
    .query(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "clientWorkspace",
            execute: ({ mongodb, desktopUser }) =>
              fromMongoPromise(
                fetchDesktopClientWorkspace(mongodb, desktopUser, input.id),
                "Failed to load client workspace",
              ).andThen((workspace) =>
                workspace
                  ? okAsync(workspace)
                  : errAsync(
                      apiError({
                        code: "NOT_FOUND",
                        message: "Cliente no encontrado",
                        service: "desktop-clients",
                      }),
                    ),
              ),
          })
          .run()
          .map(({ clientWorkspace }) => clientWorkspace),
      );
    }),
  ...desktopClientWorkspaceProcedures,
  ...desktopClientBillingProcedures,
});
