#!/usr/bin/env node
/**
 * Builds and packages the unified In & Out Belleza server (API + Web SSR + Center + Worker + Admin)
 * into a standalone EvenNode-compatible directory and deploys it via EvenNode Git SSH push.
 *
 * Why Git SSH instead of FTP?
 * - Uses a single TCP connection (SSH port 22) instead of FTP's dual control+data channels,
 *   so it works reliably on 4G/5G mobile hotspots and CGNAT networks.
 * - Transfers compressed deltas instead of re-uploading every file.
 * - Triggers EvenNode's build + automatic app restart immediately on push.
 *
 * Usage:
 *   pnpm deploy:evennode [--dry-run] [--verify] [--skip-checks] [--skip-build]
 *                        [--maintenance] [--remote <git@git.evennode.com:app>]
 *                        [--branch <master>]
 */

import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");

const USAGE = `Usage: pnpm deploy:evennode [options]

Builds the unified production server, assembles a standalone EvenNode staging
repository (compatible with \`npm install --production\` + \`npm start\`), and
pushes it to EvenNode over Git SSH.

Options:
  --dry-run             Build and assemble the staging directory without pushing
  --verify              Run \`npm install --omit=dev\` + ESM import smoke-checks in staging
  --maintenance         Deploy a lightweight zero-DB 503 maintenance page instead of the app
  --skip-checks         Skip \`pnpm typecheck\` and \`pnpm test:unit\` before building
  --skip-build          Skip building packages/apps (reuse existing dist/ outputs)
  --remote <url>        EvenNode Git SSH URL (default: EVENNODE_GIT_URL env var)
  --branch <name>       Target EvenNode Git branch (default: EVENNODE_GIT_BRANCH or master)
  --stage-dir <path>    Staging directory path (default: .deploy-evennode)
  --heap-mb <mb>        Node --max-old-space-size in MB (default: 512)
  -h, --help            Show this help message

Environment variables (can be set in root .env.local):
  EVENNODE_GIT_URL      EvenNode Git SSH URL (e.g. git@git.evennode.com:your_app_here)
  EVENNODE_GIT_BRANCH   Target branch on EvenNode (default: master)
`;

function loadOptionalEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  if (typeof process.loadEnvFile === "function") {
    process.loadEnvFile(filePath);
  }
}

function parseArgs(argv) {
  const opts = {
    dryRun: false,
    verify: false,
    maintenance: false,
    skipChecks: false,
    skipBuild: false,
    remote: process.env.EVENNODE_GIT_URL ?? "",
    branch: process.env.EVENNODE_GIT_BRANCH ?? "master",
    stageDir: path.resolve(REPO_ROOT, ".deploy-evennode"),
    heapMb: 512,
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    switch (arg) {
      case "--dry-run":
        opts.dryRun = true;
        break;
      case "--verify":
        opts.verify = true;
        break;
      case "--maintenance":
        opts.maintenance = true;
        break;
      case "--skip-checks":
        opts.skipChecks = true;
        break;
      case "--skip-build":
        opts.skipBuild = true;
        break;
      case "--remote":
        opts.remote = argv[++i] ?? "";
        break;
      case "--branch":
        opts.branch = argv[++i] ?? "master";
        break;
      case "--stage-dir":
        opts.stageDir = path.resolve(REPO_ROOT, argv[++i] ?? ".deploy-evennode");
        break;
      case "--heap-mb": {
        const parsed = Number(argv[++i]);
        if (!Number.isFinite(parsed) || parsed < 128) {
          throw new Error("--heap-mb must be a number >= 128");
        }
        opts.heapMb = Math.round(parsed);
        break;
      }
      case "-h":
      case "--help":
        opts.help = true;
        break;
      default:
        throw new Error(`Unknown option: ${arg}\n\n${USAGE}`);
    }
  }

  return opts;
}

function run(command, args, options = {}) {
  const label = [command, ...args].join(" ");
  console.info(`\n$ ${label}`);
  const result = spawnSync(command, args, {
    cwd: options.cwd ?? REPO_ROOT,
    env: options.env ?? process.env,
    stdio: "inherit",
  });
  if (result.error) {
    throw result.error;
  }
  if (result.status !== 0) {
    throw new Error(`Command failed with exit code ${result.status}: ${label}`);
  }
}

function runCapture(command, args, options = {}) {
  return execFileSync(command, args, {
    cwd: options.cwd ?? REPO_ROOT,
    env: options.env ?? process.env,
    encoding: "utf-8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

function stripQuotes(value) {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

/** Parses top-level `catalog:` and `overrides:` key-value maps from `pnpm-workspace.yaml`. */
function parsePnpmWorkspaceYaml(yamlText) {
  const sections = { catalog: {}, overrides: {} };
  let activeSection = null;

  for (const rawLine of yamlText.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    if (!rawLine.startsWith(" ") && !rawLine.startsWith("\t")) {
      if (trimmed === "catalog:") {
        activeSection = "catalog";
      } else if (trimmed === "overrides:") {
        activeSection = "overrides";
      } else {
        activeSection = null;
      }
      continue;
    }

    if (!activeSection) continue;

    let keyPart;
    let valuePart;
    if (trimmed.startsWith('"') || trimmed.startsWith("'")) {
      const closeQuote = trimmed.indexOf(trimmed[0], 1);
      if (closeQuote <= 1) continue;
      keyPart = trimmed.slice(0, closeQuote + 1);
      const rest = trimmed.slice(closeQuote + 1).trimStart();
      if (!rest.startsWith(":")) continue;
      valuePart = rest.slice(1).trim();
    } else {
      const colonIdx = trimmed.indexOf(":");
      if (colonIdx <= 0) continue;
      keyPart = trimmed.slice(0, colonIdx).trimEnd();
      if (!keyPart || /\s/.test(keyPart)) continue;
      valuePart = trimmed.slice(colonIdx + 1).trim();
    }
    if (!valuePart) continue;

    let cleanVal = valuePart;
    for (let i = 1; i < cleanVal.length; i += 1) {
      if (cleanVal[i] === "#" && /\s/.test(cleanVal[i - 1])) {
        cleanVal = cleanVal.slice(0, i).trimEnd();
        break;
      }
    }

    const key = stripQuotes(keyPart);
    const val = stripQuotes(cleanVal);
    sections[activeSection][key] = val;
  }

  return sections;
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf-8"));
}

function rewriteSrcExportsToDist(exportsMap) {
  const rewritten = {};
  for (const [subpath, target] of Object.entries(exportsMap ?? {})) {
    if (typeof target !== "string") {
      throw new Error(`Unsupported non-string export target for ${subpath}`);
    }
    if (!target.startsWith("./src/") || !target.endsWith(".ts")) {
      throw new Error(`Unexpected export target "${target}" for ${subpath}`);
    }
    rewritten[subpath] = `./dist/${target.slice("./src/".length, -".ts".length)}.js`;
  }
  return rewritten;
}

function buildStandalonePackageJson(workspaceConfig, heapMb) {
  const rootPkg = readJson(path.join(REPO_ROOT, "package.json"));
  const webPkg = readJson(path.join(REPO_ROOT, "apps/web/package.json"));
  const serverPkg = readJson(path.join(REPO_ROOT, "apps/server/package.json"));
  const domainPkg = readJson(path.join(REPO_ROOT, "packages/domain/package.json"));

  const mergedDeps = {};
  const sources = [domainPkg, serverPkg, webPkg];

  for (const pkg of sources) {
    for (const [dep, rawRange] of Object.entries(pkg.dependencies ?? {})) {
      if (rawRange.startsWith("workspace:")) continue;
      const resolvedRange = rawRange === "catalog:" ? workspaceConfig.catalog[dep] : rawRange;
      if (!resolvedRange) {
        throw new Error(
          `Could not resolve catalog version for "${dep}" (referenced by ${pkg.name})`,
        );
      }
      mergedDeps[dep] = resolvedRange;
    }
  }

  // Link compiled internal workspace packages as local file dependencies so npm install
  // creates node_modules/@in-and-out/{domain,server} symlinks with pure JS exports.
  mergedDeps["@in-and-out/domain"] = "file:./packages/domain";
  mergedDeps["@in-and-out/server"] = "file:./apps/server";

  const sortedDeps = Object.fromEntries(
    Object.entries(mergedDeps).sort(([a], [b]) => a.localeCompare(b)),
  );

  return {
    name: "in-and-out-evennode",
    version: rootPkg.version ?? "0.0.0",
    private: true,
    type: "module",
    engines: {
      node: rootPkg.engines?.node ?? ">=24.19.0",
    },
    scripts: {
      start: `NODE_ENV=production node --max-old-space-size=${heapMb} apps/web/dist/node/unified.js`,
    },
    dependencies: sortedDeps,
    overrides: workspaceConfig.overrides,
  };
}

function assertDirExists(dirPath, label) {
  if (!fs.existsSync(dirPath)) {
    throw new Error(`Missing build output (${label}): ${dirPath}`);
  }
}

function cleanStageWorkingTree(stageDir) {
  fs.mkdirSync(stageDir, { recursive: true });
  for (const entry of fs.readdirSync(stageDir)) {
    // Keep .git across deploys so Git can compute deltas and push only changed files.
    // Keep node_modules if present (ignored by .gitignore) to speed up repeated --verify runs.
    if (entry === ".git" || entry === "node_modules") continue;
    fs.rmSync(path.join(stageDir, entry), { recursive: true, force: true });
  }
}

function copyDir(srcRelative, stageDir, destRelative = srcRelative) {
  const src = path.join(REPO_ROOT, srcRelative);
  const dest = path.join(stageDir, destRelative);
  assertDirExists(src, srcRelative);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.cpSync(src, dest, { recursive: true });
}

function writeJson(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(data, null, 2)}\n`, "utf-8");
}

function getSourceGitMeta() {
  try {
    const commit = runCapture("git", ["rev-parse", "--short", "HEAD"]);
    const branch = runCapture("git", ["rev-parse", "--abbrev-ref", "HEAD"]);
    const dirty = runCapture("git", ["status", "--porcelain"]).length > 0;
    return { commit, branch, dirty };
  } catch {
    return { commit: "unknown", branch: "unknown", dirty: false };
  }
}

function assembleStage(stageDir, heapMb) {
  console.info(`\nAssembling standalone EvenNode bundle in ${stageDir}...`);

  const workspaceYaml = fs.readFileSync(path.join(REPO_ROOT, "pnpm-workspace.yaml"), "utf-8");
  const workspaceConfig = parsePnpmWorkspaceYaml(workspaceYaml);

  cleanStageWorkingTree(stageDir);

  // Copy compiled runtime artifacts for the unified server.
  copyDir("packages/domain/dist", stageDir);
  copyDir("apps/server/dist", stageDir);
  copyDir("apps/server/assets", stageDir);
  copyDir("apps/web/dist/client", stageDir);
  copyDir("apps/web/dist/server", stageDir);
  copyDir("apps/web/dist/node", stageDir);
  copyDir("apps/center/dist", stageDir);
  copyDir("apps/worker/dist", stageDir);
  copyDir("apps/admin/dist", stageDir);

  // Write minimal internal package manifests pointing to compiled dist/*.js files.
  const domainPkg = readJson(path.join(REPO_ROOT, "packages/domain/package.json"));
  writeJson(path.join(stageDir, "packages/domain/package.json"), {
    name: domainPkg.name,
    version: domainPkg.version ?? "0.0.0",
    private: true,
    type: "module",
    exports: rewriteSrcExportsToDist(domainPkg.exports),
  });

  const serverPkg = readJson(path.join(REPO_ROOT, "apps/server/package.json"));
  writeJson(path.join(stageDir, "apps/server/package.json"), {
    name: serverPkg.name,
    version: serverPkg.version ?? "0.0.0",
    private: true,
    type: "module",
    exports: rewriteSrcExportsToDist(serverPkg.exports),
  });

  // Write root package.json for EvenNode (`npm install --production` + `npm start`).
  const standalonePkg = buildStandalonePackageJson(workspaceConfig, heapMb);
  writeJson(path.join(stageDir, "package.json"), standalonePkg);

  // Ensure local verification artifacts are never committed to EvenNode's Git repo.
  fs.writeFileSync(
    path.join(stageDir, ".gitignore"),
    ["node_modules/", "package-lock.json", ".env", ".env.*", "*.log", ""].join("\n"),
    "utf-8",
  );

  const meta = getSourceGitMeta();
  writeJson(path.join(stageDir, "DEPLOY_INFO.json"), {
    ...meta,
    builtAt: new Date().toISOString(),
    nodeVersion: process.version,
  });

  return meta;
}

function verifyStage(stageDir) {
  console.info("\nVerifying standalone bundle with npm install --omit=dev + ESM import check...");

  run("npm", ["install", "--omit=dev", "--no-audit", "--no-fund"], { cwd: stageDir });

  // Verify MongoDB driver pin (required for MongoDB 3.6 Wire Version 6 compatibility on EvenNode).
  const mongoPkgPath = path.join(stageDir, "node_modules/mongodb/package.json");
  if (!fs.existsSync(mongoPkgPath)) {
    throw new Error("Verification failed: mongodb package not installed in staging node_modules");
  }
  const mongoPkg = readJson(mongoPkgPath);
  if (mongoPkg.version !== "6.9.0") {
    throw new Error(
      `Verification failed: expected mongodb@6.9.0 for EvenNode MongoDB 3.6, got ${mongoPkg.version}`,
    );
  }
  console.info(`Verified mongodb@${mongoPkg.version}`);

  // Smoke-test ESM resolution of all runtime entrypoints (without connecting to MongoDB).
  const smokeCode = `
    import { createConfiguredServer } from "@in-and-out/server/bootstrap";
    import { parsePreferredLocaleCookie } from "@in-and-out/domain/locale";
    import { createWebHonoApp } from "./apps/web/dist/node/webRoutes.js";
    import { createUnifiedApp } from "./apps/web/dist/node/unifiedApp.js";
    import { render } from "./apps/web/dist/server/entry-server.js";
    if (typeof createConfiguredServer !== "function") throw new Error("Missing createConfiguredServer");
    if (typeof parsePreferredLocaleCookie !== "function") throw new Error("Missing parsePreferredLocaleCookie");
    if (typeof createWebHonoApp !== "function") throw new Error("Missing createWebHonoApp");
    if (typeof createUnifiedApp !== "function") throw new Error("Missing createUnifiedApp");
    if (typeof render !== "function") throw new Error("Missing SSR render");
    console.info("ESM runtime import smoke-check passed!");
  `;
  run("node", ["--input-type=module", "-e", smokeCode], { cwd: stageDir });
}

function assembleMaintenanceStage(stageDir) {
  console.info(`\nAssembling standalone EvenNode MAINTENANCE page bundle in ${stageDir}...`);

  const rootPkg = readJson(path.join(REPO_ROOT, "package.json"));
  const maintenanceSrc = path.join(REPO_ROOT, "scripts/maintenance-server.mjs");
  if (!fs.existsSync(maintenanceSrc)) {
    throw new Error(`Missing maintenance server entrypoint: ${maintenanceSrc}`);
  }

  cleanStageWorkingTree(stageDir);

  fs.copyFileSync(maintenanceSrc, path.join(stageDir, "maintenance-server.mjs"));

  writeJson(path.join(stageDir, "package.json"), {
    name: "in-and-out-evennode-maintenance",
    version: rootPkg.version ?? "0.0.0",
    private: true,
    type: "module",
    engines: {
      node: rootPkg.engines?.node ?? ">=24.19.0",
    },
    scripts: {
      start: "NODE_ENV=production node maintenance-server.mjs",
    },
    dependencies: {},
  });

  fs.writeFileSync(
    path.join(stageDir, ".gitignore"),
    ["node_modules/", "package-lock.json", ".env", ".env.*", "*.log", ""].join("\n"),
    "utf-8",
  );

  const meta = getSourceGitMeta();
  writeJson(path.join(stageDir, "DEPLOY_INFO.json"), {
    ...meta,
    mode: "maintenance",
    builtAt: new Date().toISOString(),
    nodeVersion: process.version,
  });

  return meta;
}

function verifyMaintenanceStage(stageDir) {
  console.info("\nVerifying standalone maintenance server bundle...");
  const smokeCode = `
    import { createMaintenanceServer, resolveMaintenanceResponse } from "./maintenance-server.mjs";
    if (typeof createMaintenanceServer !== "function") throw new Error("Missing createMaintenanceServer");
    const health = resolveMaintenanceResponse("GET", "/health");
    if (health.status !== 200) throw new Error(\`Expected 200 on /health, got \${health.status}\`);
    const page = resolveMaintenanceResponse("GET", "/es");
    if (page.status !== 503) throw new Error(\`Expected 503 on /es, got \${page.status}\`);
    if (!page.body?.includes("Estamos actualizando nuestra web")) throw new Error("Missing maintenance HTML copy");
    const api = resolveMaintenanceResponse("POST", "/api/sabadell/checkout");
    if (api.status !== 503) throw new Error(\`Expected 503 on /api, got \${api.status}\`);
    const head = resolveMaintenanceResponse("HEAD", "/es");
    if (head.status !== 503 || head.body !== undefined) throw new Error("HEAD must return 503 without body");
    for (const swPath of ["/sw.js", "/service-worker.js", "/admin/sw.js", "/admin/service-worker.js"]) {
      const sw = resolveMaintenanceResponse("GET", swPath);
      if (sw.status !== 200) throw new Error(\`Expected 200 on \${swPath}, got \${sw.status}\`);
      if (!sw.headers["Content-Type"].includes("application/javascript")) throw new Error(\`Expected JS Content-Type on \${swPath}\`);
      if (!sw.body?.includes("self.registration.unregister()")) throw new Error(\`Missing unregister cleanup on \${swPath}\`);
    }
    console.info("Maintenance server smoke-check passed!");
  `;
  run("node", ["--input-type=module", "-e", smokeCode], { cwd: stageDir });
}

function pushStageToEvenNode(stageDir, remote, branch, meta, isMaintenance = false) {
  if (!remote) {
    throw new Error(
      "Missing EvenNode Git SSH URL. Set EVENNODE_GIT_URL in .env.local / environment or pass --remote git@git.evennode.com:<app>.",
    );
  }

  console.info(`\nDeploying to EvenNode (${remote} -> ${branch})...`);

  const gitDir = path.join(stageDir, ".git");
  if (!fs.existsSync(gitDir)) {
    run("git", ["init", "-b", branch], { cwd: stageDir });
  }

  // Ensure git author identity exists (required in CI runners).
  try {
    runCapture("git", ["config", "user.name"], { cwd: stageDir });
  } catch {
    run("git", ["config", "user.name", "EvenNode Deploy Bot"], { cwd: stageDir });
  }
  try {
    runCapture("git", ["config", "user.email"], { cwd: stageDir });
  } catch {
    run("git", ["config", "user.email", "deploy@in-and-out.local"], { cwd: stageDir });
  }

  // Configure or update the `evennode` remote.
  const existingRemotes = runCapture("git", ["remote"], { cwd: stageDir })
    .split(/\r?\n/)
    .filter(Boolean);
  if (existingRemotes.includes("evennode")) {
    run("git", ["remote", "set-url", "evennode", remote], { cwd: stageDir });
  } else {
    run("git", ["remote", "add", "evennode", remote], { cwd: stageDir });
  }

  run("git", ["add", "-A"], { cwd: stageDir });

  const hasChanges = runCapture("git", ["status", "--porcelain"], { cwd: stageDir }).length > 0;
  if (hasChanges) {
    const suffix = meta.dirty ? " (dirty working tree)" : "";
    const prefix = isMaintenance ? "maintenance" : "deploy";
    const commitMsg = `${prefix}: ${meta.branch}@${meta.commit}${suffix} (${new Date().toISOString()})`;
    run("git", ["commit", "-m", commitMsg], { cwd: stageDir });
  } else {
    console.info("No bundle changes since last staged commit; pushing existing HEAD...");
  }

  run("git", ["push", "--force", "evennode", `HEAD:${branch}`], { cwd: stageDir });
}

function main() {
  loadOptionalEnvFile(path.join(REPO_ROOT, ".env.local"));

  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.info(USAGE);
    return;
  }

  const startedAt = Date.now();

  if (opts.maintenance) {
    console.info("\n[1/2] Assembling EvenNode maintenance page bundle (zero DB connections)...");
    const meta = assembleMaintenanceStage(opts.stageDir);

    if (opts.verify) {
      verifyMaintenanceStage(opts.stageDir);
    }

    if (opts.dryRun) {
      console.info("\n[2/2] Dry run complete — skipped git push to EvenNode.");
      console.info(`Maintenance staging directory ready at: ${opts.stageDir}`);
    } else {
      console.info("\n[2/2] Pushing maintenance page to EvenNode via Git SSH...");
      pushStageToEvenNode(opts.stageDir, opts.remote, opts.branch, meta, true);
    }

    const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(1);
    console.info(`\nDone in ${elapsedSec}s.`);
    return;
  }

  if (!opts.skipChecks) {
    console.info("\n[1/4] Running pre-deploy checks (typecheck + unit tests)...");
    run("pnpm", ["typecheck"]);
    run("pnpm", ["test:unit"]);
  } else {
    console.info("\n[1/4] Skipping pre-deploy checks (--skip-checks).");
  }

  if (!opts.skipBuild) {
    console.info("\n[2/4] Building production bundles for EvenNode unified server...");
    // Clear VITE_API_URL so local .env.local values (e.g. http://localhost:4000)
    // are never baked into production same-origin client bundles.
    const prodBuildEnv = {
      ...process.env,
      NODE_ENV: "production",
      VITE_API_URL: "",
    };

    run("pnpm", ["--filter", "@in-and-out/domain", "build"], { env: prodBuildEnv });
    run("pnpm", ["--filter", "@in-and-out/server", "build"], { env: prodBuildEnv });
    run("pnpm", ["--filter", "@in-and-out/center", "build"], { env: prodBuildEnv });
    run("pnpm", ["--filter", "@in-and-out/worker", "build"], { env: prodBuildEnv });
    run("pnpm", ["--filter", "@in-and-out/admin", "build"], { env: prodBuildEnv });
    run("pnpm", ["--filter", "@in-and-out/web", "build"], { env: prodBuildEnv });
  } else {
    console.info("\n[2/4] Skipping build (--skip-build).");
  }

  console.info("\n[3/4] Assembling standalone EvenNode staging directory...");
  const meta = assembleStage(opts.stageDir, opts.heapMb);

  if (opts.verify) {
    verifyStage(opts.stageDir);
  }

  if (opts.dryRun) {
    console.info("\n[4/4] Dry run complete — skipped git push to EvenNode.");
    console.info(`Staging directory ready at: ${opts.stageDir}`);
    if (!opts.verify) {
      console.info(
        "Tip: run with --dry-run --verify to test `npm install --omit=dev` and ESM imports locally.",
      );
    }
  } else {
    console.info("\n[4/4] Pushing staging bundle to EvenNode via Git SSH...");
    pushStageToEvenNode(opts.stageDir, opts.remote, opts.branch, meta);
  }

  const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(1);
  console.info(`\nDone in ${elapsedSec}s.`);
}

try {
  main();
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`\nDeploy failed: ${message}`);
  process.exit(1);
}
