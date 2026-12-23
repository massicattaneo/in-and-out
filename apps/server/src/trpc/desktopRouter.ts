import { desktopAuthRouter } from "./desktop/authRouter.js";
import { desktopBookingsRouter } from "./desktop/bookingsRouter.js";
import { desktopCashRouter } from "./desktop/cashRouter.js";
import { desktopClientsRouter } from "./desktop/clientsRouter.js";
import { desktopOrdersRouter } from "./desktop/ordersRouter.js";
import { desktopCentersRouter, desktopWorkersRouter } from "./desktop/studioRouter.js";
import { publicProcedure, router } from "./trpc.js";

/**
 * Separate tRPC router dedicated to the beauty center desktop application (`apps/desktop`).
 * Mounted independently at `/trpc-desktop` with OTP-only staff authentication mirroring legacy `serverInfo.ts`.
 */
export const desktopRouter = router({
  health: publicProcedure.query(() => ({
    ok: true,
    service: "in-and-out-desktop",
  })),
  auth: desktopAuthRouter,
  centers: desktopCentersRouter,
  workers: desktopWorkersRouter,
  clients: desktopClientsRouter,
  bookings: desktopBookingsRouter,
  cash: desktopCashRouter,
  orders: desktopOrdersRouter,
});

export type DesktopRouter = typeof desktopRouter;
