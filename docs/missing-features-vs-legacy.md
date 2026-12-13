# Funzionalità mancanti rispetto alla vecchia app (`in-and-out-belleza`)

Confronto tra la vecchia applicazione (`../in-and-out-belleza`) e la nuova (`in-and-out`).  
Il core operativo (catalogo, prenotazioni, cassa, clienti/bonos, ordini online e regali, fatturazione trimestrale/BBVA, buste paga con split PDF, app worker, statistiche) è già migrato. Di seguito le funzionalità ancora assenti nella nuova app, suddivise per area.

---

## 1. Backend: Job pianificati (Cron) e Real-time

Nel vecchio `apps/server/src/app/server.ts` erano attivi **7 cron job giornalieri** e un **server WebSocket**, attualmente non presenti in `apps/server/src/bootstrap.ts` / `apps/server/src/index.ts`.

### Job pianificati

- [x] **Promemoria appuntamenti (ore 18:00)** — implementato in `apps/server/src/jobs/bookingReminders.ts` + `apps/server/src/jobs/dailyScheduler.ts` (scheduler `Europe/Madrid` DST-safe, claim atomico idempotente, template HTML+testo+`.ics`, configurabile via env).
- [x] **Inserimento automatico ore dipendenti (ogni 30 min + sync istantaneo)** — implementato in `apps/server/src/jobs/workerHours.ts` (`syncCompletedWorkerHours` con filtro `to <= nowMs`, catch-up di ieri, upsert idempotente `$setOnInsert`, cron ogni 30 min + trigger immediato all'apertura dell'app Worker).
- [x] **Riconciliazione pagamenti Sabadell non completati (ogni 15 min)** — implementato in `apps/server/src/jobs/sabadellReconciliation.ts` (grace period 5 min per 3DS, retry fino a 2 ore prima di marcare `payedCheckTimestamp`, finestra lookback 7 giorni, riuso atomico di `confirmSabadellOrder` con verifica importo/valuta/terminale, ricevuta PDF + gift PDF, movimento `cash` e alert webmaster).
- [x] **Aggiornamento `lastVisited` e statistiche clienti (ore 22:00 + script backfill)** — implementato in `apps/server/src/jobs/clientStats.ts` + CLI `pnpm --filter @in-and-out/server db:backfill:client-stats` (aggiornamento idempotente e monotonico di `lastVisited`, `lastVisitedCenterIndex` e `users.stats`: `firstVisited`, `visitsCount`/`visitsCountYear`, `avgDaysBetweenVisits`, `totalSpent`/`totalSpentYear`, `favoriteCenterIndex`, `lastWorkerId`/`favoriteWorkerId`, `favoriteTreatmentId`).
- [x] **Invio coda Newsletter (ore 08:00)** — implementato in `apps/server/src/jobs/newsletterQueue.ts` + `apps/server/src/repositories/adminNewsletters.ts` (invio giornaliero scaglionato configurabile via `NEWSLETTER_DAILY_LIMIT=285`, Brevo API se `BREVO_API_KEY` è configurata con fallback SMTP, link di disiscrizione firmato RFC 8058).
- [x] **Backup MongoDB su FTP (ore 02:00)** — implementato in `apps/server/src/jobs/mongoFtpBackup.ts` + CLI `pnpm db:backup:ftp` (dump EJSON NDJSON compresso `.zip` senza dipendenze obsolete, upload FTP atomico `.tmp` -> rename, retention 14 giorni + snapshot mensili del 1° del mese, pulizia temp garantita e alert email su errore).
- [x] **Pulizia sessioni scadute > 1 anno (ore 03:00) + Gestione sessioni in Admin** — implementato in `apps/server/src/jobs/sessionCleanup.ts` (pulisce `desktop_sessions`, `desktop_otp_challenges`, Better Auth `session`/`verification` e legacy `sessions`) + pagina `Sistema -> Sesiones` (`/sesiones`) in `apps/admin/src/pages/SesionesPage.tsx` per monitorare e revocare sessioni attive di admin, centri e dipendenti.

---

## 2. Admin / Back-office

- [x] **Invio campagne Newsletter (Editor + Coda)** — implementato nella nuova pagina `Clientes` (`/clientes`) di `apps/admin` (`ClientesPage.tsx` + `NewslettersTab.tsx`) con editor, anteprima live, segmentazione pubblico (`all`/`center`/`vip`/`at_risk`), email di prova, coda programmata e spostamento della tab `Estadísticas y Fidelización`.
- [ ] **Cloud / File Manager interno (`/es/nube/`)** — vecchio `CloudPage.tsx` + `StorageManager` (navigazione cartelle, anteprima file e upload su storage personale).
- [ ] **Controller Musica del centro (`/es/musica/`)** — vecchio `MusicPage.tsx` + integrazione desktop Electron con **Sonos** (`sonos.ts`) e **Chromecast** (`chromecast.ts`) per gestire la radio/musica nei centri.
- [x] **Scheda cliente: visualizzazione statistiche (`users.stats`)** — mostrare nella scheda cliente di `apps/center` (`ClientDetailPanel.tsx`) le nuove metriche non monetarie (`tier` qualitativo VIP/Frecuente/Habitual/Nueva senza cifre in €, `atRisk`, `firstVisited`, `visitsCount`/`visitsCountYear`, `avgDaysBetweenVisits`, `favoriteCenterLabel`, `favoriteWorkerName`/`lastWorkerName`, `favoriteTreatmentTitle`).

---

## 3. Sito Web Clienti (`apps/web` vs vecchio `apps/client`)

- [x] **Galleria Foto (`/es/fotos/` e `/en/photos`) + Gestione in Admin (`Catálogo → Fotos`)** — collezione MongoDB `gallery_photos` + backfill CLI (`pnpm db:backfill:gallery-photos`), upload multi-risoluzione automatico (`sharp`: 480px/960px/1600px) e cancellazione con pulizia `media_assets` + FTP (`apps/server/src/routes/adminGalleryUpload.ts`, `apps/server/src/repositories/galleryPhotos.ts`), gestione in `apps/admin/src/pages/FotosPage.tsx`, sezione Bento editoriale in homepage, pill rapido in search header, link nel Footer e pagina Masonry + Lightbox in `packages/customer-ui/src/desktop/DesktopPhotosPage.tsx`.
- [x] **Listino prezzi (`/es/tarifa-de-precios` e `/en/price-list`)** — sostituito il vecchio PDF statico (`tarifa_de_precios.pdf`) con una pagina web live (`packages/customer-ui/src/desktop/DesktopPriceListPage.tsx`) alimentata in tempo reale da MongoDB (trattamenti per categoria con durata e promo, bonos, Beauty Parties, filtro ricerca, link nel Footer, pill rapido nella search bar di fianco a *Galería de fotos*, redirect 301 anche da `/tarifa_de_precios.pdf` e `sitemap.xml` con `OfferCatalog` JSON-LD).

NUOVO:

[ ] ENTRA CON GOOGLE
[ ] ENTRA CON FACEBOOK
[ ] explorer file FTP ... come un drive personale (app separata?)
