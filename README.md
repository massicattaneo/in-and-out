# In & Out Belleza

Greenfield `pnpm` monorepo rewrite of the `in-and-out-belleza` platform using Node.js, TypeScript, Hono.js, tRPC, Better Auth, MongoDB (`3.6.23`), SolidJS (with SSR for web), Tailwind CSS, Vite, Vitest, Playwright, and Tauri v2.

See [docs/architecture.md](./docs/architecture.md) for the full architecture and design documents, and [docs/development-rules.md](./docs/development-rules.md) for engineering standards and quality gates.

---

## Prerequisites

- **Node.js:** `v24.19.0` (managed via `nvm` using `.nvmrc`)
- **Package Manager:** `pnpm` `>=10` (`12.x`)
- **Docker:** for running local MongoDB `3.6.23`
- **Tauri v2 Native Toolchains** _(only needed when running native mobile builds)_:
  - Rust & Cargo (`rustc >= 1.92`)
  - macOS Xcode (for iOS builds) and/or Android Studio / SDK / NDK (for Android builds)

---

## Initial Setup

1. **Select the Node.js version via `nvm`:**

   ```bash
   nvm use
   ```

   _(If `v24.19.0` is not installed yet: `nvm install`.)_

2. **Install workspace dependencies:**

   ```bash
   pnpm install
   ```

3. **Create `.env.local` files from `.env.example`:**
   ```bash
   cp apps/server/.env.example apps/server/.env.local
   cp apps/web/.env.example apps/web/.env.local
   cp apps/mobile/.env.example apps/mobile/.env.local
   cp apps/center/.env.example apps/center/.env.local
   cp apps/worker/.env.example apps/worker/.env.local
   cp apps/admin/.env.example apps/admin/.env.local
   ```
   > **Note:** `.env.local` files are git-ignored by `.gitignore`. Generate a strong `1` in `apps/server/.env.local` (for example with `openssl rand -base64 32`).

---

## Running MongoDB Locally (Docker)

Production connects directly to an existing MongoDB `3.6` / `3.7.x` instance on EvenNode (see [docs/database.md](./docs/database.md)). Local development runs `mongo:3.6.23` via `docker-compose.yml`:

```bash
# Start MongoDB 3.6.23 in the background
docker compose up -d

# View logs
docker compose logs -f mongo

# Stop MongoDB (keeps persisted volume)
docker compose down
```

Default local connection string in `apps/server/.env.local`:

```env
MONGODB_URI=mongodb://127.0.0.1:27017/in_and_out
```

---

## Environment Variables & Secrets (`.env.local`)

### `apps/server/.env.local`

| Variable                                                        | Required Now           | Description                                                                                                   |
| --------------------------------------------------------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------- |
| `PORT`                                                          | Yes (default `4000`)   | HTTP port (`process.env.PORT` is injected automatically on EvenNode).                                         |
| `MONGODB_URI`                                                   | Yes (local dev)        | Local MongoDB URI (`mongodb://127.0.0.1:27017/in_and_out`).                                                   |
| `BETTER_AUTH_SECRET`                                            | Yes                    | Secret key used by Better Auth to sign cookies/tokens (`openssl rand -base64 32`).                            |
| `BETTER_AUTH_URL`                                               | Yes                    | Public base URL of `apps/server` (e.g. `http://localhost:4000`).                                              |
| `CORS_ORIGINS`                                                  | Yes                    | Comma-separated allowed client origins (`http://localhost:3000,http://localhost:5174,http://localhost:5175`). |
| `APP_CONFIG` / `MONGO_PASSWORD`                                 | Prod only              | EvenNode injects `APP_CONFIG` JSON; set `MONGO_PASSWORD` in EvenNode dashboard instead of `MONGODB_URI`.      |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`                     | When OAuth enabled     | Google OAuth credentials for Better Auth.                                                                     |
| `FACEBOOK_CLIENT_ID` / `FACEBOOK_CLIENT_SECRET`                 | When OAuth enabled     | Facebook OAuth credentials for Better Auth.                                                                   |
| `APPLE_CLIENT_ID` / `APPLE_CLIENT_SECRET`                       | When OAuth enabled     | Apple Sign-In credentials for Better Auth.                                                                    |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | When Email/OTP enabled | SMTP transport for email verification, password reset, and Email OTP.                                         |
| `FCM_*` / `APNS_*`                                              | When Push enabled      | Firebase Cloud Messaging (Android) and Apple Push Notification service (iOS) credentials.                     |

### `apps/web/.env.local`

| Variable       | Description                                                  |
| -------------- | ------------------------------------------------------------ |
| `PORT`         | SSR web server port (default `3000`).                        |
| `VITE_API_URL` | Base URL of `apps/server` (default `http://localhost:4000`). |

### `apps/mobile/.env.local`, `apps/center/.env.local` and `apps/worker/.env.local`

| Variable       | Description                                                                                                                                                                                                                                                |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `VITE_API_URL` | Base URL of `apps/server` (mobile default `http://localhost:4000`; use LAN IP / tunnel when testing on physical mobile devices). For `apps/center` and `apps/worker`, leave it unset in production builds so the app calls the same origin that serves it. |

---

## Running Applications in Development

### Start All Apps in Parallel

```bash
pnpm dev
```

### Start Individual Apps

- **Backend Server (`apps/server` — `http://localhost:4000`):**

  ```bash
  pnpm --filter @in-and-out/server dev
  ```

- **Customer Web SSR (`apps/web` — `http://localhost:3000`):**

  ```bash
  pnpm --filter @in-and-out/web dev
  ```

- **Mobile App (`apps/mobile` — Vite `http://localhost:5174` or Tauri Mobile):**

  ```bash
  # WebView UI only (fast iteration in browser)
  pnpm --filter @in-and-out/mobile dev

  # Native Tauri iOS / Android dev (requires Xcode / Android SDK)
  pnpm --filter @in-and-out/mobile tauri ios dev
  pnpm --filter @in-and-out/mobile tauri android dev
  ```

- **Center App (`apps/center` — client-only Vite SPA, `http://localhost:5175/center/`):**

  ```bash
  pnpm --filter @in-and-out/center dev
  ```

  In production the unified server serves the center build (`apps/center/dist`) as static assets under `/center/*` (override the location with `CENTER_DIST_DIR`).

- **Worker App (`apps/worker` — client-only Vite SPA for workers, `http://localhost:5176/worker/`):**

  ```bash
  pnpm --filter @in-and-out/worker dev
  ```

  In production the unified server serves the worker build (`apps/worker/dist`) as static assets under `/worker/*` (override the location with `WORKER_DIST_DIR`).

- **Admin App (`apps/admin` — client-only Vite SPA for administrators, `http://localhost:5177/admin/`):**
  ```bash
  pnpm --filter @in-and-out/admin dev
  ```
  In production the unified server serves the admin build (`apps/admin/dist`) as static assets under `/admin/*` (override the location with `ADMIN_DIST_DIR`), backed by the dedicated `/trpc-admin/*` router.

---

## Building & Running Production Bundles Locally

### Option A: Single-Process Unified Server (EvenNode / Single Port)

To run both the backend API (`/trpc/*`, `/api/*`, `/google/drive/*`, `/uploads/*`) the static center and worker SPAs (`/center/*`, `/worker/*`), and the SolidJS SSR web server (`/es/*`, `/en/*`, `/assets/*`, `/favicon.ico`) inside **one Node process** on `process.env.PORT` (default `3000`):

1. **Build the workspace bundles:**

   ```bash
   pnpm build
   ```

2. **Start the unified production entrypoint:**

   ```bash
   pnpm start
   ```

   This executes `apps/web/dist/node/unified.js` with `NODE_ENV=production`, serving both API and SSR on the same origin (`http://localhost:3000` locally, or `process.env.PORT` on EvenNode) and calling the API in-memory during SSR. Locally it automatically loads `apps/server/.env.local` and `apps/web/.env.local` if present.

### Option B: Separate 2-Process Production Servers

If deploying `apps/server` and `apps/web` as two separate services:

1. **Build both apps:**

   ```bash
   pnpm --filter @in-and-out/server build
   pnpm --filter @in-and-out/web build
   ```

2. **Start the built servers in two terminals (`NODE_ENV=production`):**

   ```bash
   # Terminal 1: Backend API server (`apps/server/dist/index.js` on port 4000)
   pnpm --filter @in-and-out/server start

   # Terminal 2: Web SSR server (`apps/web/dist/node/server.js` on port 3000)
   pnpm --filter @in-and-out/web start
   ```

For Lighthouse audits on `http://localhost:3000/es`, run Chrome/Lighthouse in an **Incognito** window against the built `start` server rather than `pnpm dev`.

---

## Deploying to EvenNode

Deployment uses **EvenNode Git SSH** (`git@git.evennode.com:<app>`) instead of FTP so it works reliably over 4G/5G mobile hotspots (single SSH connection, delta uploads, and automatic app restart).

### First-Time SSH Key Setup

1. Generate a dedicated SSH key pair (or reuse an existing key in `~/.ssh/`):

   ```bash
   ssh-keygen -t ed25519 -f ~/.ssh/evennode_deploy -N "" -C "evennode-deploy"
   ```

2. Print the **public** key and copy it:

   ```bash
   cat ~/.ssh/evennode_deploy.pub
   ```

3. Paste the public key in the EvenNode dashboard (**Information → Manage public keys**).
4. Configure `~/.ssh/config` to use that key for EvenNode:

   ```sshconfig
   Host git.evennode.com
     IdentityFile ~/.ssh/evennode_deploy
     IdentitiesOnly yes
   ```

5. Add your EvenNode Git URL to the root `.env.local` (git-ignored):

   ```env
   EVENNODE_GIT_URL=git@git.evennode.com:your_app_here
   # Optional (defaults to master):
   # EVENNODE_GIT_BRANCH=master
   ```

### Running a Deploy

1. Run a local dry run + `npm install --omit=dev` verification first:

   ```bash
   pnpm deploy:evennode --dry-run --verify
   ```

2. Deploy to EvenNode:

   ```bash
   pnpm deploy:evennode
   ```

   Useful flags: `--skip-checks` (skip `typecheck` + `test:unit`), `--skip-build` (reuse existing `dist/`), `--remote <url>`, `--branch <name>`.

---

## Testing, Linting & Building

```bash
# Typecheck all workspaces
pnpm typecheck

# Lint (ESLint + eslint-plugin-solid) and format check (Prettier)
pnpm lint
pnpm format:check

# Build all packages and apps
pnpm build

# Vitest (all unit + browser component tests)
pnpm test
pnpm test:coverage

# Vitest subsets
pnpm test:unit
pnpm test:components

# Playwright E2E (install browsers once with: pnpm exec playwright install)
pnpm test:e2e
```

---

## Local Code Quality with SonarQube (Docker)

SonarQube Community Build is defined in `docker-compose.yml` under the `sonar` profile (so `docker compose up -d` continues to start only MongoDB).

1. **Start SonarQube (`http://localhost:9000`):**

   ```bash
   pnpm sonar:up
   ```

2. **First-time setup in the browser:**
   - Open `http://localhost:9000` (default login: `admin` / `admin`, you will be prompted to change the password).
   - Create a local project with project key `in-and-out` and generate a token (Project Analysis Token or User Token).
   - Add the token to the root `.env.local` (git-ignored):

     ```env
     SONAR_TOKEN=sqp_...
     # Optional (defaults to http://localhost:9000):
     # SONAR_HOST_URL=http://localhost:9000
     ```

3. **Run analysis:**

   ```bash
   # Run Vitest with LCOV coverage, then push analysis to local SonarQube
   pnpm sonar

   # Push analysis without re-running tests (reuses existing coverage/lcov.info if present)
   pnpm sonar:scan

   # Stop SonarQube & its Postgres DB (leaves MongoDB running)
   pnpm sonar:down
   ```

---

## Performance Audit (EvenNode Profile)

`scripts/perf-audit.mjs` spawns the production unified server (`apps/web/dist/node/unified.js`) under EvenNode-like limits (`768 MB` RAM reference, `512 MB` V8 heap cap, `1 vCPU` reference), samples Node/OS CPU, RSS, V8 heap, and Event Loop delay, and writes an interactive HTML report to `perf-reports/latest.html`.

> **Prerequisite:** Build the workspace first (`pnpm build`) and ensure local MongoDB is running (`docker compose up -d`). Add `--open` to automatically open the generated HTML report in your browser.

### 3 Main Use Cases

1. **Standard SSR route audit** — benchmarks `/health`, `/es`, `/es/tratamientos`, and `/es/productos` one by one at steady concurrency (15 concurrent, 5s per route):

   ```bash
   pnpm perf:audit -- --open
   ```

2. **Step/ramp concurrency stress test** — ramps mixed public web traffic (`5 -> 15 -> 30 -> 50` concurrent requests) to locate CPU, RAM, and Event Loop saturation points:

   ```bash
   pnpm perf:ramp -- --open
   ```

3. **Public web + 3 Centers concurrent workload** — runs realistic, low-intensity, 100% read-only Center App reception traffic (`salitre`, `buenaventura`, `portanueva`, ~1.5s think time per center: agenda polling, bookings grid, clients list, daily cash, pending orders/gifts) in parallel with web traffic. Ephemeral desktop sessions are minted automatically from `apps/server/.env.local` and deleted on exit:

   ```bash
   # Standard web routes + 3 centers in background
   pnpm perf:audit:center -- --open

   # Ramp stress test + 3 centers in background (customizable think time / center count)
   pnpm perf:ramp:center -- --centers 3 --center-think-ms 1500 --open
   ```

Useful extra flags: `--duration <sec>`, `--routes /es,/es/tratamientos`, `--attach --url http://localhost:3000 --center-token <token>` (to audit an already-running or remote server). Run `node scripts/perf-audit.mjs --help` for the full list.
