# Admin App (`apps/admin`) Implementation Plan

> **Status:** Draft — Living Document  
> **Scope:** Back-office administration SPA (`apps/admin`, served at `/admin/*`) and dedicated tRPC router (`/trpc-admin/*` in `apps/server`), migrating all `adminLevel: 2` features from the legacy `../in-and-out-belleza` repository.  
> **Related:** [Architecture Overview](./architecture.md) · [Authentication & Authorization](./auth.md) · [Database Design](./database.md)

---

## 1. Scope & Boundary with `apps/center` and `apps/worker`

In the legacy repository (`../in-and-out-belleza`), a single `apps/admin` codebase served three distinct roles (`center`, `worker`, `admin`). In this monorepo, those responsibilities are cleanly split:

| App | Mount Path | API Router | Primary Responsibility |
| --- | --- | --- | --- |
| `apps/center` | `/center/*` | `/trpc-desktop/*` | Daily beauty center operations (appointments, clients, cash register, bills, communications, online orders/gifts, QR scanner). |
| `apps/worker` | `/worker/*` | `/trpc-desktop/*` | Individual worker self-service (schedule, worktime, holiday requests). |
| **`apps/admin`** | **`/admin/*`** | **`/trpc-admin/*`** | **Owner / super-admin back-office** (executive dashboard, HR & closures, quarterly billing & BBVA reconciliation, statistics, catalog & studio settings). |

### Design Principles
- **Dedicated tRPC Router (`/trpc-admin/*`):** Every procedure (except admin-filtered OTP login) is guarded by `desktopAdminProcedure` (`kind === "admin"`).
- **Shared Server Repositories:** Reuse existing repositories in `apps/server/src/repositories/` (and add new admin-focused repositories) rather than duplicating MongoDB logic.
- **Dedicated HTTP Routes for Binary I/O:** File uploads (BBVA CSV statements, payroll PDFs, catalog media) and binary exports (Worker Hour Book PDF, quarterly bill PDFs/ZIP, BBVA Excel `.xlsx`) use Hono routes authenticated with the admin Bearer token.
- **Direct Link to Center Operations:** Daily operational pages (`citas`, `clientes`, `caja`, `online`) already live in `apps/center` and do not need to be duplicated in `apps/admin` (a quick link to `/center/` can be provided in the admin header).

---

## 2. Legacy Feature Audit (`../in-and-out-belleza`)

Audit of all `adminLevel: 2` (`maxi`, `carmen`) pages and capabilities in the legacy app:

| Legacy Route | Legacy Page / Module | Status in New Monorepo | Target Phase |
| --- | --- | --- | --- |
| `/es/` (`adminLevel: 2`) | `AdminHomePage` — Reimagined as CEO Executive Dashboard (`/`): Action Center (alerts + inline Approve/Reject pending holidays), Pulso de Hoy (live cash + appointments & occupancy % + 7-day absences/closures), Tesorería/IVA Q1–Q4/Pasivos Online, and YoY Comparisons (month with projection, quarter, YTD) | ✅ Completed | **Phase 1** |
| `/es/adjustes/` | `SettingsPage` — migrato in 11 pagine separate con voce nella header (`/ajustes`, `/centros`, `/calendario`, `/equipos`, `/citas-rapidas`, `/tratamientos`, `/productos`, `/bonos`, `/beauty-parties`, `/promociones`, `/novedades`; `Empleados` in `/empleados`). Vedi [admin-ajustes-plan.md](./admin-ajustes-plan.md) | ✅ Completed | **Phase 2 & 3** |
| `/es/empleados/` | `AdminWorkersPage` — split into **`/empleados`** (Worker CRUD from legacy Settings, `workerHolidays` ledger & Holidays/Sick Leave, Horas y Rendimiento KPIs + real Libro Firmas PDF, Multi-PDF Split & Email) and **`/cierres`** (Center Bank Holidays & Closures) | ✅ Completed | **Phase 4** |
| `/es/trimestres/` | `QuarterBillingPage` — Multi-quarter selector, BBVA CSV upload, BBVA expense review + `.xlsx` export, Quarterly VAT/Bills preview & batch emission, Benefits per center, Quarter-over-quarter comparison. Vedi [admin-trimestres-plan.md](./admin-trimestres-plan.md) | ✅ Completed | **Phase 5** |
| `/es/estaditicas/` | `StatisticsPage` — Reimagined as full Business Intelligence dashboard (`/estadisticas`): Executive KPIs & YoY/period trends, Day×Hour Demand Heatmap with smart insights, Services `€/h` profitability & retail/bonuses ranking, Client retention & at-risk win-back list | ✅ Completed | **Phase 6** |
| `/es/gestoria/` | `ManagementPage` — Read/export subset of `QuarterBillingPage` (`BillsReview` + `QuarterPreview`) for external accountant | Optional / TBD | **Phase 7 (TBD)** |
| `/es/nube/` | `CloudPage` — Storage/FTP file manager (`StorageModule.ts`) | Optional / TBD | **Phase 7 (TBD)** |
| `/es/whatsapp/` | `WhatsappPage` — Legacy WhatsApp Web integration (`WhatsappModule.ts`) | Optional / TBD | **Phase 7 (TBD)** |
| `/es/citas/`, `/es/clientes/`, `/es/caja/`, `/es/online/` | Operational center views | Already in `apps/center` | Out of scope (link to `/center/`) |
| `/es/musica/` | Electron local/Sonos/Chromecast music player | Legacy Electron-only | Out of scope |

---

## 3. Phased Implementation Roadmap

### Phase 0 — Scaffolding & Admin Auth ✅ _(Completed)_
- `apps/admin` Vite + SolidJS + Tailwind SPA on dev port `5177`, base path `/admin/`.
- Dedicated `/trpc-admin/*` router (`adminRouter.ts`) with server-enforced `kind === "admin"` OTP auth (`health`, `auth.{accounts, me, requestOtp, verifyOtp, logout}`).
- `createAdminApiClient` in `packages/api-client`.
- Unified server mounting (`/admin/*` & `/trpc-admin/*`), ESLint, typecheck, unit & browser tests.

---

### Phase 1 — Admin Navigation Shell & Executive Dashboard (`/`) ✅ _(Completed)_
**Goal:** Replace the placeholder `HomePage` with the full executive overview from legacy `AdminHomePage.tsx` and establish the persistent admin navigation bar.

#### Navigation Shell
- Top navigation bar with links to: **Inicio** (`/`), **Empleados** (`/empleados`), **Cierres** (`/cierres`), **Trimestres** (`/trimestres`), **Estadísticas** (`/estadisticas`), **Ajustes** (`/ajustes`), plus optional quick-link to `/center/`.
- Responsive mobile drawer/menu.

#### Dashboard Widgets (`AdminHomePage`)
1. **Highlights & Quick Actions:**
   - **Pending Holiday Requests** list with inline **Approve / Reject** actions (with confirmation dialog and email notification to the worker).
   - Quick-open buttons for **Libro Firmas** (Worker Hour Book timeline + PDF download) and **Calendario Vacaciones** (Holidays/Closures timeline).
2. **Efectivo en Caja (Current Cash per Center):**
   - Live cash balance per active physical center (including `settings.cashAdjustments` and bank deposits).
3. **IVA a Pagar (Quarterly VAT Summary):**
   - Estimated VAT payable for Q1, Q2, Q3, and Q4 of the current year.
4. **Online Liability Cards:**
   - **Regalos Online:** total value of unused valid gifts vs. expired gifts.
   - **Compras / Bonos:** total value of unused valid bonuses/purchases vs. expired ones.
5. **Hoy (Today's Cash Summary):**
   - Aggregated cash & card breakdown across all centers for today.
6. **Period Comparisons (`ComparingSummary`):**
   - Side-by-side revenue comparison vs. previous year for **Este Mes**, **Este Trimestre**, and **Este Año**.

#### Backend (`/trpc-admin`)
- `dashboard.overview`: aggregated query returning cash balances per center, today's cash summary, quarterly VAT (Q1–Q4), unused/expired gifts & bonuses, period comparisons (month/quarter/year vs. prior year), and pending holiday requests.

---

### Phase 2 — Studio & Operations Settings (`/ajustes` — Part 1)
**Goal:** Build the `/ajustes` vertical-tab layout and implement the core operational configuration tabs.

#### Tabs Included
1. **Ajustes Generales (`SettingsPanel`):**
   - `bookingOnlineEnabled` toggle.
   - `cashAdjustments` numeric input per active physical center.
   - `minDaysHolidayRequest` (advance notice days for worker holiday requests).
   - `sendingCharge` and `freeChargeLimit` (online shipping settings).
2. **Centros (`SettingsCenters`):**
   - List, create, edit, and close/reopen beauty centers (`centers` collection: label, address, phone, physical/closed flags, room/capacity metadata).
3. **Calendario y Turnos (`SettingsCalendar` & `SettingsCalendarWeeks`):**
   - Weekly shift rotation editor per center & worker (assign workers to center/day/hour slots, manage multi-week rotation patterns, add/clone schedule versions with effective dates).
4. **Equipos (`SettingsEquipments`):**
   - CRUD for equipment/machines (`equipments` collection: name, per-center unit count / room constraints, linked treatments).
5. **Citas Rápidas / Procesos (`SettingsProcesses`):**
   - CRUD for quick-booking process templates and color codes (`processes` collection).

_(Note: legacy `SettingsWorkers` tab is consolidated into `/empleados` in Phase 4.)_

#### Backend (`/trpc-admin`)
- `settings.get` / `settings.update`
- `centers.{list, create, update}`
- `calendars.{list, save, delete}`
- `equipments.{list, create, update, delete}`
- `processes.{list, create, update, delete}`

---

### Phase 3 — Catalog & Marketing Settings (`/ajustes` — Part 2)
**Goal:** Complete the remaining 6 catalog & marketing tabs in `/ajustes`, supporting bilingual fields (ES/EN) where present in the new schema.

#### Tabs Included
1. **Tratamientos (`SettingsTreatments`):**
   - Searchable list, create, edit, **clone** (`SettingsCloneModal`), and soft-delete (`treatments` collection: category/type, title/description ES & EN, price, duration, equipment requirements, online booking visibility).
2. **Productos (`SettingsProducts`):**
   - Searchable list, create, edit, and soft-delete (`products` collection: category/brand, title/description ES & EN, price, visibility, image reference).
3. **Bonos (`SettingsBonusCards`):**
   - CRUD for bonus cards & credit/session packs (`bonuses` collection: title ES & EN, included treatments or credit amount, price, validity, online visibility).
4. **Beauty Parties (`SettingsBeautyParties`):**
   - CRUD for beauty party packages (`beauty_parties` collection: title/description ES & EN, price, visibility, images).
5. **Promociones (`SettingsPromotions`):**
   - CRUD for promotions (`promotions` collection: date range, discount type/value, target treatments/products/bonuses, active state).
6. **Novedades (`SettingsNews`):**
   - CRUD for news/highlights (`news` collection: title/body ES & EN, date, image, visibility).

#### Backend (`/trpc-admin`)
- `treatments.{list, create, update, clone, delete}`
- `products.{list, create, update, delete}`
- `bonuses.{list, create, update, delete}`
- `beautyParties.{list, create, update, delete}`
- `promotions.{list, create, update, delete}`
- `news.{list, create, update, delete}`

---

### Phase 4 — Employees (`/empleados`) & Center Closures (`/cierres`) ✅ _(Completed)_
**Goal:** Port `AdminWorkersPage` and legacy `SettingsWorkers` with a clean separation between **HR / Employees** (`/empleados`) and **Center Bank Holidays & Closures** (`/cierres`). See detailed breakdown in [admin-empleados-plan.md](./admin-empleados-plan.md) and [admin-worker-holidays-plan.md](./admin-worker-holidays-plan.md).

#### Page `/cierres` — Festividades y Cierres
- Filter by year, center, type (`bankHoliday` / `closure`), and search text.
- Multi-center creation modal for **Festividad** (`bankHoliday`) and **Cierre** (`closure`) and delete with confirmation.

#### Page `/empleados` — 4 Tabs
1. **Equipo (from legacy `SettingsWorkers`):**
   - List, create, edit, and soft-delete workers (`fullName`, `label`, `email`, `breakTimeDuration`, `autoAcceptHours`, `isWaitingList`, treatment capabilities & custom `±15'` durations; `totalHolidays` deprecated in favor of `workerHolidays`).
   - Direct profile photo upload (`POST /api/admin/workers/photo`, persisted in MongoDB `media_assets` and served via `mediaProxy.ts`).
2. **Vacaciones y Bajas (`SettingsClosures` worker scope + `workerHolidays` ledger + `AdminWorkerTimelineView`):**
   - Pending worker holiday requests with inline **Approve / Reject** (confirmation + automated email notification).
   - Annual holiday ledger (`workerHolidays` collection) with FEFO expiry calculation (`computeWorkerHolidayBalance`), single/multi-worker day movements (`±0.5`), year initialization with optional carryover, and one-time legacy import (CLI + UI button).
   - Manual creation of **Vacaciones** (`holiday`) and **Baja** (`exception`) and visual **Calendario Vacaciones** monthly timeline modal.
3. **Horas y Rendimiento (Redesigned Operational KPIs + `Libro de Firmas` PDF):**
   - Quick period presets (`Este mes`, `Mes anterior`, `Últimos 3 meses`, `Este año`), custom dates, and center filter.
   - 4 KPI cards with previous-period deltas (cabin occupancy `%` using merged non-overlapping client booking intervals, `€/h` worked, worked vs. planned hours capped to today, completed appointments).
   - Sortable per-worker performance table (with Spanish metric tooltips) and per-center performance cards.
   - **Real PDF generation** (`GET /api/admin/worker-hour-book` via `pdfkit`, full team or per-worker) with monthly attendance tables, totals, and company/worker signature boxes.
4. **Envía Documentos (`ManagmentDocumentsUpload`):**
   - Multi-PDF drag-and-drop upload -> server extracts text per page (`unpdf`) and matches workers (accent/order insensitive) -> admin previews matches & unmatched pages (with manual assignment dropdown), toggles recipients, sets email subject, and sends individual split PDF attachments (`pdf-lib`) via email.

#### Backend
- `/trpc-admin`: `workers.{list, create, update, delete}`, `workerHolidays.{list, create, update, delete, importLegacy, initializeYear}`, `closures.{list, createCenter, createWorkerAbsence, updateStatus, delete}`, `hr.{holidaySummary, worktimeSummary, hourBook}`.
- CLI migration: `pnpm --filter @in-and-out/server migrate:worker-holidays`.
- Hono HTTP routes:
  - `POST /api/admin/workers/photo` (multipart image upload)
  - `GET /api/admin/worker-hour-book` (real PDF stream)
  - `POST /api/admin/worker-documents/preview` & `POST /api/admin/worker-documents/send` (multipart PDF split & batch email)

---

### Phase 5 — Quarterly Billing & BBVA Finance (`/trimestres`) ✅ _(Completed)_
**Goal:** Port `QuarterBillingPage` for full accounting, BBVA bank statement reconciliation, VAT calculation, and batch invoicing.

#### Features
1. **Quarter Multi-Selector (`QuarterAutocomplete`):**
   - Select one or multiple quarters (e.g., Q1–Q4 across years) to drive all panels.
2. **Gastos BBVA (`BillsReview`):**
   - Filter BBVA expense entries by search text and payment typology (`credit-card-payment`, `direct-bank-payment`, `wire-payment`, `generic-payment`, `salary-payment`, `social-security-payment`, `tax-payment`, etc.).
   - Checkbox marking for reconciliation and **Excel (`.xlsx`) export** (`Gastos BBVA In&Out <period>.xlsx`).
3. **Extractos BBVA (`BBVAFileUpload`):**
   - Drag-and-drop CSV upload for BBVA bank statements -> server parses, classifies transaction types, deduplicates, and inserts into MongoDB (porting `get-bbva-entries.ts`), returning `{ inserted, skipped }` summary.
4. **Facturas (`QuarterPreview`):**
   - Pre-emitted bills count and "related to emitted" bills detection.
   - Batch bill generation (`generateBills`) for a single quarter.
   - Card vs. cash totals, VAT output vs. input breakdown, payroll/tax/social-security summary, and downloadable quarterly billing reports/PDFs.
5. **Beneficios (`BenefitsPreview`):**
   - Net profit per physical center (allocating online revenue and BBVA expenses proportionally by physical center revenue share), with a **"Solo facturas emitidas"** filter toggle.
6. **Compara (`TrimestralSummary`):**
   - Quarter-over-quarter and year-over-year revenue/expense comparison table.

#### Backend
- `/trpc-admin`: `finance.{bbvaSummary, quarterPreview, generateBills, benefitsPreview, trimestralSummary}`.
- Hono HTTP routes:
  - `POST /api/admin/bbva/upload` (multipart CSV upload & import)
  - `GET /api/admin/quarter-bills/export` (PDF/report export as needed)

---

### Phase 6 — Statistics (`/estadisticas`) ✅ _(Completed)_
**Goal:** Reimagine legacy `StatisticsPage` into an executive Business Intelligence dashboard with interactive SVG visualizations and actionable insights.

#### Features
1. **Resumen y Tendencias:** 6 KPI hero cards with previous-period deltas (Ingresos, Ticket Medio, Citas, Reserva Online %, Clientas Únicas, Antelación Media), interactive SVG area/line trend chart (auto daily/weekly/monthly), Rendimiento por Centro, and Payment Mix SVG donut chart.
2. **Mapa de Demanda:** Interactive Day-of-Week × Hour thermal heatmap matrix with multi-select Empleadas & Tratamientos filters, `Citas` / `Horas` toggle, row/column totals, and auto-detected insights (Hora Punta, Franja Valle / Oportunidad Promo, Día Más Fuerte).
3. **Servicios y Catálogo:** Categories & sortable treatments ranking with cabin profitability (`€/hora`), plus Top Productos & Top Bonos vendidos.
4. **Clientas y Fidelización:** Retention KPIs, client segmentation bar (VIP / Recurrentes / 1ª visita / En riesgo), Top 15 clientas, and actionable win-back list of habitual clients absent 60–180 days.

#### Backend (`/trpc-admin`)
- `statistics.overview` & `statistics.demandHeatmap` (`apps/server/src/repositories/adminStatistics.ts`).

---

### Phase 7 — Optional / Deferred Modules (To Confirm)
These existed in the legacy app and should be explicitly confirmed before implementing:
- **Gestoría (`/gestoria`):** Dedicated accountant view (read-only `BillsReview` + `QuarterPreview`). Decide whether to keep as a route inside `apps/admin` or a separate limited role.
- **Nube (`/nube` — `CloudPage`):** Legacy FTP/file browser (`StorageModule.ts`). Decide if still needed or superseded by direct media upload inside Settings tabs.
- **WhatsApp (`/whatsapp` — `WhatsappPage`):** Legacy WAHA/WhatsApp Web chat module (`WhatsappModule.ts`). Decide if still needed.

---

## 4. Verification Strategy (Per Phase)

Every phase must ship with:
1. **Domain Zod Schemas:** Input/output contracts in `packages/domain/src/schemas/admin*.ts`.
2. **Server Unit Tests:** Vitest tests in `apps/server/src/trpc/adminRouter.test.ts` (and repository tests) verifying both business logic and `desktopAdminProcedure` authorization enforcement.
3. **Browser Component Tests:** Vitest + Playwright tests in `apps/admin/src/` covering critical user flows for each new page.
4. **Full Workspace Checks:** `pnpm typecheck`, `pnpm lint`, `pnpm build`, and targeted Vitest runs passing before merge.
