# Authentication & Authorization Design

> **Status:** Decided (Core Strategy) — Implementation Details TBD  
> **Related:** [Architecture Overview](./architecture.md)

---

## 1. Selected Solution

Authentication and session management will be handled by **Better Auth (`better-auth`)**, running **100% self-hosted** inside `apps/server` (Node.js + Hono.js) and backed by our own **MongoDB** database.

- **No external auth SaaS:** User credentials, sessions, accounts, and memberships reside in our MongoDB instance with zero third-party auth vendor lock-in or per-user fees.
- **Database integration:** `@better-auth/mongo-adapter` using the official `mongodb` driver pinned to `6.9.0` (initialized **without** `{ client }` because MongoDB 3.6 does not support multi-document transactions — see [Database Design](./database.md)).
- **Server integration:** Mounted on Hono.js inside `apps/server`, with session resolution wired into the **tRPC context** so every procedure receives typed `user`, `session`, `role`, and active center context.

---

## 2. Supported Login Methods

1. **Email + Password** (built-in)
   - Standard registration, login, email verification, and password reset flows.
2. **OTP (One-Time Password)**
   - **Email OTP** via Better Auth `emailOTP` plugin (uses our configured SMTP/email transport).
   - _TBD:_ Confirm whether **Phone/SMS OTP** (`phoneNumber` plugin) is also required (note: SMS delivery requires an external SMS gateway).
3. **OAuth Social Login**
   - **Google** (Google Cloud OAuth credentials)
   - **Apple** (Apple Developer Sign in with Apple credentials)
   - _Note for Tauri (`apps/mobile`):_ OAuth flows in native apps will use system browser + custom URL scheme / deep-link callback to exchange credentials cleanly without webview restrictions.

---

## 3. Transport Strategy Across Clients

Because our clients run in different environments, `apps/server` supports a **dual-transport session model** with Better Auth:

| Client         | Environment                             | Auth Transport                                 | Notes                                                                                                                  |
| -------------- | --------------------------------------- | ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `apps/web`     | SolidJS SSR (Browser)                   | **HttpOnly Cookies**                           | Allows the SSR server to read the session on initial request without hydration flicker, with CSRF protection.          |
| `apps/mobile`  | Tauri Mobile (iOS / Android)            | **Bearer Token** (Better Auth `bearer` plugin) | Avoids cross-origin `WKWebView`/Android WebView cookie issues; token persisted in native secure storage / OS keychain. |
| `apps/center` | Browser SPA (static, `/center/*`) | **Bearer Token** (Better Auth `bearer` plugin) | Same-origin API calls from the unified server; token persisted in `localStorage`.                             |
| `apps/worker` | Browser SPA (static, `/worker/*`) | **Bearer Token** (Better Auth `bearer` plugin) | Same-origin API calls from the unified server; token persisted in `localStorage` (separate key from center).  |

---

## 4. Multi-Center Account & Role Model

The platform serves **3 beauty centers**, with distinct account scoping by user type:

### Customers

- **Single global account:** A customer registers once and uses the same account across all 3 beauty centers (both in `apps/web` and `apps/mobile`).
- Customers do not belong to a single center; bookings, preferences, and history can span any of the 3 centers.

### Workers & Center Staff / Admins

- **Multi-center membership:** A worker or admin can operate in **one or more** of the 3 beauty centers (many-to-many user ↔ center relationship).
- **Center-scoped authorization:** Permissions and operational views are scoped to the user's assigned centers (with an active center context when operating in `apps/mobile` worker views or `apps/center`).
- _Implementation note:_ Can be modeled with Better Auth's **Organization** plugin (mapping each beauty center as an organization with center-level roles such as `admin` / `worker`) or a dedicated `center_memberships` collection validated in tRPC middleware. Exact schema and role matrix to be finalized after reviewing `../in-and-out-belleza`.

---

## 5. Open Auth Details (TBD)

- Confirm OTP delivery channel(s): **Email OTP only** vs. **Email + SMS OTP**.
- Choose transactional email / SMTP transport for verification, password reset, and Email OTP.
- Define exact role & permission matrix (`customer`, `worker`, `center_admin`, `super_admin` / owner) after auditing `../in-and-out-belleza`.
- Define Tauri deep-link scheme and secure token storage plugin for `apps/mobile`.
- Configure Better Auth rate limiting, session TTL, and token rotation policies.
