# Piano di Migrazione: `/empleados` e `/cierres` (`apps/admin`)

> **Stato:** Approvato — Pronto per l'implementazione  
> **Ambito:** Analisi delle funzionalità legacy di `/es/empleados/` e `/es/adjustes/` (tab `Empleados`) in `../in-and-out-belleza`, e piano di implementazione in `apps/admin` con separazione tra gestione **Empleados** (`/empleados`) e **Festividades y Cierres** (`/cierres`).  
> **Riferimenti:** [Admin Plan](./admin-plan.md) · [Worker Holidays Plan](./admin-worker-holidays-plan.md) · [Architecture](./architecture.md) · [Database](./database.md)

---

## 1. Analisi delle Vecchie Funzionalità (Legacy Audit)

### 1.1 Cosa c'era in `/es/empleados/` (`AdminWorkersPage.tsx`)
Nella vecchia app (`../in-and-out-belleza/apps/admin`), `/es/empleados/` aveva un layout a due colonne su desktop (e 2 tab su mobile in `AdminWorkersMobile.tsx`):

1. **Colonna sinistra (`SettingsClosures.tsx`) — Tutto mescolato in un'unica lista:**
   - Leggeva la collection MongoDB `closures` filtrata per **anno** (anno corrente e anno successivo) e ricerca testuale (`GenericFinder`).
   - Mescolava **4 tipologie diverse** nello stesso elenco:
     - `bankHoliday` (**FESTIVIDAD**) — riferita a uno o più **centri** (`centerIndex`).
     - `closure` (**CIERRE**) — riferita a uno o più **centri** (`centerIndex`).
     - `holiday` (**VACACIONES**) — riferita a un **dipendente** (`workerIndex`), con stato `pending` | `accepted` | `rejected`.
     - `exception` (**BAJA**) — riferita a un **dipendente** (`workerIndex`).
   - Creazione tramite `SettingsAddClosureModal.tsx`:
     - Per `bankHoliday` / `closure`: descrizione, multi-selezione centri (default tutti), date `from`/`to` (crea un documento per ogni centro selezionato).
     - Per `holiday` / `exception`: dipendente (attivi, non lista d'attesa), descrizione (nascosta per `holiday`, prefissata con nome dipendente), date `from`/`to`, stato automatico `accepted`.
   - Azioni sulla lista:
     - **Approva / Rifiuta** per le richieste `holiday` in stato `pending` (dialog di conferma + `PUT closures/:id` + invio email automatica al dipendente con oggetto `"Vacaciones aprobadas"` / `"Vacaciones rechazadas"`).
     - **Elimina** record (`DELETE closures/:id` con conferma).

2. **Colonna destra — 3 Tab:**
   - **Tab 1 — `HORAS DE TRABAJO` (`WorkerWorktimeSummary.tsx` + `useWorktime.tsx`):**
     - Interroga la collection `worktime` per l'anno corrente (`status !== "not-worked"`).
     - **Contribución por trabajador:** percentuale di ore lavorate da ciascun dipendente sul totale (evidenziando in rosso gli ex dipendenti `deleted`).
     - **Rendimiento por centro:** incrocia le ore lavorate con il riepilogo cassa dell'anno (`cash` positivi per centro) per mostrare `€/hora` del centro (calcolata tra min `from` e max `to` giornaliero) e `€/hora y trabajador`.
   - **Tab 2 — `VACACIONES` (`WorkerHolidaySummary.tsx`):**
     - Elenco dipendenti attivi (escluse liste d'attesa e chi ha `totalHolidays` vuoto) con conteggio `USADAS X de Y` per l'anno corrente.
     - Il calcolo (`calculateHolidayDuration` e `getTotalHolidays` in `libs/api/utils/src/lib/publicDb.ts`) applica la regola aziendale spagnola: esclude i giorni `bankHoliday` del centro del dipendente e conta i weekend quando il periodo copre la settimana (lunedì–venerdì o termina di venerdì).
   - **Tab 3 — `ENVIA DOCUMENTOS` (`ManagmentDocumentsUpload.tsx` + `splitPDF.ts` + `POST /api/salaries/upload`):**
     - Campo **"Título del correo"** (`subject`) + drag-and-drop di file PDF (es. buste paga mensili / nóminas).
     - **Step 1 (`VER AVANCE`):** il server divide il PDF pagina per pagina (`pdf-lib`), estrae il testo (`pdf-parse`) e abbina ogni pagina al dipendente verificando che tutti i token di `worker.fullName` compaiano nel testo; restituisce lista `{ workerId, pages, name, selected }`.
     - **Step 2 (`ENVIAR CORREOS`):** l'admin vede i match, può attivare/disattivare la checkbox per singolo dipendente (disabilitata se manca `worker.email`) e invia un'email individuale a ciascun dipendente selezionato con le rispettive pagine PDF allegate.

3. **Versione Mobile (`AdminWorkersMobile.tsx`):**
   - Solo 2 tab: **VACACIONES** (richieste `pending` con Approva/Rifiuta + lista `accettate/totali` per dipendente) e **DOCUMENTOS** (`ManagmentDocumentsUpload`).

4. **Componenti HR correlati presenti su `AdminHomePage.tsx` (ma non dentro `/es/empleados/`):**
   - **`AdminWorkerTimelineView.tsx` (`CALENDARIO VACACIONES`):** timeline visuale per dipendente con ferie (`accepted`/`pending`), `exception` (bajas) e chiusure di centro mappate sui dipendenti di turno.
   - **`AdminWorkerHourBook.tsx` (`LIBRO FIRMAS`):** timeline visuale giornaliera delle ore firmate (`worktime`: `worked`, `pending`, straordinari `> 8h`) + bottone download PDF (`GET /api/worker-hour-book`).

### 1.2 Cosa c'era in `/es/adjustes/` → Tab `Empleados` (`SettingsWorkers.tsx`)
- Lista ricercabile dei dipendenti non eliminati (`db.workers.filter(i => !i.deleted)`) + bottone **Aggiungi** (assegna automaticamente `index = max(index) + 1`, `id = "${index}"`, `breakTimeDuration = 0.5`, `totalHolidays = 16`).
- Form di modifica/creazione con i seguenti campi della collection `workers`:
  - `id` e `index` (sola lettura)
  - `fullName` (Nombre completo, obbligatorio)
  - `label` (Nombre calendario, obbligatorio)
  - `email` (Correo personal, opzionale — usato per OTP worker, notifiche ferie e invio nóminas)
  - `totalHolidays` (Número de días de vacaciones, numerico)
  - `breakTimeDuration` (Pausa comida: `0`, `0.25`, `0.5`, `0.75`, `1` ora)
  - `autoAcceptHours` (Firma horario diario automático, checkbox)
  - `isWaitingList` (Es una lista de espera, checkbox)
  - `treatments` (Autocomplete multi-selezione sui trattamenti attivi + lista con durata personalizzata per dipendente regolabile a step di 15 min `±15'` e rimozione)
  - `photo` (Foto perfil)
- **Soft-delete (`ELIMINA`):** dialog di conferma → imposta `{ deleted: true, email: "" }` (svuotando l'email per revocare l'accesso OTP).

### 1.3 Limiti / Bug del Legacy da Correggere nella Migrazione
- **`closures` promiscua:** festività/chiusure aziendali e ferie/malattie dei singoli dipendenti erano mischiate nella stessa lista.
- **`createPdfWorkerHourBook.ts` incompleto:** nel legacy il file generava un PDF segnaposto (`"ALGO ESPECIAL TE ESPERA!"`) senza i dati reali del libro firme.
- **`splitPDF.ts` su directory condivisa:** usava un path fisso `pdf-salaries/` su disco (rischio collisioni tra richieste concorrenti) e processava solo il primo file anche se l'UI permetteva upload multipli.
- **Timeline e Libro Firmas nascosti nella Home:** utili direttamente dentro `/empleados` (oltre che richiamabili dalla Dashboard).
- **Mutazione in-place in `SettingsWorkers.tsx`:** `array.splice(...)` e modifica diretta di `item.duration` sullo stato React.

---

## 2. Nuova Architettura Proposta

Separiamo in modo netto la gestione delle **persone** da quella del **calendario aziendale dei centri**, spostando l'anagrafica dipendenti da `/ajustes` dentro `/empleados`.

### 2.1 Navigazione Principale di `apps/admin`
Nella topbar di `apps/admin`:
- **Inicio** (`/`)
- **Empleados** (`/empleados`)
- **Cierres** (`/cierres`) — *Festividades y Cierres*
- **Trimestres** (`/trimestres`)
- **Estadísticas** (`/estadisticas`)
- **Ajustes** (`/ajustes`) — *senza il tab `Empleados`, che ora vive in `/empleados`*

---

### 2.2 Pagina `/cierres` — Gestión de Festividades y Cierres
Dedicata esclusivamente alle chiusure a livello di **centro** (`closures` con `type: "bankHoliday" | "closure"`).

- **Toolbar:**
  - Selettore **Año** (anno corrente, anno successivo, più anni precedenti presenti a DB per consultazione).
  - Filtro per **Centro** (Tutti / singolo centro) e per **Tipo** (Todos / Festividad / Cierre).
  - Campo di ricerca testuale (descrizione / centro).
  - Azioni primarie: **+ Festividad** e **+ Cierre**.
- **Lista / Tabella:**
  - Ordinata per data `from` crescente (e `centerIndex`).
  - Mostra: icona + badge tipo (`Festividad` / `Cierre`), descrizione, intervallo date (`Europe/Madrid`), centro associato, azione **Elimina** (con conferma).
  - Opzionale: raggruppamento visivo o badge chiaro per distinguere le festività che impattano tutti i centri vs singolo centro.
- **Modale di creazione (`AddCenterClosureModal`):**
  - Descrizione (default `"FESTIVIDAD"` o `"CIERRE"`).
  - Multi-selezione **Centros** (default: tutti i centri fisici attivi).
  - Date **Desde** e **Hasta** (`YYYY-MM-DD`, salvate come inizio/fine giornata `Europe/Madrid`).
  - Crea un record `closures` per ciascun centro selezionato (stessa semantica MongoDB del legacy, piena compatibilità con `apps/web` e `apps/center`).
- **Impatto trasversale:** le `bankHoliday` create qui alimentano automaticamente il calcolo delle ferie (`calculateHolidayDuration`) e la chiusura degli slot di prenotazione.

---

### 2.3 Pagina `/empleados` — Gestión Integral de Empleados
Struttura pulita a **4 tab principali** (responsive su desktop e mobile, senza dover mantenere un componente mobile separato e monco come `AdminWorkersMobile`):

#### Tab 1: **Equipo** *(migrato da `/es/adjustes/` → `SettingsWorkers`)*
- Master-detail layout (lista ricercabile a sinistra + scheda di modifica a destra; su mobile vista lista → dettaglio).
- Toggle opzionale **"Mostrar inactivos"** (solo consultazione o riattivazione futura; default solo attivi `!deleted`).
- Bottone **+ Nuevo empleado**.
- Scheda dipendente con:
  - Dati anagrafici e HR: `fullName`, `label`, `email`, `breakTimeDuration`, `autoAcceptHours`, `isWaitingList` *(il campo legacy `totalHolidays` è deprecato e sostituito dalla collection `workerHolidays`; link rapido **"Gestionar vacaciones →"** verso il tab `Vacaciones y Bajas`)*.
  - **Foto profilo (`photo`):** anteprima immagine + **upload diretto** (drag-and-drop / file picker `JPEG/PNG/WebP`, max 5 MB) tramite endpoint dedicato `POST /api/admin/workers/photo` (con possibilità di rimuovere/sostituire la foto).
  - Sezione **Tratamientos habilitados**: ricerca/aggiunta trattamenti attivi, durata personalizzata con controlli `-15'` / `+15'` (senza mutazioni in-place) e rimozione.
  - Azione **Eliminar (baja)** con dialog di conferma → soft-delete (`deleted: true, email: ""`).
  - Link rapido a **Calendario / Turnos** (in `/ajustes`) se si vuole modificare il turno settimanale del dipendente.

#### Tab 2: **Vacaciones y Bajas** *(parte dipendente di `SettingsClosures` + `workerHolidays` ledger + `AdminWorkerTimelineView`)*
- **Banner / Sezione "Pendientes de aprobar"** sempre in evidenza in alto quando ci sono richieste `holiday` in stato `pending`:
  - Mostra dipendente, date, giorni effettivi calcolati (`calculateHolidayDuration`), e bottoni **Aprobar** / **Rechazar** (con conferma + invio email automatica tramite `mailer`).
- **Gestione Quote e Movimenti Ferie (`workerHolidays`, vedi [Worker Holidays Plan](./admin-worker-holidays-plan.md)):**
  - **Riepilogo ferie per dipendente (anno selezionato):** tabella con colonne **Empleado**, **Asignados**, **Usados**, **Pendientes**, **Caducados**, **Disponibles** + alert visivo per giorni in scadenza entro 30 giorni.
  - **Dettaglio movimenti per dipendente:** elenco cronologico dei movimenti `workerHolidays` dell'anno (`annual`, `carryover`, `extra`, `adjustment`, con data di scadenza opzionale `expiresAt` e stato `Activo` / `Caduca pronto` / `Caducado` / `Consumido`), con modifica ed eliminazione.
  - **Azioni:** **+ Añadir días** (singolo o multi-dipendente, giorni `+/-` a step `0.5`, categoria, scadenza opzionale, descrizione), **Inicializar año** (copia quote annuali dall'anno precedente + eventuale `carryover` con scadenza) e banner one-click **Importar cuotas legacy** se l'anno è vuoto ed esistono valori legacy `workers.totalHolidays`.
- **Registro Vacaciones y Bajas (anno selezionato):**
  - Filtro per anno, dipendente, tipo (`holiday` / `exception`), stato (`pending` / `accepted` / `rejected`).
  - Azioni: **+ Vacaciones**, **+ Baja** (modale con scelta dipendente, date `from`/`to`, descrizione per `exception`; crea record con `status: "accepted"`).
  - Eliminazione con conferma.
- **Vista Calendario / Timeline (`Calendario Vacaciones`):**
  - Integrata come vista/modale direttamente in questo tab (riutilizzabile anche dalla Dashboard), mostrando per ogni dipendente ferie approvate, ferie pendenti, `bajas` e chiusure del proprio centro.

#### Tab 3: **Horas y Rendimiento** *(`WorkerWorktimeSummary` + `AdminWorkerHourBook`)*
- Selettore **Año** (o periodo `Desde`/`Hasta`, default anno corrente).
- **Contribución por trabajador:** barra/tabella con ore lavorate e `%` sul totale (evidenziando eventuali dipendenti `deleted` con ore nel periodo).
- **Rendimiento por centro:** fatturato di cassa nel periodo incrociato con ore apertura centro (`€/hora`) e ore-dipendente (`€/hora y trabajador`).
- **Libro Firmas:**
  - Vista timeline/griglia mensile per dipendente con stati `worked`, `pending`, e highlight giorni `> 8h` + chiusure/assenze.
  - **Generazione PDF reale (`GET /api/admin/worker-hour-book`):** filtri per periodo (`from`/`to`), centro e/o dipendente; genera con `pdfkit` (usando `pdfTheme.ts` già presente in `apps/server/src/pdf/`) un **Libro Firmas** vero e stampabile, impaginato per dipendente e mese con intestazione azienda/centro, tabella giornaliera (Data, Centro, Ingresso, Uscita, Ore lavorate, Stato / Assenza / Festività), totale ore del mese e spazio firma dipendente/azienda.

#### Tab 4: **Envía Documentos** *(`ManagmentDocumentsUpload`)*
- Campo **"Título del correo"** (`subject`, obbligatorio).
- Upload drag-and-drop di uno o più file PDF (supportando correttamente upload multipli, risolvendo il limite del legacy).
- **Fase 1 — Anteprima (`Ver avance`):** il server estrae e abbina le pagine ai dipendenti; la UI mostra per ogni dipendente abbinato: checkbox selezione (disabilitata se manca `email`), nome calendario, testo estratto, numero pagine, email destinatario, ed eventuale elenco di **pagine non abbinate** (miglioramento rispetto al legacy per evitare invii mancati silenziosi).
- **Fase 2 — Invio (`Enviar correos`):** invia le email individuali con allegati PDF e mostra un riepilogo finale (`enviados` / `errores`).

---

## 3. Contratti Dominio (`packages/domain`)

1. **Logica ferie pura e testata (`packages/domain/src/scheduling/holidays.ts`):**
   - Portare `calculateHolidayDuration` e `getTotalHolidays` (con timezone `Europe/Madrid` coerente con `packages/domain/src/scheduling/adminAvailability.ts`).
   - Implementare `computeWorkerHolidayBalance` per calcolare `allocatedDays`, `usedDays`, `pendingDays`, `expiredDays`, `availableDays` e stato per singolo movimento `workerHolidays` con regola **FEFO** (*First-Expiring, First-Out*) per le righe con `expiresAt`.
   - Portare tutti i casi di test da legacy `publicDb.test.ts` + nuovi unit test per ledger, scadenze FEFO e rettifiche in `packages/domain/src/scheduling/holidays.test.ts`.
2. **Nuova collection & Schemi Zod (`packages/domain/src/schemas/`):**
   - **Collection `workerHolidays`:** `workerHolidayCategorySchema`, `workerHolidayDocSchema` in `scheduling.ts` e registrazione in `COLLECTION_SCHEMAS` (`collections.ts`).
   - **Workers (`adminWorkers.ts`):** `adminWorkerDetailSchema`, `createAdminWorkerInputSchema`, `updateAdminWorkerInputSchema` (senza `totalHolidays`, deprecato), `deleteAdminWorkerInputSchema`.
   - **Worker Holidays (`adminWorkerHolidays.ts`):** `listWorkerHolidaysInputSchema`, `createWorkerHolidayInputSchema`, `updateWorkerHolidayInputSchema`, `deleteWorkerHolidayInputSchema`, `importLegacyWorkerHolidaysInputSchema`, `initializeYearHolidaysInputSchema`.
   - **Closures (`adminClosures.ts`):** `adminClosureItemSchema`, `listAdminClosuresInputSchema` (filtri `year`, `scope: "centers" | "workers" | "all"`, `type`, `status`, `centerIndex`, `workerIndex`), `createCenterClosureInputSchema`, `createWorkerAbsenceInputSchema`, `updateHolidayStatusInputSchema` (`accepted` | `rejected`), `deleteClosureInputSchema`.
   - **HR / Worktime / Documents:** `adminHolidaySummaryOutputSchema` (con breakdown movimenti e scadenze), `adminWorktimeSummaryInputSchema`, `adminWorktimeSummaryOutputSchema`, `adminHourBookInputSchema`, `adminHourBookOutputSchema`, `workerDocumentMatchSchema`.

---

## 4. Backend (`apps/server`)

### 4.1 Repository (`apps/server/src/repositories/`)
- `adminWorkers.ts`:
  - `listAdminWorkers(db, { includeDeleted })`
  - `createAdminWorker(db, input)` (calcolo sicuro di `index = max + 1`, `id = String(index)`)
  - `updateAdminWorker(db, input)`
  - `softDeleteAdminWorker(db, workerId)` (`{ $set: { deleted: true, email: "" } }`)
- `adminClosures.ts`:
  - `listAdminClosures(db, filters)`
  - `createCenterClosures(db, input)` (inserisce un documento per ogni `centerIndex`)
  - `createWorkerAbsence(db, input)` (`holiday` o `exception`, `status: "accepted"`)
  - `updateHolidayStatus(db, { closureId, status, mailer })` (aggiorna stato e invia email al dipendente)
  - `deleteClosure(db, closureId)`
- `adminWorkerHolidays.ts`:
  - `ensureWorkerHolidaysIndexes(db)` (`{ workerIndex: 1, year: 1 }`, `{ year: 1 }`)
  - `listWorkerHolidays(db, { year, workerIndex? })`
  - `createWorkerHoliday(db, input)` (singolo o multi-dipendente)
  - `updateWorkerHoliday(db, input)`
  - `deleteWorkerHoliday(db, id)`
  - `importLegacyWorkerHolidays(db, { year, createdBy })` (migrazione idempotente da `workers.totalHolidays`)
  - `initializeYearHolidays(db, { fromYear, toYear, includeCarryover?, carryoverExpiresAt?, createdBy })`
- Script migrazione CLI una tantum: `apps/server/src/db/migrate-worker-holidays.ts`
- `adminHr.ts`:
  - `getHolidaySummary(db, { year, asOfDate? })` (legge `workerHolidays` + `closures` e calcola il saldo con `computeWorkerHolidayBalance`)
  - `getWorktimeSummary(db, { from, to })` (aggregazione `worktime` + `cash` positivi per centro, riusando la logica di `useWorktimeSummary` + `WorkerWorktimeSummary` lato server invece di scaricare tutto sul client!)
  - `getHourBookData(db, { from, to })` (orari previsti da `calendars`, `worktime` e `closures` dei dipendenti)

### 4.2 Router tRPC (`/trpc-admin/*` — tutto con `desktopAdminProcedure`)
- `workers.list`, `workers.create`, `workers.update`, `workers.delete`
- `workerHolidays.list`, `workerHolidays.create`, `workerHolidays.update`, `workerHolidays.delete`, `workerHolidays.importLegacy`, `workerHolidays.initializeYear`
- `closures.list`, `closures.createCenter`, `closures.createWorkerAbsence`, `closures.updateStatus`, `closures.delete`
- `hr.holidaySummary`, `hr.worktimeSummary`, `hr.hourBook`

### 4.3 Route HTTP Hono (autenticate con Bearer admin token)
- `POST /api/admin/workers/photo`:
  - Riceve `multipart/form-data` con un file immagine (`image/jpeg`, `image/png`, `image/webp`, max 5 MB).
  - Salva l'asset in MongoDB (collection `media_assets` indicizzata per `path`, così resta persistente anche su deploy stateless come EvenNode) sotto path `/uploads/workers/<uuid>.<ext>` e restituisce `{ path }`.
  - Estende `apps/server/src/routes/mediaProxy.ts` per servire prima da `media_assets` su MongoDB (con `Content-Type` e `Cache-Control`) e fare fallback su `LEGACY_MEDIA_ORIGIN` per le vecchie foto.
- `POST /api/admin/worker-documents/preview`:
  - Riceve `multipart/form-data` (uno o più PDF).
  - Usa `pdf-lib` + estrattore testo ESM-compatibile (es. `unpdf` o `pdf-parse`) in memoria / `os.tmpdir()` con directory univoca per richiesta (pulizia in `finally`), evitando collisioni su disco.
  - Restituisce i match per dipendente + eventuali pagine non riconosciute.
- `POST /api/admin/worker-documents/send`:
  - Riceve PDF + `list` selezionata + `subject`.
  - Genera i PDF per dipendente (unendo o allegando le pagine corrispondenti) e invia via `ctx.mailer.send(...)`, restituendo `{ sent, failed }`.
- `GET /api/admin/worker-hour-book`:
  - Query params: `from`, `to`, opzionali `centerIndex` e `workerIndex`.
  - Genera e restituisce un PDF reale del **Libro Firmas** (`apps/server/src/pdf/createWorkerHourBookPdf.ts` basato su `pdfkit` + `pdfTheme.ts`): una sezione/pagina per dipendente e mese, tabella giornaliera con ingresso/uscita/ore/stato (`worked`/`pending`/assenza/chiusura), riepilogo ore mensili e riquadro firma.

---

## 5. Piano di Implementazione Incrementale

| Step | Deliverable | File Principali |
| --- | --- | --- |
| **1. Dominio & Ferie** | Logica `calculateHolidayDuration` / `getTotalHolidays` / `computeWorkerHolidayBalance` (FEFO scadenze) + collection `workerHolidays` + schemi Zod admin workers/workerHolidays/closures/HR + unit test | `packages/domain/src/scheduling/holidays.ts`, `packages/domain/src/schemas/scheduling.ts`, `packages/domain/src/schemas/admin*.ts` |
| **2. Pagina `/cierres`** | Repository `adminClosures` (center scope), procedure tRPC `closures.*`, UI `CierresPage` + modale multi-centro + test | `apps/server/src/repositories/adminClosures.ts`, `apps/admin/src/pages/CierresPage.tsx` |
| **3. `/empleados` — Tab Equipo** | Repository `adminWorkers` (senza `totalHolidays`), procedure tRPC `workers.*`, upload foto (`POST /api/admin/workers/photo` + `mediaProxy.ts`), UI master-detail (ex `SettingsWorkers`) + gestione trattamenti/durate + test | `apps/server/src/repositories/adminWorkers.ts`, `apps/server/src/routes/adminWorkerPhoto.ts`, `apps/admin/src/pages/EmpleadosPage.tsx`, `apps/admin/src/components/empleados/WorkersTab.tsx` |
| **4. `/empleados` — Tab Vacaciones y Bajas** | Repository `adminWorkerHolidays`, script CLI `migrate-worker-holidays.ts`, procedure `workerHolidays.*` + `hr.holidaySummary`, approva/rifiuta con email, gestione movimenti/scadenze/inizializzazione anno, timeline `Calendario Vacaciones` + test | `apps/server/src/repositories/adminWorkerHolidays.ts`, `apps/server/src/db/migrate-worker-holidays.ts`, `apps/admin/src/components/empleados/HolidaysTab.tsx`, `HolidayTimelineModal.tsx` |
| **5. `/empleados` — Tab Horas y Rendimiento** | Repository `adminHr`, procedure `hr.{worktimeSummary, hourBook}`, PDF reale `createWorkerHourBookPdf.ts` (`GET /api/admin/worker-hour-book`), UI metriche + Libro Firmas + test | `apps/server/src/repositories/adminHr.ts`, `apps/server/src/pdf/createWorkerHourBookPdf.ts`, `apps/admin/src/components/empleados/WorktimeTab.tsx` |
| **6. `/empleados` — Tab Envía Documentos** | Route Hono preview/send con `pdf-lib` + mailer, UI drag-and-drop + preview match + invio batch + test | `apps/server/src/routes/adminWorkerDocuments.ts`, `apps/admin/src/components/empleados/DocumentsTab.tsx` |
| **7. Integrazione & Verifiche** | Link nella nav di `apps/admin`, aggiornamento `docs/admin-plan.md`, `pnpm typecheck`, `pnpm lint`, `pnpm build`, Vitest server + browser tests | `apps/admin/src/App.tsx`, `docs/admin-plan.md` |

---

## 6. Decisioni Confermate

1. **PDF `Libro Firmas`:** generazione PDF reale e completa con `pdfkit` (`createWorkerHourBookPdf.ts`), impaginata per dipendente e mese con tabella giornaliera, totali e riquadro firma.
2. **Foto profilo dipendente (`Equipo`):** upload diretto immagine (`POST /api/admin/workers/photo`) con persistenza su MongoDB (`media_assets`) e serving integrato in `mediaProxy.ts` (con fallback a `LEGACY_MEDIA_ORIGIN` per i file legacy).
3. **Rotta chiusure e festività:** `/cierres` (**Cierres y Festividades**), separata da `/empleados`.
4. **Allineamento roadmap:** `docs/admin-plan.md` aggiornato per riflettere `/cierres` e lo spostamento del tab `Empleados` da `/ajustes` dentro `/empleados`.
5. **Vacanze a movimenti (`workerHolidays`):** sostituisce `workers.totalHolidays` (deprecato, migrazione una tantum via script CLI o UI) con una nuova collection MongoDB ledger per dipendente e anno, con supporto a scadenze opzionali (`expiresAt`) calcolate con regola FEFO. Dettagli in [admin-worker-holidays-plan.md](./admin-worker-holidays-plan.md).
