import {
  adminClientPortfolioInputSchema,
  adminDemandHeatmapInputSchema,
  adminStatisticsOverviewInputSchema,
  unwrapOrThrowTRPC,
} from "@in-and-out/domain";
import { getAdminClientPortfolio } from "../../repositories/adminClients.js";
import { getAdminDashboardOverview } from "../../repositories/adminDashboard.js";
import {
  getAdminDemandHeatmap,
  getAdminStatisticsOverview,
} from "../../repositories/adminStatistics.js";
import { fromMongoPromise } from "../helpers.js";
import { desktopAdminProcedure, router } from "../trpc.js";

export const adminStatisticsRouter = router({
  overview: desktopAdminProcedure
    .input(adminStatisticsOverviewInputSchema)
    .query(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "statisticsOverview",
            execute: ({ mongodb }) =>
              fromMongoPromise(
                getAdminStatisticsOverview(mongodb, input),
                "Failed to load statistics overview",
              ),
          })
          .run()
          .map(({ statisticsOverview }) => statisticsOverview),
      );
    }),
  demandHeatmap: desktopAdminProcedure
    .input(adminDemandHeatmapInputSchema)
    .query(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "demandHeatmap",
            execute: ({ mongodb }) =>
              fromMongoPromise(
                getAdminDemandHeatmap(mongodb, input),
                "Failed to load demand heatmap",
              ),
          })
          .run()
          .map(({ demandHeatmap }) => demandHeatmap),
      );
    }),
});

export const adminDashboardRouter = router({
  overview: desktopAdminProcedure.query(({ ctx }) => {
    return unwrapOrThrowTRPC(
      ctx.orchestrator
        .step({
          name: "dashboardOverview",
          execute: ({ mongodb }) =>
            fromMongoPromise(
              getAdminDashboardOverview(mongodb),
              "Failed to load dashboard overview",
            ),
        })
        .run()
        .map(({ dashboardOverview }) => dashboardOverview),
    );
  }),
});

export const adminClientsRouter = router({
  portfolio: desktopAdminProcedure
    .input(adminClientPortfolioInputSchema)
    .query(({ ctx, input }) => {
      return unwrapOrThrowTRPC(
        ctx.orchestrator
          .step({
            name: "clientPortfolio",
            execute: ({ mongodb }) =>
              fromMongoPromise(
                getAdminClientPortfolio(mongodb, input),
                "Failed to load client portfolio statistics",
              ),
          })
          .run()
          .map(({ clientPortfolio }) => clientPortfolio),
      );
    }),
});
