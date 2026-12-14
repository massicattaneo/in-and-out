import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const envLocalPath = path.join(rootDir, ".env.local");

if (existsSync(envLocalPath)) {
  process.loadEnvFile(envLocalPath);
}

const args = process.argv.slice(2);
const skipCoverage = args.includes("--skip-coverage");
const scannerArgs = args.filter((arg) => arg !== "--skip-coverage");

const sonarHostUrl = process.env.SONAR_HOST_URL || "http://localhost:9000";
const sonarToken = process.env.SONAR_TOKEN;

if (!sonarToken) {
  console.error(
    [
      "Missing SONAR_TOKEN environment variable.",
      "",
      "Setup:",
      "  1. Start local SonarQube:  pnpm sonar:up",
      `  2. Open ${sonarHostUrl} (default login: admin / admin)`,
      "  3. Create a project with key 'in-and-out' and generate a project/user token",
      "  4. Add SONAR_TOKEN=<your-token> to .env.local (or pass SONAR_TOKEN=... pnpm sonar)",
    ].join("\n"),
  );
  process.exit(1);
}

function runPnpm(pnpmArgs, env = process.env) {
  const npmExecPath = process.env.npm_execpath;
  if (npmExecPath && existsSync(npmExecPath)) {
    const isJs = /\.[cm]?js$/i.test(npmExecPath);
    return isJs
      ? spawnSync(process.execPath, [npmExecPath, ...pnpmArgs], {
          cwd: rootDir,
          stdio: "inherit",
          env,
        })
      : spawnSync(npmExecPath, pnpmArgs, { cwd: rootDir, stdio: "inherit", env });
  }
  const opts = { cwd: rootDir, stdio: "inherit", env };
  return spawnSync("pnpm", pnpmArgs, opts); // NOSONAR — fallback when invoked directly via node
}

if (!skipCoverage) {
  console.log("Running test suite with coverage...");
  const coverageResult = runPnpm(["test:coverage"]);

  if (coverageResult.status !== 0) {
    process.exit(coverageResult.status ?? 1);
  }
}

console.log(`Running SonarScanner against ${sonarHostUrl}...`);
const scanResult = runPnpm(
  ["exec", "sonar-scanner-npm", `-Dsonar.host.url=${sonarHostUrl}`, ...scannerArgs],
  {
    ...process.env,
    SONAR_HOST_URL: sonarHostUrl,
    SONAR_TOKEN: sonarToken,
  },
);

process.exit(scanResult.status ?? 1);
