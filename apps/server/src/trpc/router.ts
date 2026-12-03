import { publicProcedure, router } from "./trpc.js";

export const appRouter = router({
  health: router({
    check: publicProcedure.query(() => ({
      ok: true as const,
    })),
  }),
});

export type AppRouter = typeof appRouter;
