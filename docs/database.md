# Database & Data Layer Design

> **Status:** Decided  
> **Related:** [Architecture Overview](./architecture.md) | [Authentication Design](./auth.md)

---

## 1. Target Database & Hosting

- **Hosting Provider:** **EvenNode** (`https://www.evennode.com/`) — hosts both the application server and the managed MongoDB instance.
- **Engine:** MongoDB (connecting directly to the existing production instance — **MongoDB 3.6 / 3.7.x**; legacy local container in `../in-and-out-belleza/Dockerfile.mongo` uses `mongo:3.6.23`).
- **Connection Configuration:**
  - **Production (EvenNode):** Parse `process.env.APP_CONFIG` (JSON provided by EvenNode containing `mongo.user` and `mongo.hostString`) combined with a secret password environment variable (e.g. `MONGO_PASSWORD`), matching EvenNode's platform convention (as seen in `../in-and-out-belleza/apps/server/src/app/mongo-utils.ts`).
  - **Local Development:** Fall back to `process.env.MONGODB_URI` pointing to a local Docker `mongo:3.6.23` container so local development matches production wire protocol (`wireVersion: 6`) and query/operator behavior.

---

## 2. Driver & Validation Stack

- **Driver:** Official Node.js **`mongodb`** driver (**strictly pinned to `6.9.0`**).
- **Validation & Typing:** **`zod`** schemas as the single source of truth for:
  - Runtime document parsing / validation at the repository boundary
  - tRPC input/output contracts
  - Shared TypeScript domain types across `apps/server`, `apps/web`, `apps/mobile`, and `apps/desktop`

_(No ODM such as Mongoose will be used.)_

---

## 3. Critical Compatibility Constraints (MongoDB 3.6 + Better Auth + Node 24/26)

Connecting to an existing MongoDB 3.6 instance alongside modern packages imposes two strict rules:

### 1. Pin `mongodb` Strictly to `6.9.0` (Never `^6.10.0` or `7.x`)

- `mongodb@6.10.0` and `mongodb@7.x` dropped support for Wire Version 6 (MongoDB 3.6) and throw a fatal server selection error requiring MongoDB 4.0+.
- **`mongodb@6.9.0`** is the last release supporting Wire Version 6 (with deprecation warnings) while still satisfying:
  - Modern Node.js runtime compatibility (**Node.js 24 / 26**)
  - `@better-auth/mongo-adapter` peer dependency (`^6.0.0 || ^7.0.0`)
- Use exact version pinning (`"mongodb": "6.9.0"`, without `^`) and a `pnpm` override if needed to prevent accidental transitive upgrades.

### 2. Disable Multi-Document Transactions in Better Auth

- Multi-document transactions require MongoDB 4.0+ replica sets and are **not** supported on MongoDB 3.6.
- `@better-auth/mongo-adapter` must be instantiated **without** the `client` option:
  ```ts
  mongodbAdapter(db); // Do NOT pass { client } on MongoDB 3.6
  ```
- Keep Better Auth database joins disabled unless explicitly verified against `mongo:3.6.23`.

---

## 4. Open Database Details (TBD)

- Audit existing collections, indexes, and document shapes in `../in-and-out-belleza` (and `db.json` / legacy server code).
- Define migration/coexistence strategy between legacy collections (including legacy user records) and Better Auth collections (`user`, `session`, `account`, `verification`, etc.).
- Define repository layer pattern (`db` collection helpers + Zod schemas + index bootstrap script) and Vitest integration test setup.
