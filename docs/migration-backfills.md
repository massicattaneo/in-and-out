# Checklist Migrazione & Backfill DB (Cutover da `in-and-out-belleza`)

Guida operativa in ordine di esecuzione per tutti gli script di sanitizzazione, migrazione e backfill da lanciare sul database MongoDB al momento del passaggio dalla vecchia app alla nuova.

> **Regola generale**: prima di eseguire qualsiasi script in scrittura su produzione, effettuare un **backup completo di MongoDB** e lanciare sempre prima il comando con `--dry-run` (dove supportato) per verificare i volumi impattati.

---

## 0. Prerequisiti & Backup

- [ ] **Backup completo MongoDB produzione** (`mongodump`, snapshot provider o `pnpm db:backup:ftp`) prima di avviare gli script.
- [ ] **Verificare variabili d'ambiente** in produzione (`MONGODB_URI` / `APP_CONFIG` + `MONGO_PASSWORD`, `BETTER_AUTH_SECRET`, `SMTP_*`, `SABADELL_*`, `CRON_ENABLED=true`).
- [ ] _(Opzionale — solo per test in locale)_ Importare una copia fresca del DB di produzione in locale:
  ```bash
  pnpm db:import:prod
  ```

---

## 1. Sanitizzazione dati legacy

Normalizza campi sporchi o incompatibili con gli schemi Zod della nuova app sulle collection `bookings`, `bookings-logs`, `users`, `orders`, `bonus`, `cash` (es. `sabadellUserId: null`, tipi incoerenti, riferimenti vuoti).

- [ ] **Dry-run**:
  ```bash
  pnpm db:sanitize:legacy -- --dry-run
  ```
- [ ] **Esecuzione** _(aggiungere `--allow-non-local-target` quando si punta a un DB remoto/produzione)_:
  ```bash
  pnpm db:sanitize:legacy -- --allow-non-local-target
  ```
- **Idempotente**: sì.
- **Sorgente**: [sanitize-legacy-db.ts](file:///Users/massimilianocattaneo/workspace/in-and-out/apps/server/src/scripts/sanitize-legacy-db.ts) / [sanitize-legacy.ts](file:///Users/massimilianocattaneo/workspace/in-and-out/apps/server/src/db/sanitize-legacy.ts).

---

## 2. Migrazione ferie dipendenti (`worker-holidays`)

Importa le ferie legacy dei dipendenti nel nuovo modello `worker-holidays` per l'anno corrente (e, se necessario, per l'anno successivo).

- [ ] **Anno corrente** (default: anno attuale `Europe/Madrid`):
  ```bash
  pnpm --filter @in-and-out/server migrate:worker-holidays
  ```
- [ ] **Eventuale anno specifico** (es. anno successivo se già pianificato):
  ```bash
  pnpm --filter @in-and-out/server migrate:worker-holidays -- --year 2027
  ```
- **Idempotente**: sì (salta duplicati già importati).
- **Sorgente**: [migrate-worker-holidays.ts](file:///Users/massimilianocattaneo/workspace/in-and-out/apps/server/src/db/migrate-worker-holidays.ts).

---

## 3. Backfill traduzioni EN (catalogo e contenuti web)

Popola il campo `translations.en` sui documenti MongoDB per la versione inglese del sito web (`apps/web`). Tutti gli script supportano `--dry-run` e sono idempotenti.

- [ ] **Trattamenti** (`treatments`):
  ```bash
  pnpm db:translate:treatments -- --dry-run
  pnpm db:translate:treatments
  ```
- [ ] **Prodotti** (`products`):
  ```bash
  pnpm db:translate:products -- --dry-run
  pnpm db:translate:products
  ```
- [ ] **Bonos** (`bonusCards`):
  ```bash
  pnpm db:translate:bonuses -- --dry-run
  pnpm db:translate:bonuses
  ```
- [ ] **Beauty Parties** (`beautyParties`):
  ```bash
  pnpm db:translate:beauty-parties -- --dry-run
  pnpm db:translate:beauty-parties
  ```
- [ ] **News / Articoli** (`news`):
  ```bash
  pnpm db:translate:news -- --dry-run
  pnpm db:translate:news
  ```

---

## 4. Backfill `lastVisited` e statistiche clienti (`users.stats`)

Ricalcola dallo storico completo (`bookings`, `cash`, `bonus`) i campi `lastVisited`, `lastVisitedCenterIndex` e il blocco `stats` (`firstVisited`, `visitsCount`, `visitsCountYear`, `avgDaysBetweenVisits`, `totalSpent`, `totalSpentYear`, `favoriteCenterIndex`, `lastWorkerId`, `favoriteWorkerId`, `favoriteTreatmentId`, `updatedAt`) su tutti i clienti storici. Dopo il cutover viene mantenuto aggiornato automaticamente ogni sera alle 22:00 dal cron `client-stats`.

- [ ] **Dry-run** (opzionale `--limit 50` per un test veloce):
  ```bash
  pnpm db:backfill:client-stats -- --dry-run
  ```
- [ ] **Esecuzione completa**:
  ```bash
  pnpm db:backfill:client-stats
  ```
- **Opzioni utili**: `--batch-size <n>` (default `200`), `--limit <n>`.
- **Idempotente**: sì (ricalcolo esatto + `lastVisited` monotonico).
- **Sorgente**: [backfill-client-stats.ts](file:///Users/massimilianocattaneo/workspace/in-and-out/apps/server/src/scripts/backfill-client-stats.ts) / [clientStats.ts](file:///Users/massimilianocattaneo/workspace/in-and-out/apps/server/src/jobs/clientStats.ts).

---

## 4b. Backfill Galleria Foto (`gallery_photos`)

Importa nella collezione `gallery_photos` le **87 foto legacy** (con le 3 risoluzioni `mobile`/`tablet`/`desktop`, categorie, titoli ES/EN e le 6 foto iniziali marcate come `featured` per la portada). Dopo l'importazione la galleria si gestisce direttamente da `apps/admin` (**Catálogo → Fotos**), con upload che genera automaticamente le 3 risoluzioni via `sharp` e cancellazione con pulizia `media_assets` + FTP.

- [ ] **Dry-run**:
  ```bash
  pnpm db:backfill:gallery-photos -- --dry-run
  ```
- [ ] **Esecuzione completa**:
  ```bash
  pnpm db:backfill:gallery-photos
  ```
- **Idempotente**: sì (`$setOnInsert` su `id`, non sovrascrive eventuali modifiche fatte in Admin).
- **Sorgente**: [backfill-gallery-photos.ts](file:///Users/massimilianocattaneo/workspace/in-and-out/apps/server/src/scripts/backfill-gallery-photos.ts).

---

## 5. Verifica post-avvio (automatico allo startup del server)

Al primo avvio del nuovo server (`createConfiguredServer` in [bootstrap.ts](file:///Users/massimilianocattaneo/workspace/in-and-out/apps/server/src/bootstrap.ts)) vengono creati automaticamente in background i seguenti indici MongoDB (non serve lanciarli manualmente, basta verificare nei log che non ci siano warning):

- [ ] `bookings-logs` indexes (`ensureDesktopBookingsIndexes`)
- [ ] `worktime` unique index `worktime_worker_from_to` (`ensureWorktimeIndexes`)
- [ ] `orders` compound index `orders_sabadell_reconcile` (`ensureSabadellReconciliationIndexes`)
- [ ] `desktop_sessions` & `desktop_otp_challenges` indexes (`ensureSessionIndexes`)
- [ ] `newsletter_campaigns` queue index (`ensureNewsletterCampaignIndexes`)
- [ ] `gallery_photos` indexes (`ensureGalleryPhotoIndexes`)
- [ ] Verifica avvio scheduler cron (`CRON_ENABLED=true` in produzione):
  - `booking-reminders` (18:00 `Europe/Madrid`)
  - `worker-hours` (ogni 30 min + sync istantaneo app Worker)
  - `sabadell-reconciliation` (ogni 15 min)
  - `client-stats` (22:00 `Europe/Madrid`)
  - `mongo-ftp-backup` (02:00 `Europe/Madrid`, richiede `FTP_HOST`/`FTP_USER`/`FTP_PASS`)
  - `session-cleanup` (03:00 `Europe/Madrid`, retention default 365 giorni)
  - `newsletter-queue` (08:00 `Europe/Madrid`, Brevo API se `BREVO_API_KEY` è configurata, altrimenti fallback SMTP, default 285/giorno)

---

> _(Aggiornare questo file ogni volta che viene aggiunto un nuovo backfill o una nuova migrazione dati prima del cutover.)_
