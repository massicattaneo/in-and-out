# Piano di Migrazione `/trimestres` (`apps/admin`)

> **Stato:** ✅ Completato  
> **Scope:** Migrazione completa della route legacy `/es/trimestres/` (`QuarterBillingPage`) da `../in-and-out-belleza` in `apps/admin` (`/trimestres`), `apps/server` (`/trpc-admin/*` + rotte HTTP binarie) e `packages/domain`.  
> **Correlati:** [Admin Plan](./admin-plan.md) · [Admin Ajustes Plan](./admin-ajustes-plan.md)

---

## 1. Audit della Route Legacy (`/es/trimestres/`)

Nel repository legacy `../in-and-out-belleza`, `QuarterBillingPage.tsx` è un layout a 2 colonne (7/12 sinistra, 5/12 destra) controllato da un selettore multi-trimestre:

| Modulo Legacy | File Principali | Funzionalità |
| --- | --- | --- |
| **Selettore Trimestri** | `QuarterAutocomplete.tsx` | Multi-selezione sugli ultimi 8 trimestri. Default intelligente: se siamo nei primi 15 giorni del trimestre seleziona il trimestre precedente (`Q-1`), altrimenti quello corrente (`Q0`). |
| **Gastos BBVA** (colonna sx) | `BillsReview.tsx` | Lista movimenti BBVA negativi (`amount < 0`) nel periodo selezionato, ricerca testuale (descrizione/importo), filtro multi-tipologia, checkbox di spunta riconciliazione (`MARCADO`), totale filtrato e pulsante **Descargar XLSX** (`Gastos BBVA In&Out <periodo>.xlsx`). |
| **Tab 1 — Extractos BBVA** | `BBVAFileUpdalod.tsx`, `server.ts` (`/api/bbva/updload`), `mongo.ts` (`insertBBVAMonthExtract`), `get-bbva-entries.ts` | Drag & drop multi-file CSV BBVA → parsing righe, classificazione automatica in 11 tipologie (`pos-deposit`, `cash-deposit`, `stripe-deposit`, `salary-payment`, `social-security-payment`, `tax-payment`, `wire-payment`, `credit-card-payment`, `direct-bank-payment`, `generic-deposit`, `generic-payment`), deduplicazione in `bbva`, riepilogo `Detectados / Skipped / Inserted`. |
| **Tab 2 — Facturas** | `QuarterPreview.tsx`, `useQuarterFinance.ts`, `server.ts` (`/api/generate-bills`, `/api/download-bills`), `createPdfBills.ts` | Calcolo fatture già emesse (`preemitted`), rilevamento righe **relacionadas con emitidas** (stesso `clientId` e stesso giorno senza `billNumber`), preview fatture da emettere (tutte le carte + contanti fino a copertura `cash-deposit` BBVA), tabella per centro (`Tarjetas`, `Efectivo`, `Clientes`), riepilogo spese deducibili e **IVA a pagar (21%)**, generazione batch fatture (`canEmit` solo se è selezionato **1 solo trimestre**) e download PDF multi-pagina con copertina riepilogativa. |
| **Tab 3 — Beneficios** | `BenefitsPreview.tsx` | Calcolo beneficio netto per centro fisico: ripartisce proporzionalmente incassi online (`!physical`) e spese BBVA (`amount < 0`, esclusi `generic-deposit`) in base al peso degli incassi di ciascun centro fisico. Toggle **"Solo facturas emitidas"**. |
| **Tab 4 — Compara** | `TrimestralSummary.tsx`, `ComparingSummary.tsx`, `mongo.ts` (`cashSummary`) | Selettore trimestre (`Q1`–`Q4`) con 3 tabelle mensili di confronto anno corrente vs. anno precedente per ciascun centro attivo + totale. |

---

## 2. Miglioramenti Architetturali e UX rispetto al Legacy

Mantenendo **100% di fedeltà alle regole contabili e fiscali**, risolviamo i limiti tecnici e UX del legacy:

1. **Calcoli finanziari lato server (non più nel browser):**
   - Nel legacy `useQuarterFinance.ts` scaricava tutte le righe `cash`, `bbva` e tutti i `users` nel client per calcolare anteprime e IVA.
   - Nel nuovo monorepo tutti i calcoli (`quarterPreview`, `benefitsPreview`, `quarterComparison`) girano in `apps/server` con funzioni pure testabili con Vitest.
2. **Fix di bug legacy rilevati nell'audit:**
   - **Divisione per zero in `BenefitsPreview`:** nel legacy `physical[id] / totalPhysical` produceva `NaN` su trimestri senza incassi fisici → gestito con guard `totalPhysical > 0`.
   - **Timezone `Europe/Madrid`:** nel legacy `generate-bills` e `cashSummary` usavano confini giorno/mese in UTC → usiamo `Europe/Madrid` (riutilizzando `getMadridDayRange` / `getMadridDateParts` di `apps/server/src/repositories/booking.ts`).
   - **Tipizzazione mista `billNumber` (string/number):** nel DB legacy convivono `billNumber` numerici e stringa; normalizziamo le query MongoDB e riutilizziamo `computeNextBillNumber` da `desktopBills.ts`.
   - **Deduplicazione BBVA efficiente:** invece di caricare l'intera collection `bbva` in RAM ad ogni upload, filtriamo per intervallo `[minDate, maxDate]` e deduplicando anche eventuali righe duplicate nello stesso CSV.
   - **Export `.xlsx` server-side:** rimuoviamo la dipendenza client-side `xlsx` (pesante e con advisory storiche) usando `exceljs` lato server (`POST /api/admin/finance/bbva-export`).
   - **Endpoint senza typo:** `/api/admin/bbva/upload` invece di `/api/bbva/updload`.
3. **Miglioramenti UX in `apps/admin`:**
   - **Header & navigazione:** voce dedicata **`Trimestres`** nella barra superiore (subito dopo `Inicio`).
   - **Barra superiore Trimestri:** chip cliccabili multi-selezione (ultimi 8–12 trimestri raggruppati per anno) + intervallo date leggibile + stato immediato ("1 trimestre seleccionado · Emisión habilitada" vs "Varios trimestres · Modo consulta").
   - **Gastos BBVA:** badge colorati leggibili in spagnolo per ogni tipologia (es. `Tarjeta`, `Domiciliación`, `Transferencia`, `Nómina`, `Seg. Social`, `Impuestos`), conteggio spuntati (`Marcados: X`), e pulsante `Descargar XLSX`.
   - **Facturas:** KPI cards in alto (`Entradas`, `Gastos deducibles`, `IVA a pagar`) + tabella per centro chiara + banner guidato quando esistono righe *relacionadas* da allineare prima della generazione batch + modale di conferma esplicita prima di `Generar facturas`.
   - **Beneficios:** oltre al netto finale per centro, mostra la scomposizione (`Ingresos centro`, `Online asignado`, `Gastos BBVA asignados`, `Beneficio neto`) e il totale complessivo.
   - **Compara:** selettore **Anno + Trimestre** (nel legacy l'anno era bloccato a quello corrente), colonne `Año actual`, `Año anterior`, `Δ €` e `Δ %` con colori semantici, più card riepilogativa del trimestre intero.

---

## 3. Architettura & Contratti

### 3.1 Domain Schemas (`packages/domain/src/schemas/adminFinance.ts`)
Esportati da `packages/domain/src/index.ts`:
- `bbvaTypeSchema` (le 11 tipologie esistenti in `commerce.ts`) e label/gruppi condivisi.
- `adminFinancePeriodInputSchema` (`fromMs`, `toMs`).
- `adminBbvaEntrySchema`, `adminBbvaListResponseSchema`, `adminBbvaUploadResponseSchema` (`total`, `inserted`, `skipped`).
- `adminQuarterPreviewResponseSchema`:
  - `canPreview`, `preemittedCount`, `relatedToUpdateIds`, `relatedToUpdateCount`
  - `toEmitCount`, `toEmitIds`, `allBillsCount`, `allBillNumbers`
  - `centersBreakdown[]` (`centerId`, `label`, `cardEur`, `cashEur`, `newClientsCount`)
  - `totals` (`cardEur`, `cashEur`, `inputsEur`, `newClientsCount`)
  - `expensesByType` (`socialSecurityEur`, `salariesEur`, `taxesEur`, `deductibleOutputsEur`)
  - `vatSubjectEur`, `vatPayableEur`
- `adminGenerateBillsInputSchema` (`ids: string[]`) & `adminGenerateBillsResponseSchema` (`updatedEntries`, `generatedBills`).
- `adminBenefitsInputSchema` (`fromMs`, `toMs`, `onlyEmitted: boolean`) & `adminBenefitsResponseSchema` (righe per centro fisico + `totalOnlineEur`, `totalExpensesEur`, `totalNetEur`).
- `adminQuarterComparisonInputSchema` (`year`, `quarter: 1 | 2 | 3 | 4`) & `adminQuarterComparisonResponseSchema` (3 mesi + totale trimestre, ciascuno con righe per centro: `currentEur`, `previousEur`, `deltaEur`, `deltaPct`).

### 3.2 Backend (`apps/server`)

#### Repository & Pure Logic
- `apps/server/src/repositories/bbvaParser.ts`:
  - `classifyBbvaEntry({ date, description, amount })` — porting 1:1 di `getBBVAEntry` (inclusi gli shift di data per `pos-deposit` del lunedì `-3g` / altri giorni `-1g` e `salary-payment` giorni `1..14` → fine mese precedente).
  - `parseBbvaCsvBuffer(buffer)` — parsing robusto di CSV BBVA (UTF-8 / Latin-1 fallback, `\r\n`, righe vuote).
- `apps/server/src/repositories/adminFinance.ts`:
  - `listBbvaEntries(db, { fromMs, toMs })`
  - `importBbvaCsvFiles(db, files)` (deduplicazione per finestra temporale + inserimento in `bbva`)
  - `getQuarterPreview(db, { fromMs, toMs })` (porting fedele di `useQuarterFinance.ts` lato server)
  - `generateQuarterBills(db, { ids })` (assegnazione sequenziale `billNumber` per centro + raggruppamento stesso `clientId` stesso giorno Madrid)
  - `getBenefitsPreview(db, { fromMs, toMs, onlyEmitted })`
  - `getQuarterComparison(db, { year, quarter })`
- `apps/server/src/pdf/createQuarterBillsPdf.ts`:
  - Genera PDF multi-pagina con `pdfkit` riutilizzando `pdfTheme.ts` e la struttura fattura di `createBillPdf.ts`: pagina 1 riepilogo per centro, pagine successive una per ciascun `billNumber` ordinato cronologicamente.

#### tRPC Router (`apps/server/src/trpc/adminRouter.ts`)
Sotto namespace `finance` (tutto protetto da `desktopAdminProcedure`):
- `finance.bbvaList` (query)
- `finance.quarterPreview` (query)
- `finance.generateBills` (mutation)
- `finance.benefitsPreview` (query)
- `finance.quarterComparison` (query)

#### Rotte HTTP Binarie (`apps/server/src/routes/adminFinanceRoutes.ts`, registrate in `app.ts`)
Protette con verifica Bearer token admin (`desktopAdminProcedure`-equivalent):
- `POST /api/admin/finance/bbva-upload` — `multipart/form-data` con 1..N file `.csv` → `{ total, inserted, skipped }`.
- `POST /api/admin/finance/bbva-export` — JSON `{ fromMs, toMs, checkedIds: string[], periodLabel: string }` → stream `.xlsx` (`Gastos BBVA In&Out <periodLabel>.xlsx`).
- `POST /api/admin/finance/bills-pdf` — JSON `{ billNumbers: string[], periodLabel?: string }` → stream `application/pdf` (`facturas-<periodLabel>.pdf`).

### 3.3 Frontend (`apps/admin`)
- Route `/trimestres` in `apps/admin/src/App.tsx` + link `Trimestres` nella header.
- Pagina `apps/admin/src/pages/TrimestresPage.tsx` e componenti modulari in `apps/admin/src/components/trimestres/`:
  - `quarterUtils.ts` (generazione trimestri, default 15 giorni, formattazione periodo/valuta)
  - `QuarterSelectorBar.tsx` (multi-selezione trimestri chiara + indicatore singolo/multiplo)
  - `BbvaExpensesPanel.tsx` (lista filtrabile, checkbox riconciliazione, export `.xlsx`)
  - `BbvaUploadTab.tsx` (drag & drop CSV multiplo + esito `Detectados / Omitidos / Insertados` + refresh automatico dati)
  - `QuarterBillsTab.tsx` (KPI IVA, tabella centri, banner *relacionadas*, generazione batch con modale conferma, download PDF)
  - `BenefitsTab.tsx` (toggle *Solo facturas emitidas*, scomposizione profitti per centro fisico)
  - `QuarterCompareTab.tsx` (selettore anno/trimestre, 3 mesi + totale YoY)

---

## 4. Piano di Implementazione (3 Milestone)

### Milestone 1 — Fondamenta, BBVA Upload, Gastos BBVA & Export `.xlsx` ✅ _(Completata)_
**Obiettivo:** Mettere online `/trimestres` con navigazione, selettore multi-trimestre, lista spese BBVA filtrabile, upload CSV BBVA e download Excel `.xlsx`.
- [x] Creare `packages/domain/src/schemas/adminFinance.ts` ed esportarlo da `packages/domain/src/index.ts`.
- [x] Installare `exceljs` in `apps/server`.
- [x] Implementare `apps/server/src/repositories/bbvaParser.ts` + unit test (`bbvaParser.test.ts`) su tutte le 11 tipologie e gli shift di data (`pos-deposit`, `salary-payment`).
- [x] Implementare `listBbvaEntries` e `importBbvaCsvFiles` in `apps/server/src/repositories/adminFinance.ts`.
- [x] Esporre `finance.bbvaList` in `adminRouter.ts` e le rotte `POST /api/admin/finance/bbva-upload` e `POST /api/admin/finance/bbva-export` in `adminFinanceRoutes.ts` (registrate in `app.ts`).
- [x] Creare `TrimestresPage.tsx`, `QuarterSelectorBar.tsx`, `BbvaExpensesPanel.tsx`, `BbvaUploadTab.tsx` e collegare `/trimestres` nella header in `App.tsx`.
- [x] Test server (parser, deduplicazione, auth, export xlsx) + test browser Playwright in `apps/admin`.

### Milestone 2 — Facturas, Calcolo IVA, Generazione Batch & PDF Trimestrale ✅ _(Completata)_
**Obiettivo:** Completare la tab **Facturas** con preview contabile, allineamento *relacionadas*, emissione batch e download del PDF completo.
- [x] Implementare `getQuarterPreview` e `generateQuarterBills` in `apps/server/src/repositories/adminFinance.ts` (con unit test completi su `cash-deposit`, round-robin contanti per centro, `preemitted`, `toUpdate` relacionadas, calcolo IVA 21%, numerazione progressiva `billNumber`).
- [x] Implementare `apps/server/src/pdf/createQuarterBillsPdf.ts` (copertina riepilogativa per centro + 1 pagina per fattura con stile `pdfTheme.ts`) + unit test PDF.
- [x] Esporre `finance.quarterPreview`, `finance.generateBills` in `adminRouter.ts` e `POST /api/admin/finance/bills-pdf` in `adminFinanceRoutes.ts`.
- [x] Implementare `QuarterBillsTab.tsx` con:
  - Card riepilogo (`Emitidas`, `Pendientes`, `Relacionadas`)
  - Flow guidato per `Generar relacionadas`
  - Tabella per centro (`Tarjetas`, `Efectivo`, `Nuevos clientes`)
  - Riepilogo fiscale (`Seguridad Social`, `Salarios`, `Tributos e Impuestos`, `Gastos deducibles`, `Sujeto a IVA`, `IVA a pagar`)
  - Bottone `Generar facturas` (solo quando 1 trimestre è selezionato, con modale di conferma) e bottone `Descargar facturas (PDF)` quando `toEmit === 0`.
- [x] Test server + test browser Playwright per `QuarterBillsTab`.

### Milestone 3 — Beneficios, Compara YoY & Rifinitura Finale ✅ _(Completata)_
**Obiettivo:** Completare le tab **Beneficios** e **Compara**, aggiornare `docs/admin-plan.md` e verificare l'intera suite.
- [x] Implementare `getBenefitsPreview` e `getQuarterComparison` in `apps/server/src/repositories/adminFinance.ts` + unit test (inclusi edge case `totalPhysical === 0`, toggle `onlyEmitted`, confini mese `Europe/Madrid`).
- [x] Esporre `finance.benefitsPreview` e `finance.quarterComparison` in `adminRouter.ts`.
- [x] Implementare `BenefitsTab.tsx` e `QuarterCompareTab.tsx` in `apps/admin/src/components/trimestres/`.
- [x] Aggiornare `docs/admin-plan.md` (Phase 5 → `✅ Completed`) e marcare questo piano come completato.
- [x] Verifica finale: Vitest server + Vitest browser (`--project admin`), `pnpm lint`, `typecheck`, `build`.

---

## 5. Criteri di Verifica (Per Ogni Milestone)
1. **Unit & Integration Test Server:** `pnpm --filter @in-and-out/server exec vitest run` su `bbvaParser.test.ts`, `adminFinance.test.ts`, `adminFinanceRoutes.test.ts`, `createQuarterBillsPdf.test.ts`.
2. **Browser Tests Admin:** `pnpm exec vitest run --project admin` (Playwright Chromium).
3. **Quality Gates:** `pnpm lint` (0 errori / 0 warning), `pnpm --filter @in-and-out/admin typecheck`, `pnpm --filter @in-and-out/server typecheck`, `pnpm --filter @in-and-out/admin build`.
