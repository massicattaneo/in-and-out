# Development Rules — Clean Craftsmanship & Algorithmic Rigor

> **Related:** [Architecture Overview](./architecture.md) | [Monorepo Structure & Tooling](./monorepo.md) | [Database Design](./database.md) | [Testing Strategy](./testing.md) | [Sabadell Checkout](./sabadell-checkout.md)

Engineering standards for `in-and-out`, grounded in the software craftsmanship principles of **Robert C. Martin** (_Clean Code_, _Clean Architecture_) and the mathematical and literary rigor of **Donald E. Knuth** (_The Art of Computer Programming_, _Literate Programming_).

---

## 1. Architecture & Boundaries (Robert C. Martin)

### 1.1 The Dependency Rule

- **Dependencies point strictly inward.** Pure domain modules in `packages/domain` (`schemas/`, `pricing/`, `scheduling/`, `formatting/`, `security/`) are the center of the system and must have **zero dependencies** on databases (`mongodb`), HTTP frameworks (`hono`), UI frameworks (`solid-js`), native shells (`@tauri-apps/*`), authentication (`better-auth`), payment gateways (PAYCOMET/Sabadell), SMTP/IMAP mailers, or PDF/filesystem I/O.
- **Keep package boundaries leak-free.** Client packages and apps import `AppRouter` (and admin/desktop/worker routers) from `apps/server` via TypeScript `import type` only, so server runtime code never leaks into client bundles. Shared UI packages (`packages/ui`, `packages/customer-ui`) must stay strictly **SSR-safe and Tauri-agnostic** (no `@tauri-apps/*` imports or unguarded `window`/`document` access).
- **Edges are plugins.** External concerns (MongoDB `3.6` via `mongodb@6.9.0`, Banco Sabadell / PAYCOMET REST API, Better Auth, SMTP/IMAP mailers, FTP backups, system clock, cryptographic RNG, Tauri native capabilities) enter the application exclusively behind explicit dependency-injected interfaces/factories (e.g., `SabadellClient` with injectable `fetchImpl`, `AuthMailer`, thin platform adapters in `apps/mobile`, and explicit `nowMs` clock parameters).
- **No business logic in the UI or Rust shell.** SolidJS apps (`apps/web`, `apps/mobile`, `apps/center`, `apps/worker`, `apps/admin`) and Tauri Rust bridges (`apps/mobile/src-tauri`) handle presentation and hardware/OS integration only; pricing, scheduling, VAT/IRPF accounting, checkout, and authorization rules live solely in `packages/domain` and `apps/server` services/repositories.

### 1.2 Pragmatic SOLID in TypeScript + `neverthrow`

- **Single Responsibility Principle (SRP):** A module or function must have one reason to change. Keep pricing & bonus bundle optimization (`packages/domain/src/pricing`), VAT/IRPF calculation (`vatCalculator`), PAYCOMET gateway communication (`payments/sabadell`), PDF generation (`pdf/`), and MongoDB persistence (`repositories/`) in separate, cohesive units.
- **Open/Closed Principle (OCP):** Model domain variants (`role`, `BbvaVatProfile`, `BbvaEntryType`, `BbvaVatSource`, `BbvaInvoiceMatchStatus`, `CheckoutErrorCode`, notification channels) as Zod enums and discriminated unions with exhaustive `switch` checks (`noFallthroughCasesInSwitch: true`) so adding a new case causes compile-time errors everywhere it must be handled.
- **Interface Segregation & Dependency Inversion (ISP / DIP):** Keep service, transport, and repository interfaces small and focused (e.g., `SabadellClient`, `AuthMailer`, `OrderReceiptTokenService`, platform auth/storage adapters, composable `Orchestrator` steps) rather than creating monolithic "God services."

### 1.3 Clean Code & Expressive Design

- **Small, single-level functions & modular SolidJS components:** Each function does one thing well and operates at a single level of abstraction. If a function requires comments to separate "sections," extract named helper functions. Keep modules, functions, and SolidJS components within strict automated size and complexity budgets enforced by ESLint:
  - **File length (`max-lines`):** `<= 350` lines (ignoring blank lines and comments) for `.ts` and `.tsx` production files (pure static translation/data tables live in dedicated data modules).
  - **Function / component length (`max-lines-per-function`):** `<= 60` lines for `.ts` logic functions; `<= 150` lines for SolidJS `.tsx` components (split larger views into focused section subcomponents and `create*State` / controller modules).
  - **Cyclomatic complexity (`complexity`):** `<= 12` for `.ts` modules; `<= 15` for `.tsx` components.
  - **Nesting depth (`max-depth`):** `<= 3` (favor guard clauses and early returns).
  - **Positional parameters (`max-params`):** `<= 4` (group additional arguments into a typed `params`/`options` object).
- **Intention-revealing domain names:** Use ubiquitous `in-and-out` domain terms (`amountCents`, `expectedTotalCents`, `calculateBonusBundlePricing`, `computeAuthoritativeOrderQuote`, `computeQuarterVatSummary`, `splitVatInclusive`, `computeBbvaEntryTax`). Ban vague identifiers (`data`, `info`, `manager`, `helper`, `process`).
- **No boolean flag arguments:** A boolean parameter that alters behavior means the function does two things. Split it into two explicit functions.
- **Explicit errors, never silent failures:** Never swallow exceptions or return ambiguous `null`/`undefined` for failure states. Model domain and multi-step orchestration failures explicitly with **`neverthrow` (`Result<T, E>` / `ResultAsync<T, E>`)** and `Orchestrator`—mapping cleanly at the tRPC boundary via `unwrapOrThrowTRPC` / `TRPCError` and returning structured, typed domain errors (e.g., `CheckoutError` with `CheckoutErrorCode`) in Hono routes.

### 1.4 Verification Discipline (TDD & Boy Scout Rule)

- **Test-First for Financial, Pricing, VAT & Security Code:** Write failing Vitest unit tests before implementing any cart/bonus bundle calculation, authoritative checkout quote, VAT/IRPF/Modelo 303 rule, BBVA reconciliation allocation, HMAC/SHA-512 signature check, WAF rule, or scheduling/booking state transition.
- **F.I.R.S.T. Tests:** Tests must be **Fast, Independent, Repeatable, Self-validating, and Timely**. Treat test code with the same cleanliness standards as production code. In SolidJS Vitest Browser Mode tests, always pass component JSX as a thunk (`render(() => <MyComponent />)`).
- **The Boy Scout Rule:** Leave every module slightly cleaner than you found it, while keeping pull requests focused on a single logical change.

---

## 2. Algorithmic Rigor & Clarity (Donald E. Knuth)

### 2.1 Programs Are Written for Humans First (Literate Programming)

- _"Instead of imagining that our main task is to instruct a computer what to do, let us concentrate rather on explaining to human beings what we want a computer to do."_
- Structure modules to read cleanly top-down from high-level intent to concrete mechanics.
- **Comments explain _why_, never _what_:** Never narrate obvious syntax. Document Spanish fiscal/accounting references (`Art. 20 LIVA` exemptions, `Modelo 303` intra-EU ISP reverse charge, `Modelo 115` 19% rent IRPF, `Modelo 111` 15% professional IRPF), MongoDB `3.6` Wire Version 6 constraints (`mongodb@6.9.0` pin, no multi-document transactions), rounding conventions, PAYCOMET/HMAC canonicalization order, and non-obvious invariants.

### 2.2 No Premature Optimization — Measure the Critical 3%

- _"Premature optimization is the root of all evil (or at least most of it) in programming"_ — balanced by _"we should not pass up our opportunities in that critical 3%."_
- Default to **clarity, determinism, and correctness**. Do not introduce caching layers, clever micro-optimizations, or complex concurrency tricks without profiling data proving a real bottleneck.
- When optimizing the critical 3% (e.g., `apps/web` SSR rendering under EvenNode's `768 MB` RAM / `512 MB` V8 heap / `1 vCPU` profile, multi-center reception polling, bonus bundle DP search in `calculateBonusBundlePricing`, or heavy MongoDB aggregations), measure before and after with `pnpm perf:audit` / `pnpm perf:ramp` (and `:center` variants), and preserve a readable reference test.

### 2.3 Exact Arithmetic & Provable Invariants

- _"Beware of bugs in the above code; I have only proved it correct, not tried it."_ — Combine mathematical reasoning with thorough automated testing.
- **Never rely on unguarded floating-point arithmetic for money or tax calculations:**
  - Use exact integer minor units (`amountCents`, `expectedTotalCents`) at payment gateway boundaries (Banco Sabadell / PAYCOMET) and whenever designing new monetary fields or APIs.
  - Where existing legacy MongoDB collections (`orders`, `cash`, `bbva`, `treatments`, `bonusCards`) store Euro decimals, normalize every intermediate and final monetary calculation through deterministic rounding helpers (`roundCurrency` / `roundCents` / `roundToCents`) and never accumulate unrounded floats.
  - Define deterministic, documented rounding rules and verify algebraic invariants in tests (e.g., `baseEur + vatEur === grossEur` in `splitVatInclusive`, `originalTotal - discount === finalTotal` in `calculateBonusBundlePricing`, `expectedTotalCents === totalCents` in `computeAuthoritativeOrderQuote`, and POS/card vs. BBVA deposit reconciliation conservation).
- **Canonical, Deterministic Serialization & Cryptographic Verification:** Any payload feeding HMAC-SHA256 tokens (`urlOk`/`urlKo` checkout return tokens, bill/order receipt tokens, newsletter tokens) or PAYCOMET SHA-512 IPN signatures must use a strictly specified, deterministic serialization format, constant-time comparison (`crypto.timingSafeEqual`), and golden-vector unit tests.

### 2.4 Explicit Preconditions, Edge Cases & Idempotency

- **Make illegal states unrepresentable:** Encode invariants using Zod schemas (`packages/domain/src/schemas`) at every tRPC, Hono, and MongoDB repository boundary, strict TypeScript types, and single-document atomic MongoDB guards (`findOneAndUpdate`, e.g., `payed: false -> true`). Because production MongoDB `3.6` does not support multi-document transactions, coordinate multi-step writes with idempotent operations and `Orchestrator` compensating rollbacks.
- **Treat boundary cases as first-class specifications:** Explicitly test empty carts and zero-amount quotes, 1-cent rounding remainders, overlapping promotions vs. bonus bundles, restricted-brand auth gates (`AUTH_REQUIRED`), 1:1 / 1:N / pro-rata N:1 BBVA-to-invoice reconciliation, duplicate `checkoutNonce` replays, idempotent `/api/sabadell/confirm` and `/api/sabadell/notify` retries, and exact date, quarter (`YYYY-Q1..Q4`), and holiday boundaries (`Europe/Madrid`).

---

## 3. Automated Enforcement (Quality Gates)

Every rule above is backed by automated checks rather than memory alone:

1. **TypeScript Compiler (`pnpm typecheck`):** Shared `packages/tsconfig/base.json` with `strict: true`, `noUncheckedIndexedAccess: true`, `noImplicitOverride: true`, `noFallthroughCasesInSwitch: true`, `verbatimModuleSyntax: true`, and zero `any` (use `unknown` + Zod validation at boundaries).
2. **ESLint & Prettier (`pnpm lint`, `pnpm format:check`):** Root ESLint flat config (`typescript-eslint` + `eslint-plugin-solid` for all SolidJS apps and packages) enforcing package boundary restrictions (`no-restricted-imports`), size & complexity budgets (`max-lines`, `max-lines-per-function`, `complexity`, `max-depth`, `max-params`), and Prettier (`prettier-plugin-tailwindcss`).
3. **3-Tier Test Suite (`pnpm test`, `pnpm test:e2e`):**
   - **Unit & Backend Integration (`pnpm test:unit`):** Mandatory Vitest Node tests for `packages/domain`, `packages/api-client`, and `apps/server` (Hono `app.request()`, tRPC `createCaller`, Better Auth, and local Docker `mongo:3.6.23` compatibility).
   - **Component Tests (`pnpm test:components`):** Vitest Browser Mode (`@vitest/browser-playwright` + `vitest-browser-solid`) in headless Chromium for `packages/ui`, `packages/customer-ui`, and SolidJS views across `apps/web`, `apps/mobile`, `apps/center`, `apps/worker`, and `apps/admin`.
   - **E2E Journeys (`pnpm test:e2e`):** Playwright tests for `apps/web` SSR (desktop & mobile viewports) and Vite SPA flows against `apps/server`.
4. **Local SonarQube Quality Gate (`pnpm sonar`):** Zero new bugs or security hotspots, low cyclomatic complexity, minimal code duplication, and V8 LCOV coverage (`coverage/lcov.info`) verified via `sonar-project.properties` before merging or deploying.
5. **Workspace Build & Pre-Deploy Verification (`pnpm build`, `pnpm deploy:evennode --dry-run --verify`):** Full monorepo build, typecheck, and unit tests must pass before deploying to EvenNode (plus Tauri/Rust checks whenever `apps/mobile/src-tauri` changes).
