import fs from "node:fs";
import { monitorEventLoopDelay } from "node:perf_hooks";
import process from "node:process";
import { clearInterval, setInterval } from "node:timers";

const telemetryFile = process.env.PERF_AUDIT_TELEMETRY_FILE;
const isTargetServer = process.argv.some((arg) => arg.endsWith("unified.js"));

if (telemetryFile && isTargetServer) {
  const intervalMs = Math.max(100, Number(process.env.PERF_AUDIT_INTERVAL_MS ?? "500") || 500);
  const eld = monitorEventLoopDelay({ resolution: 20 });
  eld.enable();

  let lastCpu = process.cpuUsage();
  let lastHr = process.hrtime.bigint();

  const toMb = (bytes) => Number((bytes / (1024 * 1024)).toFixed(2));
  const nsToMs = (ns) => Number((ns / 1e6).toFixed(2));

  const emitSample = () => {
    const nowHr = process.hrtime.bigint();
    const elapsedUs = Math.max(1, Number(nowHr - lastHr) / 1000);
    const cpuDelta = process.cpuUsage(lastCpu);
    lastCpu = process.cpuUsage();
    lastHr = nowHr;

    const mem = process.memoryUsage();
    const cpuUserPct = Number(((cpuDelta.user / elapsedUs) * 100).toFixed(2));
    const cpuSystemPct = Number(((cpuDelta.system / elapsedUs) * 100).toFixed(2));
    const cpuTotalPct = Number((cpuUserPct + cpuSystemPct).toFixed(2));

    const sample = {
      ts: Date.now(),
      pid: process.pid,
      cpuUserPct,
      cpuSystemPct,
      cpuTotalPct,
      rssMb: toMb(mem.rss),
      heapUsedMb: toMb(mem.heapUsed),
      heapTotalMb: toMb(mem.heapTotal),
      externalMb: toMb(mem.external),
      arrayBuffersMb: toMb(mem.arrayBuffers),
      elP50Ms: nsToMs(eld.percentile(50)),
      elP95Ms: nsToMs(eld.percentile(95)),
      elP99Ms: nsToMs(eld.percentile(99)),
      elMaxMs: nsToMs(eld.max),
    };

    eld.reset();

    try {
      fs.appendFileSync(telemetryFile, `${JSON.stringify(sample)}\n`);
    } catch {
      // Ignore write failures if the parent cleaned up during shutdown.
    }
  };

  emitSample();
  const timer = setInterval(emitSample, intervalMs);
  timer.unref();

  const stopTimer = () => {
    clearInterval(timer);
  };
  process.once("SIGINT", stopTimer);
  process.once("SIGTERM", stopTimer);
}
