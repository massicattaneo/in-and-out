# Piano di Miglioramento: Gestione Vacanze Dipendenti (`workerHolidays`)

> **Stato:** Approvato — Integrato in [admin-empleados-plan.md](./admin-empleados-plan.md)  
> **Ambito:** Sostituzione del campo statico `workers.totalHolidays` con una nuova collection MongoDB a movimenti (`workerHolidays`) configurabile manualmente per dipendente e anno, con supporto a scadenze opzionali (es. riporto anno precedente).  
> **Riferimenti:** [Admin Empleados Plan](./admin-empleados-plan.md) · [Database](./database.md) · [Admin Plan](./admin-plan.md)

---

## 1. Obiettivo e Motivazione

Nel sistema legacy, i giorni di ferie di ciascun dipendente erano salvati come un singolo numero statico (`workers.totalHolidays`). Questo modello aveva diversi limiti:
- **Nessuna storicità annuale:** cambiare il valore per l'anno in corso alterava retroattivamente anche i riepiloghi degli anni passati.
- **Nessuna tracciabilità:** impossibile distinguere tra quota annua da contratto, giorni riportati dall'anno precedente, giorni extra/premi o rettifiche manuali.
- **Nessuna scadenza:** impossibile gestire giorni riportati dall'anno precedente con una data limite di utilizzo (es. entro il 31 marzo).

Con la nuova collection **`workerHolidays`**, ogni assegnazione o rettifica diventa un **movimento esplicito** configurabile manualmente dall'admin.

---

## 2. Modello Dati MongoDB (`workerHolidays`)

Nuova collection MongoDB (compatibile con **MongoDB 3.6 / wireVersion 6**): **`workerHolidays`**.

### 2.1 Schema Documento (`workerHolidayDocSchema`)

```ts
export const workerHolidayCategorySchema = z.enum([
  "annual",      // Quota annua (es. +22 / +30 giorni)
  "carryover",   // Riporto dall'anno precedente (es. +3 giorni)
  "extra",       // Giorni extra / premio / recupero festività
  "adjustment",  // Rettifica manuale positiva o negativa (+/-)
]);

export const workerHolidayDocSchema = z.object({
  _id: mongoIdSchema,
  workerIndex: z.number().int(),                  // FK logica verso workers.index (come closures e worktime)
  year: z.number().int().min(2000).max(2100),     // Anno solare di competenza (es. 2026)
  days: z.number().refine((v) => v !== 0),        // Giorni (+ o -, supporta anche 0.5)
  category: workerHolidayCategorySchema,
  description: z.string().trim().min(1).max(200), // Causale / nota leggibile
  expiresAt: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),                                  // Scadenza opzionale YYYY-MM-DD (Europe/Madrid)
  created: z.number().int(),                      // Timestamp epoch ms
  updatedAt: z.number().int().optional(),         // Timestamp ultimo aggiornamento ms
  createdBy: z.string().optional(),               // Email/ID admin creatore
});
```

### 2.2 Indici MongoDB

Creati automaticamente in modo idempotente (compatibili MongoDB 3.6):
- `{ workerIndex: 1, year: 1 }` — lettura movimenti per dipendente e anno
- `{ year: 1 }` — riepilogo annuale di tutto il team

### 2.3 Deprecazione di `workers.totalHolidays`

- In `workerDocSchema` (`packages/domain/src/schemas/studio.ts`), `totalHolidays` resta **`optional` in sola lettura** per retrocompatibilità con i documenti legacy già presenti su MongoDB.
- Il campo viene **rimosso** dal form di creazione/modifica dipendente nel tab **Equipo** (`/empleados`) e dagli schemi input `createAdminWorkerInputSchema` / `updateAdminWorkerInputSchema`.
- Il calcolo del saldo ferie legge **esclusivamente** `workerHolidays` (nessun fallback implicito su `workers.totalHolidays`).

---

## 3. Regole di Calcolo (Saldo, Scadenze e FEFO)

Logica pura e testata in `packages/domain/src/scheduling/holidays.ts`:

### 3.1 Calcolo giorni goduti per singola richiesta
Resta invariata la regola aziendale spagnola (`calculateHolidayDuration`), che esclude i `bankHoliday` del centro del dipendente e gestisce i weekend secondo le regole legacy.

### 3.2 Gestione Scadenze (`expiresAt`) — Regola FEFO (*First-Expiring, First-Out*)

Per un dipendente in un dato `year`, valutato alla data di riferimento `asOfDate` (default: oggi in `Europe/Madrid`):

1. **Movimenti positivi con `expiresAt`:** vengono ordinati per `expiresAt` crescente.
2. **Consumo cronologico delle ferie:**
   - Le ferie `accepted` (ordinate per data `from` crescente) consumano prima i movimenti con `expiresAt >= dataFerie` (a partire da quello con scadenza più vicina), poi il pool senza scadenza.
   - Se una ferie si estende a cavallo di `expiresAt`, i giorni lavorativi/ferie fino a `expiresAt` incluso consumano la quota in scadenza; i giorni successivi consumano il pool senza scadenza.
3. **Calcolo giorni scaduti (`expiredDays`):**
   - Per ogni movimento positivo con `expiresAt < asOfDate`, l'eventuale residuo non consumato entra in `expiredDays` (non più utilizzabile).
   - Le ferie `pending` consumano allo stesso modo i giorni ancora validi rispetto alle date richieste.
4. **Movimenti negativi (`adjustment < 0`):**
   - Decurtano il saldo disponibile dell'anno (applicati al pool senza scadenza).
5. **Output per dipendente (`WorkerHolidayBalance`):**
   - `allocatedDays`: somma algebrica di tutti i movimenti dell'anno
   - `usedDays`: giorni consumati da ferie `accepted`
   - `pendingDays`: giorni impegnati da ferie `pending`
   - `expiredDays`: giorni residui scaduti (`expiresAt < asOfDate`)
   - `availableDays`: `allocatedDays - expiredDays - usedDays - pendingDays`
   - Per ogni singola riga del ledger: `consumedDays`, `remainingDays`, `status` (`"active"` | `"expiring_soon"` entro 30gg | `"expired"` | `"consumed"`).

---

## 4. Strategia di Migrazione Una Tantum

Per passare senza attriti dai dati legacy (`workers.totalHolidays`) alla nuova collection `workerHolidays`:

1. **Script CLI idempotente (`apps/server/src/db/migrate-worker-holidays.ts`):**
   - Comando: `pnpm --filter @in-and-out/server migrate:worker-holidays -- --year 2026` (default anno corrente).
   - Per ogni dipendente attivo (`!deleted && !isWaitingList`) con `totalHolidays > 0` che **non ha ancora alcun movimento** in `workerHolidays` per quell'anno:
     - Inserisce un documento `{ workerIndex, year, days: worker.totalHolidays, category: "annual", description: "Migración inicial", expiresAt: null, created: Date.now() }`.
   - Rieseguibile in sicurezza: salta automaticamente i dipendenti che hanno già movimenti per quell'anno.
2. **Azione UI una tantum (comoda in produzione):**
   - Se per l'anno selezionato `workerHolidays` è vuoto ma esistono dipendenti con `totalHolidays > 0`, nel tab **Vacaciones y Bajas** appare un banner con bottone **"Importar cuotas legacy"** che esegue la stessa operazione idempotente via tRPC.

---

## 5. API Backend (`apps/server`)

### 5.1 Repository (`apps/server/src/repositories/adminWorkerHolidays.ts`)
- `ensureWorkerHolidaysIndexes(db)`
- `listWorkerHolidays(db, { year, workerIndex? })`
- `createWorkerHoliday(db, input)` — supporta sia singolo dipendente sia creazione multipla (es. assegnare la stessa quota/giorno extra a più dipendenti insieme)
- `updateWorkerHoliday(db, input)` — modifica `days`, `category`, `description`, `expiresAt`
- `deleteWorkerHoliday(db, id)`
- `importLegacyWorkerHolidays(db, { year, createdBy })`
- `copyYearAllocations(db, { fromYear, toYear, includeCarryover?, carryoverExpiresAt?, createdBy })` — utilità di fine anno per preparare l'anno nuovo in un clic (copia le quote `annual` e opzionalmente riporta i giorni residui con scadenza es. `31 marzo`)

### 5.2 Router tRPC (`/trpc-admin/*` — `desktopAdminProcedure`)
- `workerHolidays.list`
- `workerHolidays.create`
- `workerHolidays.update`
- `workerHolidays.delete`
- `workerHolidays.importLegacy`
- `workerHolidays.initializeYear`
- `hr.holidaySummary` (aggiornato per calcolare il riepilogo annuale da `workerHolidays` + `closures`)

---

## 6. Esperienza Utente in `apps/admin` (`/empleados` → Tab `Vacaciones y Bajas`)

1. **Tabella Riepilogo Ferie (anno selezionato):**
   - Colonne: **Empleado** | **Asignados** | **Usados** | **Pendientes** | **Caducados** | **Disponibles** | **Acciones**.
   - Badge visivo se un dipendente ha giorni **in scadenza entro 30 giorni** (es. `3d caducan 31/03`).
   - Azioni in toolbar: **+ Añadir días** e **Inicializar año** (copia anno precedente + eventuale riporto con scadenza).
2. **Dettaglio Movimenti Dipendente (Drawer / Pannello espandibile):**
   - Elenco cronologico di tutti i movimenti `workerHolidays` dell'anno selezionato.
   - Mostra categoria (badge colorato), giorni (`+22`, `+3`, `-1`), nota/descrizione, eventuale `expiresAt` con stato (`Activo`, `Caduca pronto`, `Caducado`, `Consumido`), e azioni **Modifica** / **Elimina**.
3. **Modale `+ Añadir días`:**
   - **Empleado/s:** singolo o multi-selezione (comodo per aggiungere una quota o un giorno extra a tutto il team).
   - **Año:** default anno selezionato.
   - **Categoría:** `Cuota anual` | `Traspaso año anterior` | `Días extra` | `Ajuste manual`.
   - **Días:** numero positivo o negativo (step `0.5`).
   - **Fecha de caducidad (opcional):** date picker `YYYY-MM-DD` (precompilabile con suggerimento `31/03/<año>` quando la categoria è `Traspaso año anterior`).
   - **Descripción / Motivo:** campo testo obbligatorio.
4. **Tab `Equipo`:**
   - Rimosso il campo `totalHolidays` dalla scheda dipendente; al suo posto un link/bottone rapido **"Gestionar vacaciones →"** che porta al tab `Vacaciones y Bajas` filtrato sul dipendente.

---

## 7. Impatto su `docs/admin-empleados-plan.md`

Una volta approvato questo piano:
- Aggiorneremo `docs/admin-empleados-plan.md` (Step 1, Step 3 e Step 4) per integrare `workerHolidays` al posto di `workers.totalHolidays`.
- Procederemo con l'implementazione incrementale completa, inclusi unit test di dominio (calcolo FEFO e scadenze), test di integrazione repository/tRPC e test UI.
