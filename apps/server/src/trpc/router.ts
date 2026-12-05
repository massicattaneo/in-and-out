import { TRPCError } from "@trpc/server";
import { listPublicCenters } from "../repositories/centers.js";
import { publicProcedure, router } from "./trpc.js";

export const appRouter = router({
  health: router({
    check: publicProcedure.query(() => ({
      ok: true as const,
    })),
  }),
  centers: router({
    list: publicProcedure.query(async ({ ctx }) => {
      if (!ctx.db) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Database connection unavailable",
        });
      }
      return listPublicCenters(ctx.db);
    }),
  }),
});

export type AppRouter = typeof appRouter;
