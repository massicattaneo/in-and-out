# Web Application: SolidJS SSR, Mobile-Friendly UI & Hosting Design

> **Status:** Decided  
> **Related:** [Architecture Overview](./architecture.md) | [Authentication Design](./auth.md) | [Database Design](./database.md)

---

## 1. Scope & Selected SSR Approach

- **SSR Scope:** Server-Side Rendering applies **exclusively to `apps/web`** (the customer-facing web application). `apps/mobile` is a Tauri application rendered purely client-side inside native WebViews; `apps/center` and `apps/worker` are client-only Vite SPAs served as static assets by the unified server under `/center/*` and `/worker/*`.
- **Selected SSR Stack (Option A):** **Custom Vite + SolidJS SSR + Hono** (`vite-plugin-solid` with `ssr: true`, `@solidjs/router`, and Solid's `renderToStringAsync` / `renderToStream`), served via a Hono HTTP entry point (`entry-server.tsx` / `entry-client.tsx`).

### Why Option A Was Chosen

1. **100% stack parity across `apps/web`, `apps/mobile`, and `apps/center`:** All SolidJS frontends share the exact same Vite + SolidJS + `@solidjs/router` + Tailwind CSS + tRPC toolchain, without introducing SolidStart's Nitro or `"use server"` abstractions alongside `apps/server`.
2. **SSR with Better Auth Cookies:** On initial request, the Hono SSR handler forwards/reads the `HttpOnly` session cookie so authenticated customer views render on the server without hydration flicker.
3. **Full HTTP Control:** Clean integration with Hono middleware, caching headers, and Vite asset manifests.

---

## 2. Mobile-Friendly Web & Shared Code with `apps/mobile`

- **Mobile-First Responsive Design:** `apps/web` must be **mobile-friendly** (responsive Tailwind CSS breakpoints, touch-friendly controls, mobile viewport and navigation patterns).
- **Unified Customer Experience (`apps/web` ↔ `apps/mobile`):** The customer experience inside `apps/mobile` (Tauri Mobile) is functionally and visually equivalent to the mobile view of `apps/web`. Therefore, **customer pages, UI components, Tailwind design tokens, routes, and tRPC hooks will live in shared workspace packages** and be reused directly by both `apps/web` and `apps/mobile`.

### SSR-Safe Code-Sharing Rules

To ensure shared customer components run cleanly in **both** `apps/web` (Node.js SSR + browser) and `apps/mobile` (Tauri WebView):

1. **No direct `@tauri-apps/*` imports in shared customer UI packages:** Native mobile capabilities (secure token storage, deep links, push/notifications, haptics) and auth transport (`cookie` vs. `bearer`) must be injected via thin platform adapter interfaces/Solid Context providers by each app shell (`apps/web` vs. `apps/mobile`).
2. **SSR-safe browser APIs:** Avoid top-level access to `window`, `document`, `localStorage`, or `navigator` in shared modules; guard browser-only logic inside `onMount` or `isServer` checks (`solid-js/web`).
3. **Role separation in `apps/mobile`:** `apps/mobile` mounts the shared customer routes/views for customers and adds worker-specific routes/views for staff, selected dynamically from the authenticated user's role.

---

## 3. Selected Web Hosting Topology: Separate Deployment

- **Topology:** `apps/server` and `apps/web` run as **separate services / processes** (either two separate EvenNode apps or `apps/server` on EvenNode and `apps/web` on a separate host).
- **EvenNode Process Model Note:** On EvenNode, multi-process scaling inside a single app runs multiple load-balanced instances of the _same_ entrypoint behind one `process.env.PORT`. Therefore, keeping `apps/server` and `apps/web` decoupled means deploying them as **separate apps/services**, each binding to its own `process.env.PORT`.
- **Cross-Service Auth & SSR Implications:**
  - **Shared Cookie Domain or Proxy:** Because `apps/web` (SSR + browser) and `apps/server` (Better Auth + tRPC) live on separate origins (e.g., `www.domain.com` and `api.domain.com`), configure Better Auth `crossSubDomainCookies` (`Domain=.domain.com`, `HttpOnly`, `Secure`, `SameSite=Lax`) plus CORS `credentials: true` — **or** proxy `/api/auth/*` and `/trpc/*` through `apps/web`.
  - **SSR Cookie Forwarding:** On incoming SSR requests, `apps/web`'s Hono server forwards the incoming `Cookie` header to `apps/server` so Better Auth session state and authenticated tRPC queries resolve during server rendering.

---

## 4. Open Details (TBD)

1. **Exact `apps/web` Host:** Confirm whether `apps/web` runs as a second EvenNode app or on another Node.js host, and confirm subdomains (`www.*` / `api.*`).
2. **Package Boundaries:** Finalize exact shared package names under `packages/` (e.g., `packages/ui`, `packages/customer-ui`, `packages/api-client`, `packages/domain`).
3. **Domain, Caching & SEO:** Confirm public marketing/catalog pages vs. authenticated booking/profile pages and whether a CDN (e.g., Cloudflare) sits in front of EvenNode.
