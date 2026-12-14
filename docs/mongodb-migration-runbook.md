# Runbook Migrazione MongoDB (Backup → Locale → Migrazione → Push Prod)

Guida operativa per eseguire la migrazione completa di MongoDB con lo script orchestratore `pnpm db:migrate:prod` ([migrate-prod.ts](../apps/server/src/db/migrate-prod.ts)).

Per il dettaglio di ogni singolo script di migrazione/backfill eseguito nella fase 3, vedi [migration-backfills.md](./migration-backfills.md).

---

## Prerequisiti

1. **Avvia MongoDB locale** (`mongo:3.6.23` via Docker):

   ```bash
   docker compose up -d
   ```

2. **Configura le variabili d'ambiente** in `apps/server/.env.local`:

   ```env
   # DB locale (destinazione pull + sorgente push)
   MONGODB_URI=mongodb://127.0.0.1:27017/in_and_out

   # DB produzione (usa PROD_MONGODB_URI oppure PROD_APP_CONFIG + PROD_MONGO_PASSWORD)
   PROD_MONGODB_URI=mongodb://<user>:<password>@<host>:<port>/<db>
   # oppure (EvenNode):
   # PROD_APP_CONFIG={"mongo":{"user":"...","hostString":"..."}}
   # PROD_MONGO_PASSWORD=...
   ```

3. _(Consigliato al cutover)_ Metti la vecchia app in manutenzione / stoppa le scritture su produzione prima del `pull`, così nessun nuovo dato viene scritto tra la fase 2 e la fase 4.

---

## Le 4 fasi dello script

| Fase  | Step      | Cosa fa                                                                                                                                                                                                                                                |
| ----- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **1** | `backup`  | Esporta tutte le collection di produzione in `./backups/prod-backup-<timestamp>.zip` (formato EJSON NDJSON, preserva `ObjectId`, `Date`, ecc.).                                                                                                        |
| **2** | `pull`    | Clona tutte le collection di produzione in locale (escludendo `sessions` e `bruteforce-store`) e rimuove eventuali collection locali residue.                                                                                                          |
| **3** | `migrate` | Esegue sul **DB locale** tutte le migrazioni in ordine: sanitizzazione legacy, `worker-holidays`, traduzioni EN (`treatments`, `products`, `bonusCards`, `beautyParties`, `news`), backfill `users.stats` / `lastVisited` e backfill `gallery_photos`. |
| **4** | `push`    | Copia tutte le collection migrate da locale a produzione preservando gli indici esistenti e verificando i conteggi (`insertedCount === sourceCount`). Richiede `--confirm-push-to-prod`.                                                               |

> La cartella `backups/` è ignorata da `.gitignore` per evitare di committare dump di produzione.

---

## Procedura consigliata (in 2 tempi — sicura)

### 0. Dry-run di controllo _(opzionale)_

Anteprima di volumi e collection senza scrivere nulla né in locale né in produzione:

```bash
pnpm db:migrate:prod -- --dry-run
```

### 1. Esegui fasi 1 → 2 → 3 (Backup + Pull + Migrazione in locale)

Di default lo script si ferma **prima** di toccare produzione:

```bash
pnpm db:migrate:prod
```

_(Opzionale)_ Se vuoi migrare le ferie dipendenti per più anni (es. anno corrente e successivo):

```bash
pnpm db:migrate:prod -- --holiday-years=2026,2027
```

### 2. Verifica in locale

Avvia l'app contro il DB locale migrato e controlla che tutto funzioni correttamente (catalogo, traduzioni EN, galleria foto, ferie, statistiche clienti, prenotazioni):

```bash
pnpm dev
```

### 3. Push da locale a produzione (Fase 4)

Una volta verificato tutto in locale, pusha il DB migrato in produzione:

```bash
pnpm db:migrate:prod -- --step=push --confirm-push-to-prod
```

> Quando lanci `--step=push` separatamente, lo script esegue automaticamente un **ulteriore backup pre-push** di produzione in `./backups/prod-pre-push-<timestamp>.zip` prima di scrivere (disattivabile con `--skip-pre-push-backup`).

---

## Alternativa: tutte e 4 le fasi in un unico comando

```bash
pnpm db:migrate:prod -- --step=all --confirm-push-to-prod
```

---

## Eseguire singoli step

```bash
# Solo backup di produzione in ./backups/
pnpm db:migrate:prod -- --step=backup

# Solo copia prod -> locale
pnpm db:migrate:prod -- --step=pull

# Solo migrazioni sul DB locale
pnpm db:migrate:prod -- --step=migrate

# Solo push locale -> prod
pnpm db:migrate:prod -- --step=push --confirm-push-to-prod
```

---

## Rollback d'emergenza da backup `.zip`

Se qualcosa dovesse andare storto dopo il push, ripristina produzione dal backup `.zip` creato nella fase 1 (o dal `prod-pre-push-*.zip`):

```bash
# 1. Verifica in dry-run il contenuto del backup
pnpm db:migrate:prod -- --step=restore --restore-file=./backups/prod-backup-YYYYMMDD-HHmmssZ.zip --restore-target=prod --dry-run

# 2. Ripristina produzione
pnpm db:migrate:prod -- --step=restore --restore-file=./backups/prod-backup-YYYYMMDD-HHmmssZ.zip --restore-target=prod --confirm-push-to-prod
```

Per ripristinare un backup solo sul DB locale (es. per ripetere un test):

```bash
pnpm db:migrate:prod -- --step=restore --restore-file=./backups/prod-backup-YYYYMMDD-HHmmssZ.zip --restore-target=local
```

---

## Opzioni CLI principali

- `--dry-run` — Simula senza scrivere su nessun DB
- `--step=<nome>` / `--steps=<a,b,c>` — Sceglie le fasi (`backup`, `pull`, `migrate`, `push`, `all`, `restore`)
- `--confirm-push-to-prod` — Conferma esplicita obbligatoria per scrivere su produzione
- `--holiday-years=2026,2027` — Anni per la migrazione `worker-holidays`
- `--collections=a,b,c` / `--exclude=a,b` — Filtra le collection in `pull`, `push` e `restore`
- `--backup-dir=<dir>` / `--backup-file=<path>` — Personalizza percorso del backup `.zip`
- `--prod-uri=<uri>` / `--local-uri=<uri>` — Override delle connection string da CLI
- `--help` — Mostra la guida completa
