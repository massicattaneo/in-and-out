# Architecture Overview

> **Status:** Draft — Living Document  
> **Scope:** Greenfield rewrite of the legacy `in-and-out-belleza` repository.  
> **Language Policy:** All documentation, code, schemas, and comments in this repository are written in English.  
> **Engineering Standards:** [Development Rules](./development-rules.md)

---

## 1. Goals

This repository is a ground-up rewrite of the existing `in-and-out-belleza` system into a unified, type-safe **pnpm monorepo**. It consolidates the backend services and all client applications (web, mobile, and desktop) under shared contracts, validation, and UI primitives.

---

## 2. Technology Stack

### Core Platform & Tooling

- **Package Manager:** `pnpm` (workspaces)
- **Runtime:** Node.js **24** (minimum) or preferably **26** (`engines.node` to target Node 24/26; local toolchain currently on `v24.19.0`)
- **Language:** TypeScript (strict end-to-end type safety)
- **Error Handling:** `neverthrow` (`Result` / `ResultAsync` for explicit, type-safe error handling across shared packages and apps)
- **Bundler / Dev Server:** Vite
- **Testing:** Vitest (unit, integration & browser component tests) + Playwright (E2E) — see [Testing Strategy](./testing.md)
- **Native Shell Toolchain:** Tauri (Rust / Cargo `1.92.0`)
- **Server & DB Hosting:** EvenNode (`https://www.evennode.com/`) — hosts `apps/server` and the existing MongoDB 3.6 / 3.7.x instance (`apps/web` deployed separately)

### Backend

- **HTTP Framework:** Hono.js
- **API Layer:** tRPC (type-safe RPC procedures shared with clients)
- **Database:** MongoDB 3.6 / 3.7.x (existing production instance) via official `mongodb` driver pinned to `6.9.0` + `zod` — see [Database & Data Layer Design](./database.md)
- **Authentication:** Better Auth (`better-auth`, self-hosted in `apps/server` with MongoDB adapter) — see [Authentication & Authorization Design](./auth.md)

### Frontend

- **UI Framework:** SolidJS
- **Rendering (Web):** SolidJS Server-Side Rendering (SSR)
- **Styling:** Tailwind CSS

---

## 3. Applications

The monorepo hosts four primary applications:

| App        | Path (Proposed) | Target Users                 | Tech Stack                                  | Notes                                                                                                                       |
| ---------- | --------------- | ---------------------------- | ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| **Server** | `apps/server`   | All client apps              | Node.js, TypeScript, Hono.js, tRPC, MongoDB | Central API and business services for web, mobile, and desktop.                                                             |
| **Web**    | `apps/web`      | Customers                    | SolidJS (SSR), Vite, Tailwind CSS           | Customer-facing web application with server-side rendering.                                                                 |
| **Mobile** | `apps/mobile`   | Customers & Workers          | Tauri Mobile, SolidJS, Vite, Tailwind CSS   | Single native mobile app serving role-based views for both customers and staff/workers.                                     |
| **Center** | `apps/center`   | Beauty Center Staff / Admins | Client-only Vite SPA, SolidJS, Tailwind CSS | Browser app (served at `/center/*` by the unified server) for managing the **3 beauty centers**.                            |
| **Worker** | `apps/worker`   | Beauty Center Workers        | Client-only Vite SPA, SolidJS, Tailwind CSS | Browser app (served at `/worker/*` by the unified server) for individual workers (OTP login restricted to worker accounts). |

### Key Application Characteristics

- **Mobile-Friendly Web & Shared Customer UI:** `apps/web` is a mobile-friendly SolidJS SSR app (using custom Vite + SolidJS SSR + Hono, **SSR only for `apps/web`**). Because the customer experience in `apps/mobile` mirrors the mobile web experience, customer UI views, components, and tRPC client logic are shared between `apps/web` and `apps/mobile` via workspace packages — see [Web SSR & Hosting Design](./web-ssr.md).
- **Unified Mobile App:** `apps/mobile` is a single Tauri Mobile application that dynamically renders shared customer views or worker views based on the authenticated user's role.
- **Multi-Center Center App:** `apps/center` supports operations across the 3 beauty centers (location/center context and scoping to be designed during domain modeling).
- **Shared End-to-End Types:** `apps/web`, `apps/mobile`, `apps/center`, and `apps/worker` consume the tRPC API exported by `apps/server`.

---

## 4. Monorepo Layout

See [Monorepo Structure & Tooling](./monorepo.md) for the full package breakdown, ESLint/Prettier/Vitest setup, and `pnpm` catalog rules:

```text
in-and-out/
├── apps/
│   ├── server/          # Node 24/26 + Hono.js + tRPC + Better Auth + mongodb@6.9.0
│   ├── web/             # Vite + SolidJS SSR + Hono + Tailwind CSS (customer web app)
│   ├── mobile/          # Tauri v2 Mobile + SolidJS + Tailwind CSS (customers & workers)
│   └── desktop/         # Tauri v2 Desktop + SolidJS + Tailwind CSS (3 beauty centers)
├── packages/
│   ├── domain/          # Zod schemas, domain types, roles & permissions
│   ├── api-client/      # tRPC & Better Auth client wrappers
│   ├── ui/              # Shared Tailwind theme & SSR-safe SolidJS primitives
│   ├── customer-ui/     # Shared customer routes & views (apps/web + apps/mobile)
│   └── tsconfig/        # Shared TypeScript configs
├── docs/                # Architecture & design documentation
└── pnpm-workspace.yaml
```

---

## 5. Open Architectural Decisions (TBD)

The following decisions are intentionally left open to be resolved step by step:

1. **Legacy Domain & Feature Audit (`../in-and-out-belleza`)**
   - Catalog existing collections, business rules, roles, booking/appointment workflows, and center-specific logic.
2. **MongoDB Version & Data Layer (Decided)**
   - **Selected:** Direct connection to existing production MongoDB (3.6 / 3.7.x; `mongo:3.6.23` for local dev), official `mongodb` driver strictly pinned to `6.9.0` + `zod` (no ODM). See [database.md](./database.md).
3. **Authentication & Authorization (Core Decided — Details TBD)**
   - **Selected:** Better Auth (self-hosted in `apps/server`, MongoDB adapter, HttpOnly cookies for `apps/web` SSR + Bearer token plugin for `apps/mobile` & `apps/center`, Email+Password, OTP, Google/Apple OAuth, global customer accounts, multi-center worker/admin memberships). See [auth.md](./auth.md).
   - **Remaining TBD:** Email vs. SMS OTP confirmation, email/SMTP transport, exact role matrix, and Tauri OAuth deep-link / secure storage setup.
4. **SolidJS SSR & Web Hosting Architecture (Decided)**
   - **Selected:** Custom **Vite + SolidJS SSR + Hono** (SSR exclusively for `apps/web`; mobile-friendly design; customer UI shared with `apps/mobile` via SSR-safe packages), deployed separately from `apps/server` (separate EvenNode app or separate Node host, with cross-subdomain cookies or proxy + SSR `Cookie` forwarding). See [web-ssr.md](./web-ssr.md).
5. **Tauri Version & Cross-Platform Strategy (Core Defined — Details TBD)**
   - **Selected:** **Tauri v2** for `apps/mobile` (**iOS & Android**, with **remote push notifications** via APNs/FCM) (`apps/center` is now a client-only Vite SPA served by the unified server at `/center/*`), client-side Vite + SolidJS + Tailwind SPAs, Better Auth Bearer tokens in OS secure storage, `tauri-plugin-deep-link` + `tauri-plugin-opener` for Google/Apple OAuth, and thin platform adapters so shared customer UI stays Tauri-agnostic. See [tauri.md](./tauri.md).
   - **Remaining TBD:** Signing/auto-updater, legacy hardware audit (from `../in-and-out-belleza`), push server SDK, and custom Rust keyring/deep-link vs. `tauri-plugin-better-auth`.
6. **Monorepo Build, Hosting & Quality Tooling (Decided)**
   - **Selected:** Native `pnpm` workspaces + `catalog:` (no Turborepo), `packages/{domain,api-client,ui,customer-ui,tsconfig}`, ESLint flat config (`eslint-plugin-solid`) + Prettier (`prettier-plugin-tailwindcss`), Vitest `projects`, and standalone EvenNode deployment outputs for `apps/server` and `apps/web` (`process.env.PORT`, Node 24/26). See [monorepo.md](./monorepo.md).
7. **Online Checkout & Payment Gateway (Implemented)**
   - **Selected:** Banco Sabadell / PAYCOMET JET-IFRAME + REST API (`/v1/cards`, `/v1/payments`, `/v1/payments/{order}/info`) with authoritative server-side pricing, HMAC-signed return tokens, SHA-512 IPN verification, and dedicated WAF rate limiting. See [sabadell-checkout.md](./sabadell-checkout.md).

---

## 6. Next Steps

1. Inspect `../in-and-out-belleza` to document the existing domain model and required features.
2. Resolve the open decisions above (starting with **Database/ODM**, **Auth**, and **SSR approach**).
3. Scaffold the `pnpm` workspace, shared packages, and the four application skeletons.
