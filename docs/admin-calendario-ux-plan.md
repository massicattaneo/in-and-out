# Piano di Redesign UX: Pagina `/calendario` (`apps/admin`)

> **Stato:** ✅ Completato  
> **Ambito:** Redesign completo della UX/UI di `apps/admin/src/pages/CalendarioPage.tsx` per rendere la gestione dei turni settimanali immediata, leggibile e priva di operazioni ripetitive.  
> **Vincolo tecnico:** **100% compatibile** con la collection MongoDB `calendars` e con gli endpoint tRPC esistenti (`calendars.{list, create, update, clone, delete}`) — nessuna migrazione dati necessaria.

---

## 1. Problemi della UX Attuale (Diagnosi)

Dall'uso reale del vecchio editor (e del porting 1:1 attuale):
1. **Ripetitività estrema:** la maggior parte delle dipendenti fa lo stesso orario da Lunedì a Venerdì (es. `09:30–18:00`), ma per modificare un orario bisogna cancellare 5 chip uno per uno, cambiare le tendine in alto e ri-assegnare 5 volte.
2. **Nessuna modifica diretta:** cliccare su un turno lo elimina subito senza possibilità di modificare solo l'orario o fare *Undo*.
3. **Scarsa leggibilità:** nella griglia `Centro × Giorni` le dipendenti appaiono come 5 liste verticali scollegate; è difficile seguire una persona lungo la settimana o notare differenze tra **Semana 1** e **Semana 2**.
4. **Mancano indicatori chiave:** non si vedono le **ore settimanali** per dipendente, né eventuali **conflitti** (stessa persona in due centri nello stesso giorno/orario), né la **copertura oraria** del centro durante la giornata.
5. **Rumore visivo:** la sidebar mostra decine di calendari storici del 2025 allo stesso livello di quello attivo, e gli accordion impilati obbligano a scorrere molto.

---

## 2. Nuova UX Proposta

### 2.1 Vista Principale: Matrice `Empleada × Días (L–V)` raggruppata per Centro
Al posto di 5 liste verticali separate, ogni centro è una tabella compatta dove **ogni riga è una dipendente** e **ogni colonna è un giorno**:

```
┌─ ● SALITRE (9 empleadas) ─────────────────────────────────────── [+ Añadir empleada] ─┐
│ Empleada       │ Lunes       │ Martes      │ Miércoles   │ Jueves      │ Viernes     │ Total │
├────────────────┼─────────────┼─────────────┼─────────────┼─────────────┼─────────────┼───────┤
│ Ana            │ 09:30–18:00 │ 09:30–18:00 │ 09:30–18:00 │ 09:30–18:00 │ 09:30–18:00 │ 42.5h │
│ Elena          │ 12:00–20:00 │ 12:00–20:00 │ 12:00–20:00 │ 12:00–20:00 │ 12:00–20:00 │ 40.0h │
│ Carmen         │ 09:30–15:00 │ 09:30–15:00 │ 09:30–15:00 │ 09:30–15:00 │ 09:30–15:00 │ 27.5h │
│ ...            │             │             │             │             │             │       │
└────────────────┴─────────────┴─────────────┴─────────────┴─────────────┴─────────────┴───────┘
```

- **Colpo d'occhio immediato:** una riga = una persona; le celle vuote (`—`) indicano subito giorno libero o turno in un altro centro (mostrato con badge discreto es. *"En Buenaventura"*).
- **Badge ore settimanali (`Total`):** somma automatica delle ore della dipendente in quella settimana (in tutti i centri).
- **Rilevamento conflitti automatico:** se una dipendente ha due turni sovrapposti nello stesso giorno (anche in centri diversi), la cella si evidenzia in rosso con tooltip esplicativo.
- **Evidenziazione differenze tra settimane:** quando si guarda **Semana 2** (o successive), un toggle **"Resaltar cambios vs Semana 1"** evidenzia con un bordo/sfondo leggero solo le celle che differiscono da Semana 1.

### 2.2 Editing 1-Click + "Aplicar a L–V" (Zero Drag & Drop Obbligatorio)
1. **Click su qualsiasi cella** apre un popover compatto direttamente sulla cella:
   - **Preset rapidi** (calcolati dagli orari più usati nel calendario, es. `09:30–18:00`, `10:00–18:30`, `11:30–20:00`, `12:00–20:00`, `09:30–15:00`) cliccabili con 1 solo click.
   - **Select `Desde` / `Hasta`** (step 15 min) per orari personalizzati.
   - **Pulsante `Aplicar a L–V`:** applica l'orario selezionato a tutti i 5 giorni della dipendente in quel centro in 1 solo click!
   - **Pulsante `Quitar`:** rimuove il turno del giorno (e azione secondaria `Quitar de este centro (L–V)`).
2. **Pulsante `+ Añadir empleada` su ogni centro:**
   - Modale/popover rapido: scegli la dipendente (mostra prima chi non è ancora in quel centro), scegli l'orario (preset o custom), spunta i giorni (**L–V** preselezionati) → **Salva** e popola l'intera riga in un colpo solo.
3. **Undo (`Deshacer`) + Indicatore `Cambios sin guardar`:**
   - Stack Undo in memoria (fino a 20 azioni) per annullare qualsiasi modifica o cancellazione accidentale prima di salvare.
   - Banner/pulsante `Guardar cambios` evidenziato quando ci sono modifiche non salvate.

### 2.3 Seconda Vista: `Cobertura horaria` (Timeline 09:00–21:00)
Un semplice switch in alto **`[ Tabla | Cobertura ]`**:
- Mostra per ciascun giorno selezionato (es. Lunes) e per ciascun centro una **timeline visiva orizzontale** dalle 09:00 alle 21:00 con una barra colorata per ogni dipendente.
- In fondo a ciascun centro, una mini-barra di conteggio mostra **quante persone sono presenti** in ogni fascia oraria (es. `09:30: 2`, `12:00: 7`, `18:30: 5`), rendendo immediato individuare scoperture al mattino o alla sera.

### 2.4 Tab per Settimane & Excepciones (Addio Accordion)
- Barra tab pulita sopra la griglia:
  - **`Semana 1`** | **`Semana 2`** | **`+ Semana`** (con menu rapido `Duplicar semana`, `Eliminar semana`) | **`Excepciones (N)`**
- Niente più scroll infinito tra accordion aperti; le eccezioni future hanno una vista dedicata e ordinata.

### 2.5 Layout Full-Width (Senza Sidebar) + Selettore Calendario in Top Bar
- **Nessuna sidebar laterale:** lo schermo è interamente dedicato alla matrice `Empleadas × L–V` e alla timeline `Cobertura`, eliminando lo scroll orizzontale.
- **Apertura diretta sul calendario attivo** (`from <= oggi <= to`, o il più recente se nessuno copre oggi).
- **Selettore dropdown nella barra superiore** raggruppato in `Activos y próximos` e `Histórico`, con pulsante `+ Nuevo` accanto.
- Se si consulta un calendario passato, un banner discreto avvisa *"Horario histórico"* con pulsante 1-click **"Volver al activo"**.

---

## 3. Struttura dei Componenti (Solo Frontend `apps/admin`)

Per mantenere il codice modulare e testabile, dividiamo `CalendarioPage.tsx` in componenti dedicati sotto `apps/admin/src/components/calendario/`:
- `calendarUtils.ts` — Formattazione, calcolo ore, conflitti, preset più usati, diff tra settimane.
- `CalendarMatrixView.tsx` — Griglia full-width `Centro → Empleadas × L–V`, totali ore, badge conflitti, diff vs Semana 1.
- `ShiftEditorModal.tsx` — Editor rapido al click su una cella per cambiare orario, applicare preset, `Aplicar a L–V` o rimuovere.
- `AddWorkerToCenterModal.tsx` — Aggiunta rapida di una dipendente a un centro su più giorni (`L–V` default).
- `CalendarCoverageView.tsx` — Vista timeline oraria 09:00–21:00 per verificare la copertura del centro.
- `CalendarExceptionsPanel.tsx` — Gestione pulita delle eccezioni future.

---

## 4. Verifica
- Aggiornamento dei test Playwright in `apps/admin/src/App.test.tsx` per testare:
  - Modifica inline di un turno + `Aplicar a L–V` + `Deshacer` + `Guardar cambios`.
  - Aggiunta rapida di una dipendente a un centro.
  - Switch tra `Tabla` e `Cobertura`, e tab tra settimane.
- `pnpm --filter @in-and-out/admin typecheck`, `pnpm lint`, `pnpm --filter @in-and-out/admin build`, `pnpm exec vitest run --project admin`.
