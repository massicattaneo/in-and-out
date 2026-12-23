# Testing Strategy: Vitest & Playwright

> **Status:** Decided  
> **Related:** [Architecture Overview](./architecture.md) | [Development Rules](./development-rules.md) | [Monorepo Structure & Tooling](./monorepo.md) | [Web SSR Design](./web-ssr.md) | [Tauri Architecture](./tauri.md)

---

## 1. Testing Pyramid & Tools

The monorepo uses a three-tier automated testing strategy combining **Vitest** (via root `test.projects`) and **Playwright**:

| Layer                             | Runner                                                                          | Scope                                                                                                        | Environment                           |
| --------------------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------- |
| **1. Unit & Backend Integration** | **Vitest**                                                                      | `packages/domain`, `packages/api-client`, `apps/server` (Hono, tRPC, Better Auth, MongoDB `3.6.23`)          | Node.js `24`/`26`                     |
| **2. Component Tests**            | **Vitest Browser Mode** (`@vitest/browser-playwright` + `vitest-browser-solid`) | `packages/ui`, `packages/customer-ui`, SolidJS views across `apps/web`, `apps/mobile`, `apps/center`         | Headless Chromium (real browser DOM)  |
| **3. End-to-End (E2E)**           | **Playwright** (`@playwright/test`)                                             | Full-stack `apps/web` SSR + `apps/server`, plus Vite web-build UI journeys for `apps/mobile` & `apps/center` | Chromium (Desktop + Mobile viewports) |

---

## 2. Unit & Backend Integration Tests (Vitest — Node)

- **Shared Domain & Client Logic (`packages/domain`, `packages/api-client`):**
  - Validate Zod schemas, business rules, role/center permission checks, and tRPC client adapter behavior.
  - Pure, fast, deterministic tests with zero I/O.
- **Server Unit & Integration (`apps/server`):**
  - **Procedures & Services:** Test tRPC procedures directly via `appRouter.createCaller(...)` and service-layer unit tests.
  - **HTTP & Auth:** Test Hono routes and Better Auth session cookies / Bearer token middleware using Hono's `app.request()`.
  - **MongoDB 3.6 Compatibility Integration:** Run repository & Better Auth adapter integration tests against a local Docker **`mongo:3.6.23`** instance to verify `mongodb@6.9.0` (Wire Version 6) queries, indexes, and non-transactional Better Auth flows.

---

## 3. Component Tests (Vitest Browser Mode + SolidJS)

SolidJS components run in **Vitest Browser Mode** using `@vitest/browser-playwright` and `vitest-browser-solid` (instead of jsdom approximations) so signals, effects, CSS/Tailwind classes, and real DOM events execute accurately in headless Chromium.

- **Targets:** `packages/ui`, `packages/customer-ui`, and app-specific components in `apps/web`, `apps/mobile`, and `apps/center`.
- **SolidJS Testing Rule:** Always pass component JSX as a thunk (`render(() => <MyComponent />)`), so Solid attaches signals inside an isolated reactive root.
- **Data & Platform Isolation:** Component tests inject mock tRPC query results and mock platform adapters (no real network or `@tauri-apps/*` runtime calls).

---

## 4. End-to-End (E2E) Tests (Playwright)

Playwright (`@playwright/test`, configured at root `playwright.config.ts`) runs black-box user journeys against live servers:

### A. Customer Web App (`apps/web` SSR + `apps/server`)

- Boots `apps/server` (connected to test `mongo:3.6.23`) and `apps/web` (Vite/Hono SSR) via Playwright `webServer`.
- Verifies:
  - Server-side rendered HTML on initial load and seamless client hydration (no hydration mismatches).
  - Better Auth authentication flows (Email+Password, Email OTP, `HttpOnly` session cookies preserved across SSR reloads).
  - **Desktop & Mobile Viewports:** Runs suites against both desktop (`Desktop Chrome`) and mobile device viewports (e.g., `Pixel 7` / `iPhone 14`) to guarantee `apps/web` remains mobile-friendly and validates the shared `packages/customer-ui` experience.

### B. Vite SPA UI Flows (`apps/mobile` & `apps/center`)

- Because `apps/mobile` (customer + worker views) and `apps/center` (3 beauty centers) share pure Vite + SolidJS + Tailwind frontends with thin platform adapters:
  - Playwright tests their **Vite web builds** with a test platform adapter (in-memory Bearer token store and stubbed native capabilities) against the live `apps/server` test backend.
  - Covers role-based routing in `apps/mobile` (customer vs. worker views) and multi-center switching/workflows in `apps/center`.
- _(Native Tauri packaging, deep-link OAuth callbacks, OS keychain storage, and APNs/FCM push notifications are validated separately through platform builds and device/emulator smoke checks.)_

---

## 5. Monorepo Configuration & Commands

- **Root `vitest.config.ts`:** Uses Vitest **`projects`** (`['packages/*', 'apps/*']`), allowing each package/app to define its own environment (`node` vs. `browser` with Playwright).
- **Root `playwright.config.ts`:** Configures E2E test directories, test database seeding/isolation, desktop + mobile viewport projects, and trace-on-retry artifacts.
- **Root `package.json` scripts (planned):**
  - `pnpm test` — run all Vitest projects (unit + component)
  - `pnpm test:unit` — run Node unit/integration projects
  - `pnpm test:components` — run SolidJS Vitest browser component tests
  - `pnpm test:e2e` — run Playwright E2E suites
