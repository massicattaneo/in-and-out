import { execFile, spawn } from "node:child_process";
import console from "node:console";
import { createHmac, randomInt, randomUUID } from "node:crypto";
import fs from "node:fs";
import fsp from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { performance } from "node:perf_hooks";
import process from "node:process";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { renderHtmlReport } from "./perf-report-html.mjs";

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const DEFAULT_CENTER_IDS = ["salitre", "buenaventura", "portanueva"];
const DESKTOP_SESSIONS_COLLECTION = "desktop_sessions";
const DESKTOP_SESSION_TTL_MS = 60 * 60 * 1000;

function parseArgs(argv) {
  const opts = {
    attach: false,
    port: null,
    url: null,
    pid: null,
    duration: 5,
    concurrency: 15,
    idle: 2,
    routes: ["/health", "/es", "/es/tratamientos", "/es/productos"],
    routesExplicit: false,
    ramp: false,
    rampSteps: [5, 15, 30, 50],
    thinkMs: 0,
    withCenter: false,
    centers: 3,
    centerThinkMs: 1500,
    centerToken: process.env.PERF_CENTER_TOKEN ?? null,
    centerDate: null,
    out: null,
    open: false,
    intervalMs: 500,
    ramMb: 768,
    maxProcesses: 10,
    storageGb: 4,
    heapLimitMb: 512,
    vcpuBudget: 1,
    help: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const next = argv[i + 1];
    if (arg === "--help" || arg === "-h") {
      opts.help = true;
    } else if (arg === "--attach") {
      opts.attach = true;
    } else if (arg === "--open") {
      opts.open = true;
    } else if (arg === "--no-heap-cap") {
      opts.heapLimitMb = 0;
    } else if (arg === "--ramp" || arg === "--steps") {
      opts.ramp = true;
      if (next && /^\d+(,\d+)*$/.test(next)) {
        const parsed = next
          .split(",")
          .map((n) => Number(n))
          .filter((n) => Number.isFinite(n) && n > 0);
        if (parsed.length > 0) opts.rampSteps = parsed;
        i += 1;
      }
    } else if (arg === "--think-ms" && next) {
      opts.thinkMs = Math.max(0, Number(next) || 0);
      i += 1;
    } else if (arg === "--with-center") {
      opts.withCenter = true;
    } else if (arg === "--centers" && next) {
      opts.withCenter = true;
      opts.centers = Math.max(1, Math.min(20, Math.trunc(Number(next) || 3)));
      i += 1;
    } else if (arg === "--center-think-ms" && next) {
      opts.withCenter = true;
      opts.centerThinkMs = Math.max(100, Math.trunc(Number(next) || 1500));
      i += 1;
    } else if (arg === "--center-token" && next) {
      opts.withCenter = true;
      opts.centerToken = next.trim() || null;
      i += 1;
    } else if (arg === "--center-date" && next) {
      opts.centerDate = next.trim() || null;
      i += 1;
    } else if (arg === "--port" && next) {
      opts.port = Number(next);
      i += 1;
    } else if (arg === "--url" && next) {
      opts.url = next;
      opts.attach = true;
      i += 1;
    } else if (arg === "--pid" && next) {
      opts.pid = Number(next);
      i += 1;
    } else if (arg === "--duration" && next) {
      opts.duration = Math.max(1, Number(next) || 5);
      i += 1;
    } else if (arg === "--concurrency" && next) {
      opts.concurrency = Math.max(1, Number(next) || 15);
      i += 1;
    } else if (arg === "--idle" && next) {
      opts.idle = Math.max(1, Number(next) || 2);
      i += 1;
    } else if (arg === "--routes" && next) {
      opts.routes = next
        .split(",")
        .map((r) => r.trim())
        .filter(Boolean)
        .map((r) => (r.startsWith("/") ? r : `/${r}`));
      opts.routesExplicit = true;
      i += 1;
    } else if (arg === "--out" && next) {
      opts.out = next;
      i += 1;
    } else if (arg === "--interval" && next) {
      opts.intervalMs = Math.max(100, Number(next) || 500);
      i += 1;
    } else if (arg === "--ram-mb" && next) {
      opts.ramMb = Math.max(128, Number(next) || 768);
      i += 1;
    } else if (arg === "--max-processes" && next) {
      opts.maxProcesses = Math.max(1, Number(next) || 10);
      i += 1;
    } else if (arg === "--heap-limit-mb" && next) {
      opts.heapLimitMb = Math.max(0, Number(next) || 0);
      i += 1;
    } else if (arg === "--vcpu-budget" && next) {
      opts.vcpuBudget = Math.max(0.25, Number(next) || 1);
      i += 1;
    }
  }

  if (opts.ramp && !opts.routesExplicit) {
    opts.routes = ["/es", "/es/tratamientos", "/es/productos"];
  }

  return opts;
}

function printHelp() {
  console.info(`Usage: pnpm perf:audit -- [options]

Options:
  --ramp [steps]       Run step/ramp concurrency test with mixed routes (default steps: 5,15,30,50)
  --think-ms <ms>      Optional pause per worker between requests in ms (default: 0)
  --with-center        Run concurrent low-intensity Center App traffic during load phase
  --centers <n>        Number of concurrent centers (default: 3, implies --with-center)
  --center-think-ms <ms> Pause per center between requests in ms (default: 1500, implies --with-center)
  --center-token <tok> Bearer token for /trpc-desktop (or PERF_CENTER_TOKEN env var; auto-minted locally)
  --center-date <date> YYYY-MM-DD date for center agenda/cash queries (default: today in Europe/Madrid)
  --attach             Attach to an already-running server instead of spawning dist/node/unified.js
  --url <url>          Target base URL (implies --attach, default: http://localhost:3000)
  --port <port>        Server port (default: 3199 standalone, 3000 when --attach)
  --pid <pid>          Explicit PID to monitor with ps in --attach mode
  --duration <sec>     Duration per route or per ramp step in seconds (default: 5)
  --concurrency <n>    Concurrent requests per route in standard mode (default: 15)
  --idle <sec>         Baseline & cooldown duration in seconds (default: 2)
  --routes <list>      Comma-separated routes (default: /health,/es,/es/tratamientos,/es/productos)
  --ram-mb <mb>        Target server RAM limit in MB (default: 768 for EvenNode)
  --max-processes <n>  Target max process count (default: 10 for EvenNode)
  --heap-limit-mb <mb> V8 --max-old-space-size in standalone mode (default: 512, 0 to disable)
  --no-heap-cap        Disable V8 --max-old-space-size cap in standalone mode
  --vcpu-budget <n>    Target vCPU count for saturation reference (default: 1)
  --out <path>         Custom HTML output path (default: perf-reports/perf-audit-<ts>.html)
  --open               Open HTML report in default browser when finished
  -h, --help           Show this help message`);
}

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return Number(sorted[Math.max(0, idx)].toFixed(2));
}

async function resolveListeningPid(port) {
  try {
    const { stdout } = await execFileAsync("lsof", ["-nP", `-iTCP:${port}`, "-sTCP:LISTEN", "-t"]);
    const firstLine = stdout.trim().split(/\s+/)[0];
    const pid = Number(firstLine);
    return Number.isFinite(pid) && pid > 0 ? pid : null;
  } catch {
    return null;
  }
}

async function sampleProcessTree(rootPid) {
  if (!rootPid) return null;
  try {
    const { stdout } = await execFileAsync("ps", ["-axo", "pid=,ppid=,comm="]);
    const rows = stdout
      .trim()
      .split("\n")
      .map((line) => {
        const trimmed = line.trim();
        const firstSpace = trimmed.search(/\s/);
        if (firstSpace <= 0) return null;
        const pidStr = trimmed.slice(0, firstSpace);
        const rest1 = trimmed.slice(firstSpace).trimStart();
        const secondSpace = rest1.search(/\s/);
        if (secondSpace <= 0) return null;
        const ppidStr = rest1.slice(0, secondSpace);
        const comm = rest1.slice(secondSpace).trim();
        if (!comm || !/^\d+$/.test(pidStr) || !/^\d+$/.test(ppidStr)) return null;
        return { pid: Number(pidStr), ppid: Number(ppidStr), comm };
      })
      .filter(Boolean);

    const byPid = new Map(rows.map((r) => [r.pid, r]));
    if (!byPid.has(rootPid)) return null;

    const treePids = new Set([rootPid]);
    let added = true;
    while (added) {
      added = false;
      for (const r of rows) {
        if (!treePids.has(r.pid) && treePids.has(r.ppid)) {
          treePids.add(r.pid);
          added = true;
        }
      }
    }

    const processes = [...treePids].map((id) => byPid.get(id)).filter(Boolean);
    return { count: processes.length, names: processes.map((p) => path.basename(p.comm)) };
  } catch {
    return null;
  }
}

async function measureDirSizeMb(dirPaths) {
  let totalBytes = 0;
  const walk = async (dir) => {
    let entries;
    try {
      entries = await fsp.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        await walk(full);
      } else if (entry.isFile()) {
        try {
          const st = await fsp.stat(full);
          totalBytes += st.size;
        } catch {
          // Ignore transient files.
        }
      }
    }
  };
  for (const dir of dirPaths) {
    await walk(dir);
  }
  return Number((totalBytes / (1024 * 1024)).toFixed(2));
}

async function sampleOsProcess(pid) {
  try {
    const { stdout } = await execFileAsync("ps", ["-p", String(pid), "-o", "%cpu=,rss=,vsz="]);
    const parts = stdout.trim().split(/\s+/);
    if (parts.length < 3) return null;
    const osCpuPct = Number(Number.parseFloat(parts[0]).toFixed(2));
    const osRssMb = Number((Number.parseInt(parts[1], 10) / 1024).toFixed(2));
    const osVszMb = Number((Number.parseInt(parts[2], 10) / 1024).toFixed(2));
    if ([osCpuPct, osRssMb, osVszMb].some((v) => Number.isNaN(v))) return null;
    return { ts: Date.now(), pid, osCpuPct, osRssMb, osVszMb };
  } catch {
    return null;
  }
}

async function waitForServerHealth(baseUrl, childProcess, getStderrTail) {
  const healthUrl = `${baseUrl}/health`;
  const deadline = Date.now() + 20_000;

  while (Date.now() < deadline) {
    if (childProcess && childProcess.exitCode !== null) {
      throw new Error(
        `Server exited early with code ${childProcess.exitCode}.\n${getStderrTail()}`,
      );
    }
    try {
      const res = await fetch(healthUrl, { signal: AbortSignal.timeout(1500) });
      if (res.ok) {
        await res.arrayBuffer();
        return;
      }
    } catch {
      // Server still booting.
    }
    await delay(250);
  }

  const tail = getStderrTail().trim();
  throw new Error(
    `Timed out waiting for ${healthUrl} to respond with 200 OK.${tail ? `\nServer stderr:\n${tail}` : ""}`,
  );
}

function getTodayMadridIso() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Madrid",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function readEnvFileValues(filePath) {
  const result = {};
  if (!fs.existsSync(filePath)) return result;
  const raw = fs.readFileSync(filePath, "utf8");
  for (const line of raw.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx <= 0) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    result[key] = val;
  }
  return result;
}

function signDesktopSessionToken(userId, secret, nowMs) {
  const sid = randomUUID();
  const kind = "center";
  const adminLevel = 0;
  const subject = `${kind}:${userId}`;
  const iat = Math.trunc(nowMs);
  const exp = Math.trunc(nowMs + DESKTOP_SESSION_TTL_MS);

  const encodedPayload = Buffer.from(
    JSON.stringify({ v: 1, sid, u: userId, k: kind, l: adminLevel, sub: subject, iat, exp }),
    "utf8",
  ).toString("base64url");

  const sig = createHmac("sha256", secret)
    .update(`desktop-session:v1:${encodedPayload}`)
    .digest("base64url");

  return {
    token: `${encodedPayload}.${sig}`,
    doc: {
      sid,
      userId,
      kind,
      subject,
      adminLevel,
      createdAtMs: iat,
      expiresAtMs: exp,
      revokedAtMs: null,
      lastSeenAtMs: iat,
      ip: "127.0.0.1",
      userAgent: "perf-audit-ephemeral",
    },
  };
}

async function provisionCenterSessions({ centerCount, explicitToken }) {
  const centerIds = Array.from(
    { length: centerCount },
    (_, idx) => DEFAULT_CENTER_IDS[idx % DEFAULT_CENTER_IDS.length],
  );

  if (explicitToken) {
    return {
      authenticated: true,
      authMode: "token",
      workers: centerIds.map((centerId, idx) => ({
        label: `${centerId}#${idx + 1}`,
        centerId,
        token: explicitToken,
      })),
      cleanup: async () => {},
    };
  }

  const serverEnv = readEnvFileValues(path.join(rootDir, "apps/server/.env.local"));
  const mongoUri = process.env.MONGODB_URI || serverEnv.MONGODB_URI || "";
  const authSecret = process.env.BETTER_AUTH_SECRET || serverEnv.BETTER_AUTH_SECRET || "";

  if (!mongoUri || !authSecret) {
    console.warn(
      "Center load: missing MONGODB_URI or BETTER_AUTH_SECRET (and no --center-token); falling back to unauthenticated center routes.",
    );
    return {
      authenticated: false,
      authMode: "unauthenticated",
      workers: centerIds.map((centerId, idx) => ({
        label: `${centerId}#${idx + 1}`,
        centerId,
        token: null,
      })),
      cleanup: async () => {},
    };
  }

  let client = null;
  const insertedSids = [];
  try {
    const serverRequire = createRequire(path.join(rootDir, "apps/server/package.json"));
    const { MongoClient } = serverRequire("mongodb");
    client = new MongoClient(mongoUri, { serverSelectionTimeoutMS: 4000 });
    await client.connect();
    const db = client.db();
    const nowMs = Date.now();

    const workers = [];
    const docs = [];
    for (let idx = 0; idx < centerIds.length; idx += 1) {
      const centerId = centerIds[idx];
      const signed = signDesktopSessionToken(centerId, authSecret, nowMs);
      insertedSids.push(signed.doc.sid);
      docs.push(signed.doc);
      workers.push({
        label: `${centerId}#${idx + 1}`,
        centerId,
        token: signed.token,
      });
    }

    await db.collection(DESKTOP_SESSIONS_COLLECTION).insertMany(docs);

    return {
      authenticated: true,
      authMode: "ephemeral-session",
      workers,
      cleanup: async () => {
        try {
          if (client && insertedSids.length > 0) {
            await client
              .db()
              .collection(DESKTOP_SESSIONS_COLLECTION)
              .deleteMany({ sid: { $in: insertedSids } });
          }
        } catch {
          // Ignore cleanup errors on shutdown.
        } finally {
          if (client) {
            await client.close().catch(() => {});
          }
        }
      },
    };
  } catch (err) {
    if (client) {
      await client.close().catch(() => {});
    }
    const reason = err instanceof Error ? err.message : String(err);
    console.warn(
      `Center load: could not mint ephemeral desktop sessions (${reason}); falling back to unauthenticated center routes.`,
    );
    return {
      authenticated: false,
      authMode: "unauthenticated",
      workers: centerIds.map((centerId, idx) => ({
        label: `${centerId}#${idx + 1}`,
        centerId,
        token: null,
      })),
      cleanup: async () => {},
    };
  }
}

function buildCenterTrafficPlan(dateIso, authenticated) {
  if (!authenticated) {
    return [
      { name: "GET /center/", path: "/center/" },
      { name: "auth.users", path: "/trpc-desktop/auth.users" },
    ];
  }
  const dayInput = encodeURIComponent(JSON.stringify({ date: dateIso }));
  const clientsPageInput = encodeURIComponent(JSON.stringify({ offset: 0, limit: 25 }));
  const dayRev = {
    name: "bookings.dayRevision",
    path: `/trpc-desktop/bookings.dayRevision?input=${dayInput}`,
  };
  const dayGrid = {
    name: "bookings.day",
    path: `/trpc-desktop/bookings.day?input=${dayInput}`,
  };
  const clientsList = {
    name: "clients.list",
    path: `/trpc-desktop/clients.list?input=${clientsPageInput}`,
  };
  const todayBookings = {
    name: "bookings.today",
    path: "/trpc-desktop/bookings.today",
  };
  const cashDay = {
    name: "cash.day",
    path: `/trpc-desktop/cash.day?input=${dayInput}`,
  };
  const pendingProducts = {
    name: "orders.pendingProducts",
    path: "/trpc-desktop/orders.pendingProducts",
  };
  const pendingGifts = {
    name: "orders.pendingGifts",
    path: "/trpc-desktop/orders.pendingGifts",
  };
  const spaShell = { name: "GET /center/", path: "/center/" };

  // Weighted reception mix: frequent lightweight agenda polls + periodic day/client/cash/order reads.
  return [
    dayRev,
    dayGrid,
    dayRev,
    clientsList,
    dayRev,
    cashDay,
    todayBookings,
    dayRev,
    clientsList,
    pendingProducts,
    dayGrid,
    pendingGifts,
    spaShell,
  ];
}

function summarizeLatencies(latencies) {
  const sorted = [...latencies].sort((a, b) => a - b);
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  return {
    avg: sorted.length ? Number((sum / sorted.length).toFixed(2)) : 0,
    p50: percentile(sorted, 50),
    p95: percentile(sorted, 95),
    p99: percentile(sorted, 99),
    max: sorted.length ? Number(sorted[sorted.length - 1].toFixed(2)) : 0,
  };
}

function startCenterBackgroundLoad({ baseUrl, sessions, thinkMs, dateIso }) {
  const abortController = new AbortController();
  const plan = buildCenterTrafficPlan(dateIso, sessions.authenticated);
  const startTs = Date.now();
  const allLatencies = [];
  const statusCounts = { "2xx": 0, "3xx": 0, "4xx": 0, "5xx": 0, error: 0 };
  let totalBytes = 0;

  const byEndpoint = new Map();
  const ensureEndpoint = (name) => {
    let entry = byEndpoint.get(name);
    if (!entry) {
      entry = {
        name,
        latencies: [],
        statusCounts: { "2xx": 0, "3xx": 0, "4xx": 0, "5xx": 0, error: 0 },
        totalBytes: 0,
      };
      byEndpoint.set(name, entry);
    }
    return entry;
  };

  const jitteredThinkMs = () => {
    const spread = Math.max(25, Math.round(thinkMs * 0.2));
    return Math.max(50, thinkMs + randomInt(-spread, spread + 1));
  };

  const runWorker = async (worker, workerIdx) => {
    // Stagger center startups so the 3 centers don't fire in lockstep.
    const staggerMs = Math.round((thinkMs / Math.max(1, sessions.workers.length)) * workerIdx);
    if (staggerMs > 0) {
      await delay(staggerMs, undefined, { signal: abortController.signal }).catch(() => {});
    }

    let stepIdx = workerIdx % plan.length;
    while (!abortController.signal.aborted) {
      const target = plan[stepIdx];
      stepIdx = (stepIdx + 1) % plan.length;
      const endpointStats = ensureEndpoint(target.name);
      const t0 = performance.now();
      try {
        const headers = { "cache-control": "no-cache" };
        if (worker.token && target.path.startsWith("/trpc-desktop/")) {
          headers.authorization = `Bearer ${worker.token}`;
        }
        const res = await fetch(`${baseUrl}${target.path}`, {
          redirect: "manual",
          signal: AbortSignal.any([abortController.signal, AbortSignal.timeout(10_000)]),
          headers,
        });
        const buf = await res.arrayBuffer();
        const elapsed = performance.now() - t0;
        allLatencies.push(elapsed);
        endpointStats.latencies.push(elapsed);
        totalBytes += buf.byteLength;
        endpointStats.totalBytes += buf.byteLength;

        if (res.status >= 200 && res.status < 300) {
          statusCounts["2xx"] += 1;
          endpointStats.statusCounts["2xx"] += 1;
        } else if (res.status >= 300 && res.status < 400) {
          statusCounts["3xx"] += 1;
          endpointStats.statusCounts["3xx"] += 1;
        } else if (res.status >= 400 && res.status < 500) {
          statusCounts["4xx"] += 1;
          endpointStats.statusCounts["4xx"] += 1;
        } else if (res.status >= 500) {
          statusCounts["5xx"] += 1;
          endpointStats.statusCounts["5xx"] += 1;
        }
      } catch {
        if (abortController.signal.aborted) break;
        const elapsed = performance.now() - t0;
        allLatencies.push(elapsed);
        endpointStats.latencies.push(elapsed);
        statusCounts.error += 1;
        endpointStats.statusCounts.error += 1;
      }

      if (!abortController.signal.aborted) {
        await delay(jitteredThinkMs(), undefined, { signal: abortController.signal }).catch(
          () => {},
        );
      }
    }
  };

  const promise = Promise.all(sessions.workers.map((w, idx) => runWorker(w, idx)));

  return {
    async stop() {
      abortController.abort();
      await promise;
      const endTs = Date.now();
      const elapsedSec = Math.max(0.001, (endTs - startTs) / 1000);
      const endpoints = [...byEndpoint.values()]
        .map((ep) => ({
          name: ep.name,
          totalRequests: ep.latencies.length,
          rps: Number((ep.latencies.length / elapsedSec).toFixed(2)),
          statusCounts: ep.statusCounts,
          latencyMs: summarizeLatencies(ep.latencies),
        }))
        .sort((a, b) => b.totalRequests - a.totalRequests || a.name.localeCompare(b.name));

      return {
        centers: sessions.workers.length,
        centerIds: sessions.workers.map((w) => w.centerId),
        authenticated: sessions.authenticated,
        authMode: sessions.authMode,
        thinkMs,
        dateIso,
        startTs,
        endTs,
        durationSec: Number(elapsedSec.toFixed(2)),
        totalRequests: allLatencies.length,
        rps: Number((allLatencies.length / elapsedSec).toFixed(2)),
        throughputMbSec: Number((totalBytes / (1024 * 1024) / elapsedSec).toFixed(3)),
        totalBytes,
        statusCounts,
        latencyMs: summarizeLatencies(allLatencies),
        endpoints,
      };
    },
  };
}

async function runLoadPhase({ baseUrl, routes, durationSec, concurrency, thinkMs = 0, label }) {
  const startTs = Date.now();
  const stopAt = performance.now() + durationSec * 1000;

  const latencies = [];
  const statusCounts = { "2xx": 0, "3xx": 0, "4xx": 0, "5xx": 0, error: 0 };
  let totalBytes = 0;

  const worker = async (workerIndex) => {
    let routeIdx = workerIndex % routes.length;
    while (performance.now() < stopAt) {
      const route = routes[routeIdx];
      routeIdx = (routeIdx + 1) % routes.length;
      const t0 = performance.now();
      try {
        const res = await fetch(`${baseUrl}${route}`, {
          redirect: "manual",
          signal: AbortSignal.timeout(10_000),
          headers: { "cache-control": "no-cache" },
        });
        const buf = await res.arrayBuffer();
        const elapsed = performance.now() - t0;
        latencies.push(elapsed);
        totalBytes += buf.byteLength;

        if (res.status >= 200 && res.status < 300) statusCounts["2xx"] += 1;
        else if (res.status >= 300 && res.status < 400) statusCounts["3xx"] += 1;
        else if (res.status >= 400 && res.status < 500) statusCounts["4xx"] += 1;
        else if (res.status >= 500) statusCounts["5xx"] += 1;
      } catch {
        latencies.push(performance.now() - t0);
        statusCounts.error += 1;
      }
      if (thinkMs > 0 && performance.now() < stopAt) {
        await delay(thinkMs);
      }
    }
  };

  await Promise.all(Array.from({ length: concurrency }, (_, idx) => worker(idx)));
  const endTs = Date.now();
  const elapsedSec = Math.max(0.001, (endTs - startTs) / 1000);
  const sorted = [...latencies].sort((a, b) => a - b);
  const sum = sorted.reduce((acc, v) => acc + v, 0);

  return {
    route: label ?? routes[0],
    routes,
    concurrency,
    startTs,
    endTs,
    durationSec: Number(elapsedSec.toFixed(2)),
    totalRequests: sorted.length,
    rps: Number((sorted.length / elapsedSec).toFixed(1)),
    throughputMbSec: Number((totalBytes / (1024 * 1024) / elapsedSec).toFixed(2)),
    totalBytes,
    statusCounts,
    latencyMs: {
      avg: sorted.length ? Number((sum / sorted.length).toFixed(2)) : 0,
      p50: percentile(sorted, 50),
      p95: percentile(sorted, 95),
      p99: percentile(sorted, 99),
      max: sorted.length ? Number(sorted[sorted.length - 1].toFixed(2)) : 0,
    },
  };
}

function readNdjsonFile(filePath) {
  if (!filePath || !fs.existsSync(filePath)) return [];
  const raw = fs.readFileSync(filePath, "utf8");
  const rows = [];
  for (const line of raw.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      rows.push(JSON.parse(trimmed));
    } catch {
      // Ignore partial line if flushed mid-write.
    }
  }
  return rows;
}

function mergeSamples(nodeSamples, osSamples, intervalMs) {
  if (nodeSamples.length === 0) {
    return osSamples.map((s) => ({
      ts: s.ts,
      osCpuPct: s.osCpuPct,
      osRssMb: s.osRssMb,
      osVszMb: s.osVszMb,
      cpuUserPct: null,
      cpuSystemPct: null,
      cpuTotalPct: null,
      rssMb: null,
      heapUsedMb: null,
      heapTotalMb: null,
      externalMb: null,
      elP50Ms: null,
      elP95Ms: null,
      elP99Ms: null,
      elMaxMs: null,
    }));
  }

  return nodeSamples.map((ns) => {
    let closestOs = null;
    let bestDiff = intervalMs * 1.5;
    for (const osItem of osSamples) {
      const diff = Math.abs(osItem.ts - ns.ts);
      if (diff <= bestDiff) {
        bestDiff = diff;
        closestOs = osItem;
      }
    }
    return {
      ...ns,
      osCpuPct: closestOs?.osCpuPct ?? null,
      osRssMb: closestOs?.osRssMb ?? null,
      osVszMb: closestOs?.osVszMb ?? null,
    };
  });
}

async function stopChildGracefully(child) {
  if (!child || child.exitCode !== null) return;
  child.kill("SIGINT");
  const deadline = Date.now() + 4000;
  while (child.exitCode === null && Date.now() < deadline) {
    await delay(100);
  }
  if (child.exitCode === null) {
    child.kill("SIGKILL");
  }
}

function formatTimestampSlug(date) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    printHelp();
    return;
  }

  const resolvedPort = opts.url
    ? Number(new globalThis.URL(opts.url).port || (opts.url.startsWith("https") ? 443 : 80))
    : (opts.port ?? (opts.attach ? 3000 : 3199));
  let baseUrl = opts.url ?? `http://localhost:${resolvedPort}`;
  while (baseUrl.endsWith("/")) baseUrl = baseUrl.slice(0, -1);

  const webRoot = path.join(rootDir, "apps/web");
  const serverEntry = path.join(webRoot, "dist/node/unified.js");
  const preloadPath = path.join(__dirname, "perf-telemetry-preload.mjs");
  const tsxBin = path.join(webRoot, "node_modules/.bin/tsx");

  let childProcess = null;
  let telemetryFile = null;
  const stderrLines = [];

  if (!opts.attach) {
    if (!fs.existsSync(serverEntry)) {
      console.error(`Missing built server at ${serverEntry}. Run "pnpm build" first.`);
      process.exitCode = 1;
      return;
    }

    const existingPid = await resolveListeningPid(resolvedPort);
    if (existingPid) {
      console.error(
        `Port ${resolvedPort} is already in use (PID ${existingPid}). Use --attach to audit it or choose another --port.`,
      );
      process.exitCode = 1;
      return;
    }

    telemetryFile = path.join(os.tmpdir(), `in-and-out-perf-${process.pid}-${Date.now()}.ndjson`);
    const preloadUrl = pathToFileURL(preloadPath).href;
    const heapFlag = opts.heapLimitMb > 0 ? `--max-old-space-size=${opts.heapLimitMb}` : null;
    const nodeOptions = [process.env.NODE_OPTIONS, heapFlag, `--import ${preloadUrl}`]
      .filter(Boolean)
      .join(" ");

    const runnerBin = fs.existsSync(tsxBin) ? tsxBin : "tsx";
    const heapMsg = opts.heapLimitMb > 0 ? `, heap cap ${opts.heapLimitMb} MB` : "";
    console.info(
      `Starting built server on ${baseUrl} (EvenNode ${opts.ramMb} MB profile${heapMsg})...`,
    );
    childProcess = spawn(
      runnerBin,
      [
        "--env-file-if-exists=../server/.env.local",
        "--env-file-if-exists=.env.local",
        "dist/node/unified.js",
      ],
      {
        cwd: webRoot,
        stdio: ["ignore", "pipe", "pipe"],
        env: {
          ...process.env,
          NODE_ENV: "production",
          PORT: String(resolvedPort),
          NODE_OPTIONS: nodeOptions,
          WAF_ENABLED: process.env.WAF_ENABLED ?? "false",
          WAF_ALLOWLIST_IPS: process.env.WAF_ALLOWLIST_IPS || "127.0.0.1,::1",
          PERF_AUDIT_TELEMETRY_FILE: telemetryFile,
          PERF_AUDIT_INTERVAL_MS: String(opts.intervalMs),
        },
      },
    );

    childProcess.stderr.on("data", (chunk) => {
      stderrLines.push(chunk.toString("utf8"));
      if (stderrLines.length > 40) stderrLines.shift();
    });
  } else {
    console.info(`Attaching to live server at ${baseUrl}...`);
  }

  const osSamples = [];
  const osSamplerAbort = new AbortController();
  let centerSessions = null;
  let centerRunner = null;

  try {
    await waitForServerHealth(baseUrl, childProcess, () => stderrLines.join(""));

    if (opts.withCenter) {
      centerSessions = await provisionCenterSessions({
        centerCount: opts.centers,
        explicitToken: opts.centerToken,
      });
    }

    let targetPid = opts.pid ?? (await resolveListeningPid(resolvedPort));
    if (!targetPid && telemetryFile) {
      const initialSamples = readNdjsonFile(telemetryFile);
      targetPid = initialSamples[0]?.pid ?? null;
    }

    if (targetPid) {
      console.info(`Monitoring PID ${targetPid} (interval ${opts.intervalMs}ms)...`);
    } else {
      console.warn("Could not resolve server PID; OS ps CPU/RSS metrics will be omitted.");
    }

    const treeRootPid = childProcess?.pid ?? targetPid;
    let peakProcessTree = await sampleProcessTree(treeRootPid);

    const runOsSampler = async () => {
      while (!osSamplerAbort.signal.aborted) {
        if (targetPid) {
          const sample = await sampleOsProcess(targetPid);
          if (sample) osSamples.push(sample);
        }
        const tree = await sampleProcessTree(treeRootPid);
        if (tree && (!peakProcessTree || tree.count > peakProcessTree.count)) {
          peakProcessTree = tree;
        }
        await delay(opts.intervalMs);
      }
    };
    const osSamplerPromise = runOsSampler();

    const phases = [];
    const routeResults = [];
    const rampSteps = [];
    let centerLoad = null;

    console.info(`Phase 1/3: Idle baseline (${opts.idle}s)...`);
    const idleStart = Date.now();
    await delay(opts.idle * 1000);
    phases.push({ id: "idle", label: "Idle Baseline", startTs: idleStart, endTs: Date.now() });

    const centerDateIso = opts.centerDate || getTodayMadridIso();
    if (opts.withCenter && centerSessions) {
      console.info(
        `  + Starting concurrent Center App background load (${centerSessions.workers.length} centers, ~${opts.centerThinkMs}ms think, ${centerSessions.authMode}, date ${centerDateIso})...`,
      );
      centerRunner = startCenterBackgroundLoad({
        baseUrl,
        sessions: centerSessions,
        thinkMs: opts.centerThinkMs,
        dateIso: centerDateIso,
      });
    }

    if (opts.ramp) {
      const thinkNote = opts.thinkMs > 0 ? `, ${opts.thinkMs}ms think` : "";
      console.info(
        `Phase 2/3: Step/Ramp concurrency [${opts.rampSteps.join(" -> ")}] (${opts.duration}s/step${thinkNote}) on [${opts.routes.join(", ")}]...`,
      );
      for (const concurrency of opts.rampSteps) {
        process.stdout.write(`  -> ${concurrency} concurrent ... `);
        const res = await runLoadPhase({
          baseUrl,
          routes: opts.routes,
          durationSec: opts.duration,
          concurrency,
          thinkMs: opts.thinkMs,
          label: `${concurrency} conc`,
        });
        rampSteps.push(res);
        routeResults.push(res);
        phases.push({
          id: `ramp:${concurrency}`,
          label: `${concurrency} conc`,
          startTs: res.startTs,
          endTs: res.endTs,
        });
        console.info(
          `${res.rps} req/s | avg ${res.latencyMs.avg}ms | p95 ${res.latencyMs.p95}ms | p99 ${res.latencyMs.p99}ms`,
        );
      }
    } else {
      console.info(
        `Phase 2/3: Load testing ${opts.routes.length} routes (${opts.duration}s each, ${opts.concurrency} concurrent)...`,
      );
      for (const route of opts.routes) {
        process.stdout.write(`  -> ${route} ... `);
        const res = await runLoadPhase({
          baseUrl,
          routes: [route],
          durationSec: opts.duration,
          concurrency: opts.concurrency,
          thinkMs: opts.thinkMs,
          label: route,
        });
        routeResults.push(res);
        phases.push({ id: `load:${route}`, label: route, startTs: res.startTs, endTs: res.endTs });
        console.info(
          `${res.rps} req/s | avg ${res.latencyMs.avg}ms | p95 ${res.latencyMs.p95}ms | p99 ${res.latencyMs.p99}ms`,
        );
      }
    }

    if (centerRunner) {
      centerLoad = await centerRunner.stop();
      centerRunner = null;
      console.info(
        `  + Center App load finished: ${centerLoad.totalRequests} req (${centerLoad.rps} req/s) | avg ${centerLoad.latencyMs.avg}ms | p95 ${centerLoad.latencyMs.p95}ms | 2xx=${centerLoad.statusCounts["2xx"]} 4xx=${centerLoad.statusCounts["4xx"]} 5xx=${centerLoad.statusCounts["5xx"]} err=${centerLoad.statusCounts.error}`,
      );
    }

    console.info(`Phase 3/3: Cooldown (${opts.idle}s)...`);
    const cooldownStart = Date.now();
    await delay(opts.idle * 1000);
    phases.push({ id: "cooldown", label: "Cooldown", startTs: cooldownStart, endTs: Date.now() });

    osSamplerAbort.abort();
    await osSamplerPromise;

    const rawNodeSamples = readNdjsonFile(telemetryFile);
    const nodeSamples = targetPid
      ? rawNodeSamples.filter((s) => s.pid === targetPid)
      : rawNodeSamples;
    const samples = mergeSamples(nodeSamples, osSamples, opts.intervalMs);

    const distSizeMb = await measureDirSizeMb([
      path.join(rootDir, "apps/web/dist"),
      path.join(rootDir, "apps/server/dist"),
    ]);

    const generatedAt = new Date();
    const reportData = {
      generatedAtIso: generatedAt.toISOString(),
      mode: opts.attach ? "attach" : "standalone",
      baseUrl,
      targetPid,
      intervalMs: opts.intervalMs,
      targetProfile: {
        name: "EvenNode",
        ramMb: opts.ramMb,
        maxProcesses: opts.maxProcesses,
        storageGb: opts.storageGb,
        heapLimitMb: !opts.attach && opts.heapLimitMb > 0 ? opts.heapLimitMb : null,
        vcpuBudget: opts.vcpuBudget,
      },
      processTree: peakProcessTree,
      distSizeMb,
      config: {
        strategy: opts.ramp ? "ramp" : "routes",
        durationSec: opts.duration,
        concurrency: opts.concurrency,
        rampSteps: opts.ramp ? opts.rampSteps : null,
        thinkMs: opts.thinkMs,
        idleSec: opts.idle,
        routes: opts.routes,
        withCenter: opts.withCenter,
        centers: opts.withCenter ? opts.centers : 0,
        centerThinkMs: opts.withCenter ? opts.centerThinkMs : null,
      },
      host: {
        platform: `${os.platform()} ${os.release()} (${os.arch()})`,
        nodeVersion: process.version,
        cpus: os.cpus().length,
        cpuModel: os.cpus()[0]?.model ?? "unknown",
        totalMemMb: Number((os.totalmem() / (1024 * 1024)).toFixed(0)),
      },
      phases,
      routeResults,
      rampSteps,
      centerLoad,
      samples,
    };

    const html = renderHtmlReport(reportData);
    const reportsDir = path.join(rootDir, "perf-reports");
    await fsp.mkdir(reportsDir, { recursive: true });

    const outPath = opts.out
      ? path.resolve(rootDir, opts.out)
      : path.join(reportsDir, `perf-audit-${formatTimestampSlug(generatedAt)}.html`);
    const latestPath = path.join(reportsDir, "latest.html");

    await fsp.writeFile(outPath, html, "utf8");
    if (outPath !== latestPath) {
      await fsp.writeFile(latestPath, html, "utf8");
    }

    console.info(`\nHTML report written to:\n  ${outPath}\n  ${latestPath}`);

    if (opts.open && process.platform === "darwin") {
      await execFileAsync("open", [outPath]);
    }
  } finally {
    osSamplerAbort.abort();
    if (centerRunner) {
      await centerRunner.stop().catch(() => {});
    }
    if (centerSessions) {
      await centerSessions.cleanup();
    }
    await stopChildGracefully(childProcess);
    if (telemetryFile) {
      await fsp.rm(telemetryFile, { force: true });
    }
  }
}

main().catch((err) => {
  console.error("Performance audit failed:", err);
  process.exitCode = 1;
});
