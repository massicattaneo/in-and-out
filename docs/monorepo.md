# Monorepo Structure & Tooling

> **Status:** Decided  
> **Related:** [Architecture Overview](./architecture.md) | [Development Rules](./development-rules.md) | [Web SSR Design](./web-ssr.md) | [Tauri Architecture](./tauri.md) | [Database Design](./database.md)

---

## 1. Repository Layout

Managed via native **`pnpm` workspaces** (`pnpm` `12.x`, Node.js `24` / `26`), without an external monorepo orchestrator (no Turborepo):

```text
in-and-out/
├── apps/
│   ├── server/          # Node 24/26 + Hono.js + tRPC + Better Auth + mongodb@6.9.0 (EvenNode)
│   ├── web/             # Vite + SolidJS SSR + Hono + Tailwind CSS (separate EvenNode/Node host)
│   ├── mobile/          # Tauri v2 Mobile (iOS & Android) + Vite + SolidJS + Tailwind CSS
│   └── desktop/         # Tauri v2 Desktop (macOS & Windows) + Vite + SolidJS + Tailwind CSS
├── packages/
│   ├── domain/          # Shared Zod schemas, domain types, role & permission constants
│   ├── api-client/      # Transport-agnostic tRPC client factory & Better Auth client wrapper
│   ├── ui/              # Shared Tailwind CSS theme/tokens & SSR-safe SolidJS UI primitives
│   ├── customer-ui/     # Shared mobile-friendly customer routes & views (apps/web + apps/mobile)
│   └── tsconfig/        # Shared TypeScript configurations (base, node, solid)
├── docs/                # Architecture & design documents
├── eslint.config.mjs    # Root ESLint flat config (with eslint-plugin-solid for Solid packages)
├── prettier.config.mjs  # Prettier formatting (+ Tailwind class sorting)
├── vitest.config.ts     # Root Vitest configuration using Vitest projects
├── playwright.config.ts # Root Playwright E2E configuration (desktop & mobile viewports)
├── pnpm-workspace.yaml  # Workspace packages & version catalog
└── package.json         # Root scripts & devDependencies
```

### Package Boundaries & Type Sharing

- **`apps/server` → Clients (`AppRouter`):** Client packages import the tRPC `AppRouter` using TypeScript `import type` only (no server runtime code or `mongodb` / `better-auth` server imports leak into client bundles).
- **Platform-Agnostic UI Packages:** `packages/ui` and `packages/customer-ui` are strictly SSR-safe and Tauri-agnostic (no direct `@tauri-apps/*` imports or unguarded `window`/`document` access).

---

## 2. Task Orchestration & Version Management

- **Task Runner:** Native `pnpm` commands (`pnpm -r <script>`, `pnpm --filter <pkg> <script>`).
- **Shared Version Catalog (`pnpm-workspace.yaml`):** Use `pnpm` `catalog:` entries for shared dependencies (`typescript`, `vitest`, `zod`, `solid-js`, `@solidjs/router`, `@trpc/server`, `@trpc/client`, `better-auth`, `tailwindcss`, `hono`, etc.) to keep versions consistent across workspaces.
- **Strict MongoDB Pin:** `mongodb` must remain pinned strictly to **`6.9.0`** (with a `pnpm` override in root `package.json` / `pnpm-workspace.yaml`) to preserve MongoDB 3.6 Wire Version 6 compatibility.

---

## 3. Code Quality: TypeScript, ESLint, Prettier & Vitest

### TypeScript (`packages/tsconfig`)

- Strict TypeScript configuration (`strict: true`, `noUncheckedIndexedAccess: true`, `moduleResolution: "bundler"` / `"NodeNext"` per target).
- Shared presets:
  - `base.json`: common compiler strictness rules
  - `node.json`: Node.js 24/26 ESM target (`apps/server`, `apps/web` server entry)
  - `solid.json`: JSX preserve (`jsxImportSource: "solid-js"`) for Vite + SolidJS apps and UI packages

### Linting & Formatting

- **ESLint (Flat Config, `eslint.config.mjs`):**
  - TypeScript ESLint rules across all workspaces.
  - **`eslint-plugin-solid`** enabled for SolidJS apps and packages (`apps/web`, `apps/mobile`, `apps/center`, `apps/worker`, `packages/ui`, `packages/customer-ui`) to catch Solid reactivity pitfalls (e.g., props destructuring, uncalled signals in JSX).
- **Prettier (`prettier.config.mjs`):**
  - Consistent formatting across TS, TSX, JSON, CSS, and Markdown, with `prettier-plugin-tailwindcss` for Tailwind class ordering.

### Testing (`Vitest` & `Playwright`)

See [Testing Strategy](./testing.md) for the full 3-tier test architecture:

- **Unit & Backend Integration (`Vitest`):** `packages/domain`, `packages/api-client`, `apps/server` (Hono `app.request()`, tRPC `createCaller`, Better Auth, and `mongo:3.6.23` integration).
- **Component Tests (`Vitest Browser Mode`):** SolidJS components (`packages/ui`, `packages/customer-ui`, app views) rendered in headless Chromium via `@vitest/browser-playwright` + `vitest-browser-solid`.
- **E2E Tests (`Playwright`):** Full-stack journeys for `apps/web` SSR (desktop & mobile viewports) and Vite UI builds for `apps/mobile` & `apps/center` against `apps/server`.

---

## 4. EvenNode Build & Deployment Packaging

Because EvenNode builds from the repository root and runs single-app Node.js entrypoints listening on `process.env.PORT`:

- `apps/server` and `apps/web` must each produce a clean standalone deployment output (e.g., bundled Node entrypoint or `pnpm --filter <app> --prod deploy <dir>`) so EvenNode can install/start each app independently without full-monorepo overhead.
- Root `engines.node` targets **Node.js 24 (`>=24`)** / **Node.js 26**.
