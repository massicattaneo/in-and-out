# Worker App Implementation Plan (`apps/worker`)

> **Status:** Completed  
> **Scope:** Full implementation of `apps/worker` (`/worker/*`) and its dedicated server API (`/trpc-worker`), achieving full feature parity with the legacy worker experience (`adminLevel === 1` in `../in-and-out-belleza`) while upgrading holidays to the new FEFO `workerHolidays` ledger and delivering a mobile-first UX.  
> **UI Copy Language:** Spanish (matching `apps/admin` and `apps/center`).

---

## 1. Legacy Audit (`../in-and-out-belleza`)

In the legacy system, workers logged into `apps/admin` with `adminLevel === 1` and had access to three screens:

| Legacy File | Route | Capabilities |
| --- | --- | --- |
| `pages/WorkerHomePage.tsx` | `/es/` | Worker profile (name, email), holiday summary (available / total / pending + links to view/request), and pending daily worktime confirmation (`GET /api/worktime?status=pending&workerIndex=...`, `POST /api/worktime` with `worked` / `not-worked` + confirmation dialog). |
| `pages/HolidaysPage.tsx` + `SettingsAddClosureWorkerModal.tsx` | `/es/vacaciones/` | Year selector (`currentYear`, `currentYear + 1`), available & pending counters, list of worker's own closures (`pending` / `accepted` / `rejected`) with working-day duration and delete button for `pending` requests (`DELETE /api/request-holiday/:id`), plus request modal enforcing `settings.minDaysHolidayRequest` advance notice and remaining balance (`POST /api/request-holiday`, emailing `info@inandoutbelleza.com`). |
| `pages/BookingPage.tsx` + `BookingMobile.tsx` | `/es/citas/` | Read-only daily agenda strictly filtered to the logged-in worker (`w.email === email`). No access to `/es/citas/:workerId/:eventId/` detail editing, no drag/drop, no center toggles, no processes/cash. |

---

## 2. Architecture & Security Design

### 2.1 Dedicated Worker tRPC Router (`/trpc-worker`)
- Add `desktopWorkerProcedure = desktopActorProcedure(["worker"])` in `apps/server/src/trpc/trpc.ts`.
- Create `apps/server/src/trpc/workerRouter.ts`, mounted at `/trpc-worker` in `apps/server/src/app.ts` and exported as `@in-and-out/server/workerRouter`.
- Add `createWorkerApiClient` in `packages/api-client/src/index.ts`.
- **Ownership by construction:** Every procedure resolves the worker document from `desktopUser.id` (`workers._id`) on the server. The client never passes `workerIndex`, eliminating cross-worker data leaks or tampering.
- OTP authentication remains on `/trpc-desktop` (`desktopClient.auth.*`), matching how `apps/admin` uses `desktopClient` for OTP auth and `adminClient` for admin procedures.

### 2.2 Improvements Over Legacy
1. **Mobile-UI-Centered Design (Primary Target: Smartphone):** Workers normally use `/worker` on their phones, so the entire UI is designed **mobile-first and mobile-centered** (desktop simply renders the same clean, focused single-column mobile/tablet-friendly layout centered at a comfortable max-width rather than a dense back-office dashboard):
   - Sticky bottom tab bar (`Inicio`, `Agenda`, `Vacaciones`) with safe-area padding (`env(safe-area-inset-bottom)`) and a live badge for pending worktime confirmations; minimal top bar with brand/page context and logout action.
   - Touch-friendly controls everywhere: minimum 44px tap targets, full-width primary action buttons, thumb-reachable navigation, and swipe/tap-friendly 7-day strip on `Agenda`.
   - Card-based stacked lists instead of wide multi-column tables (no horizontal scrolling).
   - Bottom-sheet / full-width mobile modals for holiday requests and worktime confirmation dialogs.
   - Crisp typography, generous spacing, high-contrast status pills, and fast skeleton/loading states for mobile networks.
2. **FEFO Holiday Ledger (`workerHolidays`):** Replace the legacy static `worker.totalHolidays` math with `computeWorkerHolidayBalance()` from `@in-and-out/domain`:
   - Shows **Disponibles**, **Pendientes**, **Disfrutados**, and an **Expiring soon** alert if carryover days have an upcoming `expiresAt`.
   - Includes a collapsible read-only breakdown of the worker's ledger movements (`Movimientos de saldo`).
   - Clearly distinguishes `holiday` (Vacaciones) from `exception` (Bajas médicas).
3. **Today's Shift Snapshot on `Inicio`:** Shows today's assigned center, shift hours, and appointment count with a one-tap link to `/citas`.
4. **Recent Confirmed Worktime History:** Below the pending confirmations list, allow expanding recent confirmed shifts (e.g., current month) so workers can verify what they already signed.
5. **Safer Server-Side Validation:** Holiday requests validate `minDaysHolidayRequest`, `fromDate <= toDate`, working days `> 0`, available FEFO balance, and overlap with existing `pending`/`accepted` holidays on the server (not just in the UI). Cancellation verifies `workerIndex === worker.index && type === "holiday" && status === "pending"`.

---

## 3. Navigation & Routes (`apps/worker`)

| Route | Tab Label | Purpose |
| --- | --- | --- |
| `/` | `Inicio` | Worker header (avatar, name, email), today's shift summary card, holiday balance quick card, and `Confirmación horaria` (pending shifts to sign + recent signed history). |
| `/citas` | `Agenda` | Read-only daily agenda for the logged-in worker: date navigation (`Hoy`, prev/next day, 7-day strip / date picker), assigned center & shift banner (or Day Off / Holiday / Closure banner), and read-only appointment cards. |
| `/vacaciones` | `Vacaciones` | Year selector, FEFO balance cards + expiry alert, collapsible saldo movements, list of worker's holiday/baja entries (cancel `pending` requests), and `Pedir vacaciones` modal with live working-day preview. |

---

## 4. Step-by-Step Implementation Plan

### Step 1 — Domain Contracts (`packages/domain`)
- Create `packages/domain/src/schemas/workerApp.ts` and export it from `packages/domain/src/index.ts`:
  - `workerProfileSchema` (`_id`, `index`, `label`, `fullName`, `email`, `img`, `autoSignWorktime`)
  - `workerHomeOutputSchema`: profile, `todayShift` (date, center name/color, shift slots, appointments count, closure/day-off note), `holidaySummary` (year, availableDays, pendingDays, takenDays, totalGrantedDays, expiringSoonDays, expiringSoonDate), `pendingWorktimeCount`
  - `workerWorktimeItemSchema` & `workerWorktimeListInputSchema` (`status?: "pending" | "recent"`) / `workerWorktimeListOutputSchema`
  - `workerConfirmWorktimeInputSchema` (`id`, `status: "worked" | "not-worked"`)
  - `workerHolidaysInputSchema` (`year`) & `workerHolidaysOutputSchema` (balance, minDaysHolidayRequest, ledger movements, closures list with computed working-day duration)
  - `workerHolidayPreviewInputSchema` (`fromDate`, `toDate`) & `workerHolidayPreviewOutputSchema` (`workingDays`, `availableBefore`, `remainingAfter`, `earliestAllowedDate`, `canSubmit`, `reason?`)
  - `workerRequestHolidayInputSchema` (`fromDate`, `toDate`) & `workerCancelHolidayInputSchema` (`id`)
  - `workerAgendaInputSchema` (`date: YYYY-MM-DD`) & `workerAgendaOutputSchema` (date, center info, shift slots, dayStatus: `"working" | "day_off" | "holiday" | "exception" | "center_closure"`, closureDescription, read-only appointments with time range, duration, client display name, treatment labels, notes, status)

### Step 2 — Server Repository, Mailer & `workerRouter` (`apps/server` + `packages/api-client`)
- `apps/server/src/trpc/trpc.ts`: add `desktopWorkerProcedure = desktopActorProcedure(["worker"])`.
- `apps/server/src/auth/mailer.ts`: add `buildWorkerHolidayRequestEmailMessage` (notifies `info@inandoutbelleza.com` — or configured admin email — when a worker submits a holiday request, matching legacy format with worker name, dates, and working days count).
- `apps/server/src/repositories/workerApp.ts`:
  - `resolveWorkerByDesktopUserId(db, desktopUserId)`
  - `getWorkerHomeSummary(db, worker)`
  - `listWorkerWorktime(db, worker, input)` & `confirmWorkerWorktime(db, worker, input)`
  - `getWorkerHolidays(db, worker, year)` (reuses `computeWorkerHolidayBalance`, `resolveDayCalendarSlots`, `calculateHolidayDuration`)
  - `previewWorkerHolidayRequest(db, worker, input)`
  - `requestWorkerHoliday(db, worker, input, mailer)`
  - `cancelWorkerHolidayRequest(db, worker, input)`
  - `getWorkerAgenda(db, worker, date)`
- `apps/server/src/trpc/workerRouter.ts`:
  - `home.get`
  - `worktime.list`, `worktime.confirm`
  - `holidays.get`, `holidays.preview`, `holidays.request`, `holidays.cancel`
  - `agenda.getDay`
- Mount `/trpc-worker` in `apps/server/src/app.ts`, export `./workerRouter` in `apps/server/package.json`, add `createWorkerApiClient` in `packages/api-client/src/index.ts`.
- Add integration tests in `apps/server/src/trpc/workerRouter.test.ts` covering:
  - Worker auth guard (rejects unauthenticated & non-worker tokens)
  - Worktime confirmation (confirms own pending shift, rejects already-confirmed or another worker's shift)
  - Holiday FEFO balance, preview, request (enforces `minDaysHolidayRequest`, balance limit, overlap check, sends email), and cancel (only own `pending` holiday)
  - Agenda day resolution (working day with appointments vs. holiday/closure/day off)

### Step 3 — `apps/worker` Shell & `Inicio` Page
- Update `apps/worker/src/App.tsx`:
  - Wire `workerClient = createWorkerApiClient(...)` sharing the same Bearer token.
  - Add responsive navigation: desktop top tabs + mobile sticky bottom navigation (`Inicio`, `Agenda`, `Vacaciones`) with pending-worktime count badge.
  - Add routes `/`, `/citas`, `/vacaciones`.
- Build `apps/worker/src/pages/HomePage.tsx`:
  - Profile header with photo avatar (via `/media` or `worker.img` fallback initials), full name, email.
  - Today's shift card (center badge, shift hours, appointment count, button to open `Agenda`).
  - Holiday balance summary card (Disponibles, Pendientes, expiring-soon alert if any, quick actions `Ver vacaciones` and `Pedir vacaciones`).
  - `Confirmación horaria` section: list of pending shifts with date, center badge, time range, duration, and `Confirmar` / `No he trabajado` buttons + confirmation modal. Collapsible `Historial reciente` for already confirmed shifts.

### Step 4 — `apps/worker` `Vacaciones` Page (`/vacaciones`)
- Build `apps/worker/src/pages/HolidaysPage.tsx` and `apps/worker/src/components/RequestHolidayModal.tsx`:
  - Year selector (`currentYear - 1`, `currentYear`, `currentYear + 1`).
  - FEFO KPI strip (`Disponibles`, `Pendientes`, `Disfrutados`, `Próxima caducidad`).
  - Collapsible `Movimientos de saldo` (read-only list of `workerHolidays` grants/adjustments with category, days, note, and expiry date).
  - Requests & absences list with status badges (`Pendiente`, `Aceptada`, `Rechazada`, `Baja`), date range, working days, and `Cancelar solicitud` action (with confirmation) for `pending` holidays.
  - `RequestHolidayModal.tsx`: `Desde` / `Hasta` date pickers with `min` date from `minDaysHolidayRequest`, live server preview of working days & remaining balance, clear error message if invalid, submit button.

### Step 5 — `apps/worker` Read-Only `Agenda` Page (`/citas`)
- Build `apps/worker/src/pages/AgendaPage.tsx`:
  - Date header with `Hoy`, prev/next day arrows, native date picker, and compact 7-day strip.
  - Day status banner: assigned center (with color indicator) + shift hours, or clear state banner (`Día libre`, `Vacaciones`, `Baja`, `Centro cerrado`).
  - Chronological read-only list of the worker's appointments for that day: time range, duration, client name, treatment pills, notes, and appointment status badge (no edit/delete/billing controls).

### Step 6 — Tests, Build & Verification
- Expand `apps/worker/src/App.test.tsx` with browser tests (Vitest + Playwright) covering:
  - OTP login & worker shell navigation
  - `Inicio`: confirming a pending worktime entry
  - `Vacaciones`: viewing FEFO balance, submitting a holiday request, canceling a pending request
  - `Agenda`: viewing daily appointments and switching dates
- Run full verification: `pnpm typecheck`, `pnpm lint`, `pnpm --filter @in-and-out/server test`, `pnpm vitest run --project worker`, and `pnpm --filter @in-and-out/worker build`.
