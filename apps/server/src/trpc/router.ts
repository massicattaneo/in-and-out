import { createAuthRouter } from "./helpers.js";
import { accountRouter } from "./customer/accountRouter.js";
import { bookingRouter } from "./customer/bookingRouter.js";
import {
  beautyPartiesRouter,
  bonusesRouter,
  centersRouter,
  productsRouter,
  treatmentsRouter,
} from "./customer/catalogRouters.js";
import { checkoutRouter } from "./customer/checkoutRouter.js";
import {
  galleryRouter,
  giftsRouter,
  highlightsRouter,
  newsRouter,
  seasonalRouter,
} from "./customer/contentRouters.js";
import { newsletterRouter } from "./customer/newsletterRouter.js";
import { reviewsRouter } from "./customer/reviewsRouter.js";
import { router } from "./trpc.js";

export const appRouter = router({
  auth: createAuthRouter(),
  account: accountRouter,
  centers: centersRouter,
  treatments: treatmentsRouter,
  bonuses: bonusesRouter,
  beautyParties: beautyPartiesRouter,
  highlights: highlightsRouter,
  news: newsRouter,
  gifts: giftsRouter,
  products: productsRouter,
  booking: bookingRouter,
  reviews: reviewsRouter,
  checkout: checkoutRouter,
  seasonal: seasonalRouter,
  newsletter: newsletterRouter,
  gallery: galleryRouter,
});

export type AppRouter = typeof appRouter;
