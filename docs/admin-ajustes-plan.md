# Piano di Migrazione: Ex `/es/adjustes/` → Pagine Separate in `apps/admin`

> **Stato:** ✅ Completato (M1, M2, M3 e M4 implementate e verificate)  
> **Ambito:** Audit completo di tutte le 12 voci del menu laterale legacy `/es/adjustes/` (`SettingsPage.tsx` in `../in-and-out-belleza`) e piano di migrazione in `apps/admin` con **una pagina dedicata e una voce nella header** per ciascuna sezione.  
> **Riferimenti:** [Admin Plan](./admin-plan.md) · [Admin Empleados Plan](./admin-empleados-plan.md) · [Architecture](./architecture.md) · [Database](./database.md)

---

## 1. Mappa Generale: Dal Menu Laterale Legacy alle Pagine Separate

Nella vecchia app (`../in-and-out-belleza/apps/admin/src/app/pages/SettingsPage.tsx`), `/es/adjustes/` racchiudeva 12 sezioni eterogenee dietro una sidebar verticale MUI. Nel nuovo `apps/admin` **eliminiamo la sidebar verticale monolitica**: ogni voce diventa una **pagina indipendente** con la propria rotta e la propria voce nella **header**.

| # | Voce Legacy (Sidebar) | Componente Legacy | Nuova Rotta (`apps/admin`) | Voce Header | Collection MongoDB | Stato |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | `NOVEDADES` | `SettingsNews` | `/novedades` | **Novedades** | `news` | Da migrare |
| 2 | `PROMOCIONES` | `SettingsPromotions` | `/promociones` | **Promociones** | `promotions` | Da migrare |
| 3 | `CALENDARIO` | `SettingsCalendar` + `SettingsCalendarWeeks` | `/calendario` | **Calendario** | `calendars` | Da migrare |
| 4 | `EMPLEADOS` | `SettingsWorkers` | `/empleados` | **Empleados** | `workers` | ✅ Già migrata |
| 5 | `CENTROS` | `SettingsCenters` | `/centros` | **Centros** | `centers` | Da migrare |
| 6 | `TRATAMIENTOS` | `SettingsTreatments` | `/tratamientos` | **Tratamientos** | `treatments` | Da migrare |
| 7 | `PRODUCTOS` | `SettingsProducts` | `/productos` | **Productos** | `products` | Da migrare |
| 8 | `BONOS` | `SettingsBonusCards` | `/bonos` | **Bonos** | `bonusCards` | Da migrare |
| 9 | `BEAUTY PARTIES` | `SettingsBeautyParties` | `/beauty-parties` | **Beauty Parties** | `beautyParties` | Da migrare |
| 10 | `EQUIPOS` | `SettingsEquipments` | `/equipos` | **Equipos** | `equipments` | Da migrare |
| 11 | `CITAS RAPIDAS` | `SettingsProcesses` | `/citas-rapidas` | **Citas Rápidas** | `processes` | Da migrare |
| 12 | `ADJUSTES` | `SettingsPanel` | `/ajustes` | **Ajustes** | `settings` | Da migrare |

> **Nota:** `Empleados` (`/empleados`) e `Cierres` (`/cierres`) sono già implementate e presenti nella header di `apps/admin`. Questo piano copre le **11 sezioni rimanenti** + l'aggiornamento della header e dell'infrastruttura condivisa.

---

## 2. Architettura della Header e Navigazione (`apps/admin/src/App.tsx`)

Poiché tutte le voci del menu laterale legacy diventano pagine separate con la propria voce nella header (insieme a `Inicio`, `Empleados` e `Cierres`), la barra superiore deve restare leggibile e comoda su ogni viewport:

- **Voci nella Header (tutte accessibili con 1 click):**
  - *Principali & HR:* **Inicio** (`/`), **Empleados** (`/empleados`), **Cierres** (`/cierres`), **Calendario** (`/calendario`)
  - *Studio:* **Centros** (`/centros`), **Equipos** (`/equipos`), **Citas Rápidas** (`/citas-rapidas`)
  - *Catalogo:* **Tratamientos** (`/tratamientos`), **Productos** (`/productos`), **Bonos** (`/bonos`), **Beauty Parties** (`/beauty-parties`)
  - *Marketing & Sistema:* **Promociones** (`/promociones`), **Novedades** (`/novedades`), **Ajustes** (`/ajustes`)
- **Layout Responsive:**
  - **Desktop / Laptop:** Header a 2 livelli compatti oppure barra unica con `overflow-x-auto` + sottili separatori verticali (`border-white/15`) tra gruppi funzionali, mantenendo il logo `In&Out Admin` a sinistra e `Logout` fisso a destra.
  - **Mobile (`< md`):** Pulsante hamburger che apre un drawer/menu a schermo intero con tutte le voci raggruppate chiaramente per sezione.
- **Routing (`@solidjs/router`):**
  - Una `<Route>` dedicata per ciascuna delle 11 nuove rotte in `apps/admin/src/App.tsx`, con lazy loading opzionale o moduli separati in `apps/admin/src/pages/`.

---

## 3. Bug / Limiti Legacy da Correggere nella Migrazione

Dall'audit del codice in `../in-and-out-belleza/apps/admin/src/app/components/Settings/` emergono vari limiti da risolvere in modo strutturale:

1. **Mancanza del supporto bilingue (ES/EN):** nel nuovo monorepo (`packages/domain/src/schemas/catalog.ts`), `treatments`, `products`, `bonusCards`, `beautyParties`, `promotions` e `news` supportano il campo `translations.en`. Il vecchio admin gestiva solo lo spagnolo. I nuovi form esporranno una sezione/tab **Español / English** per mantenere allineato il sito pubblico multilingua.
2. **Upload foto legato a FTP / storage legacy:** nel nuovo monorepo gli upload admin usano `media_assets` su MongoDB serviti tramite `mediaProxy.ts` (pattern già usato da `POST /api/admin/workers/photo`). Generalizzeremo questo endpoint a tutte le entità con foto.
3. **Mutazioni in-place dello stato:** `SettingsCenters`, `SettingsEquipments`, `SettingsTreatments`, `SettingsBonusCards`, `SettingsPromotions` e `SettingsCalendarWeeks` mutavano gli array direttamente con `.splice()` e assegnazioni dirette su oggetti. In SolidJS useremo esclusivamente aggiornamenti immutabili.
4. **Bug specifici trovati nel legacy:**
   - `SettingsTreatments.tsx`: `getOptionLabel` cercava erroneamente in `db.allCenters` invece di `db.equipments`.
   - `SettingsPromotions.tsx`: cambiare l'operatore (`and`/`or`) non aggiornava `operator` sugli sconti già presenti nell'array `discounts`.
   - `SettingsCalendar.tsx` + `SettingsAddModal.tsx`: modificando le date di un calendario (`PUT calendars/:id`), il payload ometteva `exceptions`, rischiando di azzerarle.
   - `SettingsCalendarWeeks.tsx`: `clipboard` era una variabile globale di modulo e incollare una settimana copiava lo stesso `created` timestamp (causando collisioni di chiavi React/Solid). Inoltre la griglia mostrava solo Lunedì–Venerdì (`day === 0 || day === 6` ignorati), comportamento da verificare/rendere esplicito.
   - `SettingsPanel.tsx`: `fetch("/api/update-settings")` non mostrava stato di caricamento, conferma di salvataggio o gestione errori.

---

## 4. Infrastruttura Condivisa da Costruire Una Sola Volta

Prima o durante le prime pagine conviene preparare 4 mattoni riutilizzabili in `apps/server` e `apps/admin`:

### 4.1 Upload Immagini Unificato (`POST /api/admin/media/upload`)
- Estende il pattern già consolidato in `apps/server/src/routes/adminWorkerPhoto.ts`.
- Accetta `multipart/form-data` con:
  - `file`: immagine `JPEG` / `PNG` / `WebP`, max 5 MB.
  - `folder`: enum validato `workers | treatments | products | promotions | news | beauty-parties`.
- Salva il binario nella collection MongoDB `media_assets` con path `/uploads/<folder>/<uuid>.<ext>`, servito automaticamente da `mediaProxy.ts`.
- Componente frontend condiviso `MediaImageUploader` in `apps/admin/src/components/shared/`: anteprima immagine corrente (supporta sia URL/path legacy sia nuovi `/uploads/...`), drag-and-drop / file picker, rimozione immagine, stato upload ed errori.

### 4.2 Editor Testo Ricco (`RichTextEditor`)
- Sostituisce `htmlType: "richHtml"` usato in `treatments`, `products`, `bonusCards`, `beautyParties`, `promotions`, `news`.
- Barra comandi essenziale (grassetto, corsivo, elenchi puntati/numerati, link, paragrafi/titoli) con toggle opzionale "Vista HTML" per chi vuole incollare markup pulito, e sanitizzazione HTML lato server prima del salvataggio per prevenire XSS su `apps/web`.

### 4.3 Layout Master-Detail Condiviso (`CatalogMasterDetailLayout`)
- Quasi tutte le pagine di catalogo/marketing seguono lo stesso pattern:
  - Colonna sinistra: barra di ricerca, filtri rapidi (es. stato attivo/scaduto/categoria), pulsante **+ Nuevo**, lista elementi con badge di stato.
  - Colonna destra: header con titolo + codice identificativo (`TRT-xx`, `PRD-xx`, ecc.) + pulsante **Eliminar** (con modale di conferma) + form scrollabile + barra sticky di salvataggio (**Guardar cambios**) con feedback toast.
  - Su mobile: vista lista → dettaglio con pulsante "← Volver".

### 4.4 Blocco Traduzioni ES / EN (`LocaleTabs` / `TranslationSection`)
- Switch compatto `ES | EN (opcional)` nel form per modificare i campi tradotti (`translations.en`) senza appesantire la schermata principale. Se i campi `en` vengono lasciati vuoti, `translations` rimane `undefined` (compatibile con lo schema Zod).

---

## 5. Specifica Dettagliata delle 11 Pagine

### 5.1 `/ajustes` — Ajustes Generales (`SettingsPanel`)
- **Collection:** `settings` (singolo documento globale; schema `settingsDocSchema`).
- **Campi:**
  1. **Reservas Online:** toggle `bookingOnlineEnabled` ("Citas online habilitadas / deshabilitadas").
  2. **Ajustes de Caja (per centro fisico attivo):** input numerico `cashAdjustments[center.id]` per ogni centro con `physical: true && !closed`.
  3. **Ajustes Empleados:** input numerico `minDaysHolidayRequest` ("Días de antelación para pedir vacaciones", intero `>= 0`).
  4. **Ajustes Compras Online:**
     - `sendingCharge` ("Gastos de envío €", `>= 0`)
     - `freeChargeLimit` ("Envíos gratis a partir de €", `>= 0`)
- **Azioni:** Salvataggio con validazione Zod, stato loading, toast di conferma e gestione errori.
- **tRPC (`/trpc-admin`):** `settings.get`, `settings.update`.

---

### 5.2 `/centros` — Centros (`SettingsCenters`)
- **Collection:** `centers` (schema `centerDocSchema`).
- **Layout:** Master-detail con elenco dei centri (mostrando badge `Físico` / `Online` e `Cerrado` se applicabile).
- **Campi modificabili:**
  - `id` e `index` (sola lettura)
  - `label` (Nombre corto, obbligatorio)
  - `address` (Dirección)
  - `phone` (Teléfono)
  - `mobile` (Móvil)
  - `color` (Color picker + anteprima hex)
  - `rooms` (Gestione cabine: aggiunta nuova cabina tramite input + pulsante Aggiungi, rimozione cabina con avviso se usata in qualche `equipment.installations`)
  - Flag operativi (sola lettura o editabili con conferma): `physical`, `closed`, `billRef`, `bbvaRef` (nel legacy non erano esposti nel form; esporli in sezione "Configuración avanzada / Facturación" solo in lettura o con toggle esplicito evita errori accidentali).
- **tRPC (`/trpc-admin`):** `centers.list`, `centers.update` (eventualmente `centers.create` se serve aprire un nuovo centro).

---

### 5.3 `/equipos` — Equipos (`SettingsEquipments`)
- **Collection:** `equipments` (schema `equipmentDocSchema`).
- **Generazione ID nuovo elemento:** `EQUI-<maxNumericId + 1>` (calcolato lato server per evitare collisioni).
- **Layout:** Master-detail con lista ricercabile dei macchinari attivi (`!deleted`) + pulsante **+ Nuevo equipo**.
- **Campi:**
  - `id` (`EQUI-xx`, sola lettura)
  - `label` (Nombre del equipo, obbligatorio)
  - `installations`: elenco per centro fisico:
    - Multi-selettore per aggiungere/rimuovere un centro (`centerId`).
    - Per ogni centro assegnato: contatore `quantity` (`-` / `+`, minimo 1) e toggle per ciascuna cabina (`room`) configurata nel centro (`center.rooms`).
- **Azioni:** Crea, Aggiorna, Soft-delete (`deleted: true`, con conferma e indicazione di eventuali trattamenti che referenziano questo `equipment.id`).
- **tRPC (`/trpc-admin`):** `equipments.list`, `equipments.create`, `equipments.update`, `equipments.delete`.

---

### 5.4 `/citas-rapidas` — Citas Rápidas / Procesos (`SettingsProcesses`)
- **Collection:** `processes` (schema `processDocSchema`).
- **Generazione ID nuovo elemento:** `processId = max(processId) + 1` (calcolato lato server).
- **Layout:** Master-detail con lista ricercabile (`summary`) + pulsante **+ Nueva cita rápida**.
- **Campi:**
  - `processId` (sola lettura)
  - `summary` (Título, obbligatorio)
  - `duration` (Duración: select a step di 15 min da `0` a `2` ore → `0, 15, 30, 45, 60, 75, 90, 105, 120 minutos`, salvato in ore decimali `0 .. 2` per compatibilità con `apps/center`)
  - `treatments` (Multi-select ricercabile sui trattamenti attivi `type: title`, salvato come array di `treatment.id`)
- **Azioni:** Crea, Aggiorna, Soft-delete (`deleted: true` con conferma).
- **tRPC (`/trpc-admin`):** `processes.list`, `processes.create`, `processes.update`, `processes.delete`.

---

### 5.5 `/calendario` — Calendario y Turnos (`SettingsCalendar` + `SettingsCalendarWeeks`)
- **Collection:** `calendars` (schema `calendarDocSchema`).
- **Layout:**
  - **Colonna sinistra:** elenco dei calendari ordinati per `from` decrescente (etichetta intervallo date `DD/MM/YYYY - DD/MM/YYYY`, badge "Activo" sul calendario che copre la data odierna) + pulsante **+ Nuevo horario**.
  - **Colonna destra (Editor del calendario selezionato):**
    1. **Barra azioni calendario:**
       - **Guardar cambios** (salva `weeks`)
       - **+ Añadir semana** (aggiunge una settimana vuota `days: [[], [], [], [], [], [], []]` con `created` univoco)
       - **Modificar fechas** (modale `from` / `to` — *preservando `weeks` ed `exceptions`!*)
       - **Clonar horario** (modale con **Fecha de cambio**: chiude il calendario corrente a `endOfDay(from - 1s)` mantenendo solo le `exceptions <= to`, e crea un nuovo calendario da `startOfDay(from)` ruotando le `weeks` in base a `weekDifference(old.from, to) % weeks.length` e spostando le `exceptions >= from`)
       - **Eliminar horario** (hard-delete con conferma, come nel legacy)
    2. **Barra selezione fascia oraria + dipendenti:**
       - Select `Desde` e `Hasta` (a step di 15 min tra `STARTING_HOUR` e `ENDING_HOUR`, es. 09:00–21:00).
       - Chip dei dipendenti attivi (`!deleted`): supportano sia **drag-and-drop** nativo HTML5 sulle celle `(centro, giorno)` sia **click-to-assign** (molto più comodo su tablet/touch e più accessibile).
    3. **Accordion delle settimane (`SEMANA 1`, `SEMANA 2`, ...):**
       - Azioni per settimana: **Copiar semana**, **Pegar semana** (rigenerando i `created` univoci), **Eliminar semana** (con conferma).
       - Griglia `Centri fisici × Giorni (Lunes–Viernes, con opzione espandibile Sab/Dom se presenti slot)`: ogni cella mostra i turni assegnati (`worker.label` + `HH:mm - HH:mm`) cliccabili per rimuoverli o modificarne l'orario.
    4. **Sezione Excepciones futuras:**
       - Card delle `exceptions` con `timestamp >= startOfToday` (ordinate per data): mostra data, nome dipendente, centro, orario `from - to` e pulsante **Eliminar excepción** (con conferma, salvataggio immutabile).
- **tRPC (`/trpc-admin`):** `calendars.list`, `calendars.create`, `calendars.update`, `calendars.clone`, `calendars.delete`.

---

### 5.6 `/tratamientos` — Tratamientos (`SettingsTreatments`)
- **Collection:** `treatments` (schema `treatmentDocSchema`).
- **Generazione ID nuovo elemento:** `TRT-<maxNumericId + 1>` (lato server).
- **Layout:** Master-detail con ricerca testuale + filtro per `type` (categoria) e stato (`Visible Online` / `Reserva Online`) + pulsante **+ Nuevo tratamiento**.
- **Campi:**
  - `id` (`TRT-xx`, sola lettura)
  - `type` (Tipo / Categoría — combobox con suggerimenti dai `type` esistenti + inserimento libero)
  - `title` (Título, obbligatorio)
  - `price` (Precio €, numerico `>= 0`)
  - `averageDuration` (Duración media: `0, 15, 30, 45, 60, 75, 90, 105, 120` minuti)
  - `position` (Posición Online: `1..5`)
  - Flag booleani: `canBookOnline` (Reserva Online), `active` (Visible Online), `needRoom` (Necesita cabina)
  - `equipments` (Multi-select sugli `equipments` attivi — *corretto il bug legacy che cercava in `allCenters`*)
  - `description` (RichTextEditor)
  - `photo` (`MediaImageUploader`, folder `treatments`)
  - **Traduzione EN (opzionale):** `translations.en.{type, title, description}`
- **Azioni:** Crea, Aggiorna, Soft-delete (`deleted: true`).
- **tRPC (`/trpc-admin`):** `treatments.list`, `treatments.create`, `treatments.update`, `treatments.delete`.

---

### 5.7 `/productos` — Productos (`SettingsProducts`)
- **Collection:** `products` (schema `productDocSchema`).
- **Generazione ID nuovo elemento:** `PRD-<maxNumericId + 1>` (lato server).
- **Layout:** Master-detail con ricerca + filtri per `brand`, `category`, `online` / `available` + pulsante **+ Nuevo producto**.
- **Campi:**
  - `id` (`PRD-xx`, sola lettura)
  - `brand` (Marca — combobox con suggerimenti esistenti + testo libero, obbligatorio)
  - `category` (Categoría — combobox con suggerimenti esistenti + testo libero, obbligatorio)
  - `title` (Título, obbligatorio)
  - `quantity` (Cantidad / formato, es. `"50 ml"`)
  - `price` (Precio €, numerico `>= 0`)
  - `online` (Visible Online, checkbox)
  - `available` (Disponible, checkbox)
  - `position` (Posición Online: `1..5`)
  - `description` (RichTextEditor)
  - `photo` (`MediaImageUploader`, folder `products`)
  - **Traduzione EN (opzionale):** `translations.en.{brand, category, title, quantity, description}`
  - *(Campi tecnici preservati sul DB: `created`, `color`, `launchDate`, `visibility`)*
- **Azioni:** Crea, Aggiorna, Soft-delete (`deleted: true`).
- **tRPC (`/trpc-admin`):** `products.list`, `products.create`, `products.update`, `products.delete`.

---

### 5.8 `/bonos` — Bonos (`SettingsBonusCards`)
- **Collection:** `bonusCards` (schema `bonusCardDocSchema`).
- **Generazione ID nuovo elemento:** `TAR-<maxNumericId + 1>` (lato server).
- **Layout:** Master-detail con ricerca + badge validità (`Activo` / `Próximo` / `Caducado`) + pulsante **+ Nuevo bono**.
- **Campi:**
  - `id` (`TAR-xx`, sola lettura)
  - `from` / `to` (Válido Desde / Válido Hasta — date `YYYY-MM-DD`, salvate come start/end of day `Europe/Madrid`)
  - `title` (Título, obbligatorio)
  - `price` (Precio €, numerico `>= 0`)
  - `credit` (Crédito €, numerico `>= 0`)
  - `position` (Posición Online: `1..5`)
  - `treatments`:
    - Multi-select ricercabile sui trattamenti attivi.
    - Lista trattamenti inclusi con controlli `-` / `+` sulla `quantity` (minimo 1) e rimozione.
    - **Calcolo live del Prezzo Reale (`PRECIO REAL`)**: somma `treatment.price * quantity` (con confronto rispetto a `price` per vedere subito il risparmio).
  - `description` (RichTextEditor)
  - **Traduzione EN (opzionale):** `translations.en.{title, description}`
- **Azioni:** Crea, Aggiorna, Soft-delete (`deleted: true`).
- **tRPC (`/trpc-admin`):** `bonuses.list`, `bonuses.create`, `bonuses.update`, `bonuses.delete`.

---

### 5.9 `/beauty-parties` — Beauty Parties (`SettingsBeautyParties`)
- **Collection:** `beautyParties` (schema `beautyPartyDocSchema`).
- **Generazione ID nuovo elemento:** `BEA-<maxNumericId + 1>` (lato server).
- **Layout:** Master-detail con lista ricercabile + pulsante **+ Nueva Beauty Party**.
- **Campi:**
  - `id` (`BEA-xx`, sola lettura)
  - `title` (Título, obbligatorio)
  - `price` (Precio €, numerico `>= 0`)
  - `description` (RichTextEditor)
  - `photo` (`MediaImageUploader`, folder `beauty-parties`)
  - **Traduzione EN (opzionale):** `translations.en.{title, description}`
- **Azioni:** Crea, Aggiorna, Soft-delete (`deleted: true`).
- **tRPC (`/trpc-admin`):** `beautyParties.list`, `beautyParties.create`, `beautyParties.update`, `beautyParties.delete`.

---

### 5.10 `/promociones` — Promociones (`SettingsPromotions`)
- **Collection:** `promotions` (schema `promotionDocSchema`).
- **Generazione ID nuovo elemento:** `PROM-<maxNumericId + 1>` (lato server).
- **Layout:** Master-detail con lista ricercabile, filtro `Todas / Activas / Caducadas` (mostrando anche quelle scadute come nel legacy `includeExpired`), badge stato + pulsante **+ Nueva promoción**.
- **Campi:**
  - `id` (`PROM-xx`, sola lettura)
  - `from` / `to` (Válida Desde / Válida Hasta — start/end of day `Europe/Madrid`)
  - `title` (Título, obbligatorio)
  - `discounts`:
    - Selettore **Operador** (`and` = pack combinato / `or` = sconto su ciascun elemento) — *quando cambia, aggiorna coerentemente tutti gli item in `discounts`*.
    - Multi-select raggruppato su **Tratamientos**, **Productos** e **Bonos** attivi.
    - Per ogni elemento selezionato: `quantity` (`-` / `+`, min 1), percentuale prezzo `multiplier * 100` (input numerico `%`), rimozione.
    - **Anteprima `PRECIO TOTAL`** calcolata live in base alle regole `discounts` (per operatore `and`, o anteprima prezzo scontato per singolo item in modalità `or`).
  - `photo` (`MediaImageUploader`, folder `promotions`)
  - `description` (RichTextEditor)
  - **Traduzione EN (opzionale):** `translations.en.{title, description}`
- **Azioni:** Crea, Aggiorna, Soft-delete (`deleted: true`).
- **tRPC (`/trpc-admin`):** `promotions.list`, `promotions.create`, `promotions.update`, `promotions.delete`.

---

### 5.11 `/novedades` — Novedades (`SettingsNews`)
- **Collection:** `news` (schema `newsDocSchema`).
- **Generazione ID nuovo elemento:** `NOV-<maxNumericId + 1>` (lato server).
- **Layout:** Master-detail ordinato per `date` decrescente con ricerca testuale + pulsante **+ Nueva novedad**.
- **Campi:**
  - `id` (`NOV-xx`, sola lettura)
  - `date` (Fecha de publicación — visualizzata e opzionalmente modificabile; default `Date.now()` in creazione)
  - `title` (Título, obbligatorio)
  - `description` (RichTextEditor)
  - `photo` (`MediaImageUploader`, folder `news`)
  - **Traduzione EN (opzionale):** `translations.en.{title, description}`
- **Azioni:** Crea, Aggiorna, Soft-delete (`deleted: true`).
- **tRPC (`/trpc-admin`):** `news.list`, `news.create`, `news.update`, `news.delete`.

---

## 6. Architettura Backend & Domain Contracts

### 6.1 Domain Schemas (`packages/domain/src/schemas/`)
Creiamo due moduli puliti (esportati da `packages/domain/src/index.ts`):
- `adminStudio.ts`: contratti input/output per `settings`, `centers`, `equipments`, `processes`, `calendars`.
- `adminCatalog.ts`: contratti input/output per `treatments`, `products`, `bonuses`, `beautyParties`, `promotions`, `news`.

### 6.2 Server Repositories (`apps/server/src/repositories/`)
- `adminSettings.ts` (`getAdminSettings`, `updateAdminSettings`)
- `adminCenters.ts` (`listAdminCenters`, `updateAdminCenter`)
- `adminEquipments.ts` (`listAdminEquipments`, `createAdminEquipment`, `updateAdminEquipment`, `deleteAdminEquipment`)
- `adminProcesses.ts` (`listAdminProcesses`, `createAdminProcess`, `updateAdminProcess`, `deleteAdminProcess`)
- `adminCalendars.ts` (`listAdminCalendars`, `createAdminCalendar`, `updateAdminCalendar`, `cloneAdminCalendar`, `deleteAdminCalendar`)
- `adminCatalog.ts` (o moduli separati `adminTreatments.ts`, `adminProducts.ts`, `adminBonuses.ts`, `adminBeautyParties.ts`, `adminPromotions.ts`, `adminNews.ts` per mantenere ogni file piccolo e facilmente testabile)

### 6.3 Router tRPC (`/trpc-admin/*`) & HTTP Routes
- Tutte le nuove procedure aggiunte ad `apps/server/src/trpc/adminRouter.ts` sotto `desktopAdminProcedure` (`kind === "admin"`).
- Nuova route Hono `POST /api/admin/media/upload` in `apps/server/src/routes/adminMediaUpload.ts` (mantenendo `/api/admin/workers/photo` come alias retrocompatibile).

---

## 7. Roadmap di Implementazione Incrementale (4 Milestone)

Per mantenere ogni PR/step piccolo, pulito e verificabile con test verdi:

| Milestone | Contenuto | Pagine / Moduli |
| --- | --- | --- |
| **M1 — Navigazione, Media & Base Studio** | Aggiornamento Header responsive in `apps/admin/src/App.tsx` con tutte le nuove voci, `POST /api/admin/media/upload`, componenti condivisi (`MediaImageUploader`, `RichTextEditor`, `CatalogMasterDetailLayout`, `LocaleTabs`), più le prime 2 pagine semplici. | `/ajustes`, `/centros` |
| **M2 — Operatività Studio & Turni** | Gestione macchinari, template appuntamenti rapidi e editor completo dei calendari settimanali (con drag-and-drop/click, copia/incolla settimane, clone con rotazione ed eccezioni). | `/equipos`, `/citas-rapidas`, `/calendario` |
| **M3 — Catalogo Core** | Gestione completa di trattamenti (con collegamento a `equipments` e traduzioni EN) e prodotti (marche, categorie, visibilità online e traduzioni EN). | `/tratamientos`, `/productos` |
| **M4 — Pacchetti & Marketing** | Gestione bonos (calcolo prezzo reale), beauty parties, promociones (regole `and`/`or` multi-catalogo + prezzo totale live) e novedades. | `/bonos`, `/beauty-parties`, `/promociones`, `/novedades` |

---

## 8. Strategia di Verifica (Per Ogni Milestone)

1. **Unit test backend (Vitest):**
   - Test repository + `adminRouter.test.ts` per CRUD, generazione ID (`TRT-`, `PRD-`, `TAR-`, `BEA-`, `PROM-`, `NOV-`, `EQUI-`, `processId`), soft-delete, calcolo rotazione `calendars.clone`, validazione Zod e blocco richieste non-admin (`401`/`403`).
   - Test `adminMediaUpload.test.ts` per MIME, dimensione massima 5 MB, auth e lettura via `mediaProxy`.
2. **Browser test frontend (Vitest + Playwright):**
   - Navigazione dalla header verso ciascuna pagina e verifica flussi critici (ricerca, creazione, modifica, eliminazione, traduzioni EN, editor calendario).
3. **Check workspace completi:**
   - `pnpm typecheck`, `pnpm lint`, `pnpm build` e suite Vitest verdi prima di passare alla milestone successiva.
