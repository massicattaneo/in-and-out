# Banco Sabadell / PAYCOMET Checkout

> **Status:** Implemented  
> **Related:** [Architecture Overview](./architecture.md) · [Web SSR & Hosting](./web-ssr.md)

---

## 1. Overview

Online checkout supports **Banco Sabadell / PAYCOMET** card payments only, using PAYCOMET **JET-IFRAME** for PCI-compliant card tokenization in the browser and PAYCOMET REST APIs (`/v1/cards`, `/v1/payments`, `/v1/payments/{order}/info`) on the server.

- **Web routes:** `/es/cesta` (Spanish) and `/en/checkout` (English), with 301 redirects from `/cesta`, `/checkout`, `/es/checkout`, `/bag`, `/cart`.
- **tRPC endpoints (`apps/server/src/trpc/router.ts`):**
  - `checkout.config`: returns gateway availability, public `jetId`, `iframeUrl`, `freeShippingThresholdEur`, `shippingFeeEur`, and `testMode`.
  - `checkout.quote`: computes authoritative server-side totals, promotions, bonus pack discounts, shipping, and restricted-product auth requirements.
- **HTTP endpoints (`apps/server/src/routes/sabadellCheckout.ts`):**
  - `POST /api/sabadell/checkout`: validates payload & origin, creates an unpaid `orders` document, tokenizes & executes purchase via PAYCOMET, and redirects either to `challengeUrl` (3DS) or `urlOk`.
  - `POST /api/sabadell/confirm`: verifies the order server-to-server via `sabadell.orderInfo(orderId)`, transitions `payed: false -> true` atomically, records `cash`, and emails confirmation + Gift PDFs.
  - `POST /api/sabadell/notify`: PAYCOMET IPN/webhook handler (verifies SHA-512 signature when configured and re-verifies payment status via `orderInfo`).

---

## 2. Environment Configuration

Add the following variables to `apps/server/.env.local` (for local development and `start:unified`) or in your hosting environment in production (see [apps/server/.env.example](../apps/server/.env.example)):

```dotenv
# Required to enable Sabadell checkout
SABADELL_API_KEY=<PAYCOMET-API-TOKEN>
SABADELL_TERMINAL=<terminal number, e.g. 58952 in sandbox or 58951 in live>
SABADELL_JET_ID=<PAYCOMET JET-IFRAME ID>

# Recommended for PAYCOMET webhook SHA-512 signature verification (/api/sabadell/notify)
SABADELL_MERCHANT_CODE=<PAYCOMET merchant code>
SABADELL_PASSWORD=<PAYCOMET terminal password>

# Gateway mode flags
SABADELL_TEST_MODE=true
SABADELL_FORCE_NON_SECURE=false
```

Also verify:

- `WEB_ORIGIN` and `CORS_ORIGINS` include the frontend origin (`http://localhost:3000` locally, `https://www.inandoutbelleza.es` in production) so `urlOk`, `urlKo`, and form `Origin` CSRF validation match.
- `BETTER_AUTH_SECRET` is set so HMAC return tokens (`urlOk` / `urlKo`) use a stable secret across server restarts.
- In the **PAYCOMET / Sabadell dashboard**, set the terminal notification webhook URL to `https://<your-domain>/api/sabadell/notify` and ensure your frontend domain is authorized for the configured `SABADELL_JET_ID`.

---

## 3. Security & Validation Controls

1. **Authoritative Server Pricing:** Client-submitted prices and totals are ignored; `computeAuthoritativeOrderQuote` recalculates item prices, active promotions, bonus bundle discounts (`calculateBonusBundlePricing`), gift totals, and `settings`-based shipping from MongoDB, rejecting mismatches (`expectedTotalCents !== totalCents`).
2. **Restricted Brand Auth Gate:** Products requiring login to view prices (e.g. Biologique Recherche) require an authenticated session on checkout submission (`AUTH_REQUIRED`).
3. **CSRF & Anti-Replay:** `POST /api/sabadell/checkout` checks `Origin` / `Referer` against allowed origins and rejects duplicate `checkoutNonce` submissions within the replay window.
4. **3DS & Return Token Hardening:** `challengeUrl` must be `https:`; `urlOk` and `urlKo` carry an HMAC-SHA256 signed `token` verified with `timingSafeEqual` so `/api/sabadell/confirm` cannot be called arbitrarily by guessing an order ID or email.
5. **Gateway Verification & Idempotency:** Confirmation checks `errorCode === 0`, `payment.state === 1`, `payment.response === "OK"`, `order`, `terminal`, `currency === "EUR"`, and `Number(payment.amount) === order.amount` before atomically flipping `payed: false -> true` (`findOneAndUpdate`) and recording a single `cash` entry.
6. **WAF Rate Limiting:** `/api/sabadell/*` routes use the dedicated `"checkout"` WAF rate-limit bucket in `packages/domain/src/security/waf.ts`.

---

## 4. Sandbox Testing Cards (PAYCOMET)

When running with a PAYCOMET sandbox terminal (`SABADELL_TEST_MODE=true`), these test cards were documented in the legacy `SabadelForm.tsx`:

| Flow                      | Card Number        | Expiry (`MM / YY`) | CVV2  | Expected Behavior                                                                                                                |
| ------------------------- | ------------------ | ------------------ | ----- | -------------------------------------------------------------------------------------------------------------------------------- |
| **Direct / Frictionless** | `4539232076648253` | `05 / 25`          | `123` | Completes directly without a 3DS challenge redirect (use a future expiry like `05 / 28` if PAYCOMET sandbox rejects past dates). |
| **3D Secure Challenge**   | `4626134723281831` | `05 / 25`          | `123` | Returns `challengeUrl` and redirects to the PAYCOMET sandbox 3DS verification screen before returning to `urlOk` / `urlKo`.      |
