# Tauri Mobile & Desktop Architecture

> **Status:** Core Architecture Defined — Platform Details TBD  
> **Related:** [Architecture Overview](./architecture.md) | [Authentication Design](./auth.md) | [Web SSR & Code Sharing](./web-ssr.md)

---

## 1. Overview & Tauri Version

Both native applications use **Tauri v2** (`@tauri-apps/cli@^2`, `@tauri-apps/api@^2`, Rust / Cargo `1.92.0`) wrapping a **Vite + SolidJS + Tailwind CSS** client-side SPA (no SSR inside Tauri WebViews):

| App         | Path           | Targets                                            | Users & Views                                                                                                                                                                   |
| ----------- | -------------- | -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Mobile**  | `apps/mobile`  | **iOS & Android**                                  | Single app with role-based views: **Customer** (reuses shared mobile-friendly customer UI from `apps/web`) and **Worker** (staff schedule, appointments, multi-center context). |
| **Desktop** | `apps/desktop` | **macOS & Windows** (for the **3 beauty centers**) | Management console for beauty center staff & admins across the 3 locations.                                                                                                     |

---

## 2. Shared Code & Monorepo Boundaries

To maximize reuse while keeping `apps/web` SSR-safe and Tauri-specific APIs isolated:

- **`packages/ui`**: Shared Tailwind CSS theme/tokens and base SolidJS UI primitives.
- **`packages/customer-ui`**: Shared mobile-friendly customer views, `@solidjs/router` routes, and state — consumed by **both** `apps/web` (SSR + browser) and `apps/mobile` (Tauri customer view).
- **`packages/api-client`**: Shared tRPC client factory (`@trpc/client`) configured via dependency injection (platform `fetch` + auth transport adapter).
- **Platform Adapters (Thin App-Shell Layer):**
  - Shared packages **never** import `@tauri-apps/*` directly.
  - `apps/mobile` and `apps/desktop` inject native implementations (token storage, deep-link OAuth trigger, native notifications/hardware) at app startup via Solid Context / adapter interfaces.

---

## 3. Authentication, OAuth & Secure Token Storage

In Tauri WebViews (`tauri://` / `http://tauri.localhost`), cross-origin cookies are unreliable (especially on iOS `WKWebView`). Therefore, `apps/mobile` and `apps/desktop` authenticate with `apps/server` using **Better Auth Bearer tokens** (see [auth.md](./auth.md)):

### Token Storage

- **Never store auth/session tokens in WebView `localStorage`.**
- Store tokens in native OS credential storage (**iOS Keychain**, **Android Keystore**, **macOS Keychain / Windows Credential Manager**) accessed through Rust / Tauri plugins, keeping secrets out of JS WebView storage where possible.
- Non-sensitive UI preferences (e.g., last selected beauty center, theme) can use `tauri-plugin-store`.

### Google & Apple OAuth Flow (Mobile & Desktop)

1. User initiates Google or Apple Sign-In from the SolidJS UI.
2. Tauri opens the system browser / native auth sheet (`tauri-plugin-opener` / ASWebAuthenticationSession / Android Custom Tab) with PKCE.
3. After OAuth consent on `apps/server`, Better Auth redirects back to a registered custom URI scheme or Universal/App Link (`tauri-plugin-deep-link`, statically configured in `tauri.conf.json`).
4. On desktop, `tauri-plugin-single-instance` ensures the existing app window intercepts the deep-link callback instead of spawning a second instance.
5. The app exchanges the callback code for a Better Auth **Bearer token**, persists it in OS secure storage, and attaches `Authorization: Bearer <token>` to all tRPC and auth requests.

_(Implementation choice TBD: evaluate `@daveyplate/better-auth-tauri` + `tauri-plugin-better-auth` vs. a minimal first-party Rust deep-link + OS keyring integration.)_

---

## 4. Native Capabilities: Push Notifications

- **Remote Push Notifications (`apps/mobile` — iOS & Android):**
  - Since Tauri's official `@tauri-apps/plugin-notification` handles local notifications only, remote push notifications will use a dedicated Tauri v2 push plugin (e.g., `tauri-plugin-push-notifications` or equivalent APNs/FCM plugin) wired behind the mobile platform adapter.
  - **iOS (APNs):** Requires Apple Push Notifications capability in Xcode (`src-tauri/gen/apple`) and APNs credentials/keys.
  - **Android (FCM):** Requires Firebase Cloud Messaging (`google-services.json` in `src-tauri/gen/android/app/`) and FCM server credentials.
  - **Backend (`apps/server`):** Store per-user / per-device push tokens (with platform `ios` | `android` and role/center metadata) in MongoDB, expose a tRPC device-registration endpoint, and handle notification tap deep links (`drain-then-arm` / cold-start routing).
- **Local / Desktop Notifications (`apps/desktop` — macOS & Windows):**
  - Can optionally use `@tauri-apps/plugin-notification` for local alerts (e.g., new bookings or schedule updates) if needed alongside real-time server events.

---

## 5. Open Tauri Details (TBD)

1. **Signing & Store Distribution:**
   - `apps/mobile`: Apple Developer & Google Play signing, Apple Sign-In + Push Notifications entitlements.
   - `apps/desktop`: macOS notarization / Windows code signing and auto-update (`tauri-plugin-updater`) for the 3 beauty centers.
2. **Legacy Hardware / Features Audit:** Audit `../in-and-out-belleza` (notably `apps/center` and `chromecast.js`) to determine if receipt printers, Chromecast, or other local integrations are still needed.
3. **Better Auth Tauri Integration:** Choose between community `tauri-plugin-better-auth` vs. a small custom Rust `keyring` + `tauri-plugin-deep-link` + `tauri-plugin-opener` handler.
4. **Push Delivery Library on `apps/server`:** Choose server-side APNs/FCM SDK (e.g., `firebase-admin` for FCM + HTTP/2 APNs or FCM for both iOS & Android).
