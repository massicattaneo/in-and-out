function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function statsFor(values) {
  const valid = values.filter((v) => typeof v === "number" && Number.isFinite(v));
  if (valid.length === 0) return null;
  const sum = valid.reduce((a, b) => a + b, 0);
  return {
    min: Number(Math.min(...valid).toFixed(2)),
    avg: Number((sum / valid.length).toFixed(2)),
    max: Number(Math.max(...valid).toFixed(2)),
    last: Number(valid[valid.length - 1].toFixed(2)),
    first: Number(valid[0].toFixed(2)),
  };
}

function fmt(val, suffix = "") {
  return val === null || val === undefined ? "—" : `${val}${suffix}`;
}

function buildLineChartSvg({
  title,
  unit,
  samples,
  phases,
  series,
  thresholds = [],
  minYMax = 1,
  height = 240,
  width = 880,
}) {
  const pad = { top: 24, right: 20, bottom: 34, left: 56 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  if (samples.length === 0) {
    return `<div class="chart-card"><h3>${escapeHtml(title)}</h3><p class="muted">No samples collected.</p></div>`;
  }

  const t0 = samples[0].ts;
  const tMax = Math.max(t0 + 1000, samples[samples.length - 1].ts);
  const xFor = (ts) => pad.left + ((ts - t0) / (tMax - t0)) * plotW;

  const allValues = [];
  for (const s of series) {
    for (const row of samples) {
      const v = row[s.key];
      if (typeof v === "number" && Number.isFinite(v)) allValues.push(v);
    }
  }

  if (allValues.length === 0) {
    return `<div class="chart-card"><h3>${escapeHtml(title)}</h3><p class="muted">Not available in ${escapeHtml(unit)} (only collected in standalone mode).</p></div>`;
  }

  const maxRaw = Math.max(...allValues, minYMax);
  const yMax = Math.ceil(maxRaw * 1.12);
  const yFor = (val) => pad.top + plotH - (val / yMax) * plotH;

  const phaseRects = phases
    .map((p, idx) => {
      const x1 = Math.max(pad.left, xFor(p.startTs));
      const x2 = Math.min(pad.left + plotW, xFor(p.endTs));
      const w = Math.max(0, x2 - x1);
      if (w <= 0) return "";
      const fill =
        p.id === "idle" || p.id === "cooldown"
          ? "rgba(148,163,184,0.10)"
          : idx % 2 === 0
            ? "rgba(56,189,248,0.08)"
            : "rgba(167,139,250,0.08)";
      const label =
        w > 42
          ? `<text x="${x1 + 6}" y="${pad.top + 13}" class="phase-label">${escapeHtml(p.label)}</text>`
          : "";
      return `<rect x="${x1.toFixed(1)}" y="${pad.top}" width="${w.toFixed(1)}" height="${plotH}" fill="${fill}" />${label}`;
    })
    .join("");

  const yTicks = 4;
  const gridLines = Array.from({ length: yTicks + 1 }, (_, i) => {
    const val = (yMax / yTicks) * i;
    const y = yFor(val);
    return `
      <line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${pad.left + plotW}" y2="${y.toFixed(1)}" class="grid-line" />
      <text x="${pad.left - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" class="axis-label">${val.toFixed(val >= 10 ? 0 : 1)}</text>
    `;
  }).join("");

  const thresholdLines = thresholds
    .filter((t) => typeof t.value === "number" && t.value <= yMax)
    .map((t) => {
      const y = yFor(t.value);
      return `
        <line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${pad.left + plotW}" y2="${y.toFixed(1)}" stroke="${t.color}" stroke-width="1.5" stroke-dasharray="${t.dash ?? "6 4"}" />
        <text x="${pad.left + plotW - 4}" y="${(y - 5).toFixed(1)}" text-anchor="end" fill="${t.color}" class="threshold-label">${escapeHtml(t.label)}</text>
      `;
    })
    .join("");

  const totalSec = Math.round((tMax - t0) / 1000);
  const xTickCount = Math.min(8, Math.max(2, totalSec));
  const xGrid = Array.from({ length: xTickCount + 1 }, (_, i) => {
    const frac = i / xTickCount;
    const x = pad.left + frac * plotW;
    const secLabel = `${Math.round((frac * (tMax - t0)) / 1000)}s`;
    return `<text x="${x.toFixed(1)}" y="${height - 10}" text-anchor="middle" class="axis-label">${secLabel}</text>`;
  }).join("");

  const paths = series
    .map((s) => {
      const pts = [];
      for (const row of samples) {
        const v = row[s.key];
        if (typeof v === "number" && Number.isFinite(v)) {
          pts.push(`${xFor(row.ts).toFixed(1)},${yFor(v).toFixed(1)}`);
        }
      }
      if (pts.length === 0) return "";
      return `<polyline fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" points="${pts.join(" ")}" />`;
    })
    .join("");

  const legend = series
    .filter((s) => samples.some((r) => typeof r[s.key] === "number"))
    .map(
      (s) =>
        `<span class="legend-item"><span class="swatch" style="background:${s.color}"></span>${escapeHtml(s.label)}</span>`,
    )
    .join("");

  return `
    <div class="chart-card">
      <div class="chart-header">
        <h3>${escapeHtml(title)} <span class="unit">(${escapeHtml(unit)})</span></h3>
        <div class="legend">${legend}</div>
      </div>
      <svg viewBox="0 0 ${width} ${height}" class="chart-svg" role="img" aria-label="${escapeHtml(title)}">
        ${phaseRects}
        ${gridLines}
        ${thresholdLines}
        ${xGrid}
        ${paths}
      </svg>
    </div>
  `;
}

function enrichRampSteps(rampSteps, samples, profile) {
  if (!Array.isArray(rampSteps) || rampSteps.length === 0) return [];
  const cpuBudget = profile.vcpuBudget * 100;
  const ramWarn = profile.ramMb * 0.85;

  return rampSteps.map((step) => {
    const stepSamples = samples.filter((s) => s.ts >= step.startTs && s.ts <= step.endTs);
    const cpuStats = statsFor(stepSamples.map((s) => s.cpuTotalPct ?? s.osCpuPct));
    const rssStats = statsFor(stepSamples.map((s) => s.rssMb ?? s.osRssMb));
    const elStats = statsFor(stepSamples.map((s) => s.elP99Ms));

    const hasErrors = step.statusCounts["5xx"] > 0 || step.statusCounts.error > 0;
    const highLat = step.latencyMs.p95 > 500 || step.latencyMs.p99 > 1000;
    const highRam = rssStats !== null && rssStats.max >= ramWarn;
    const cpuSat =
      (cpuStats !== null && cpuStats.max > cpuBudget) || (elStats !== null && elStats.max > 100);

    let stepStatus = { label: "OK", cls: "ok" };
    if (hasErrors || highLat || highRam) {
      stepStatus = { label: "DEGRADED", cls: "err" };
    } else if (cpuSat) {
      stepStatus = { label: "CPU SAT", cls: "warn" };
    }

    return {
      ...step,
      peakCpu: cpuStats?.max ?? null,
      avgCpu: cpuStats?.avg ?? null,
      peakRss: rssStats?.max ?? null,
      peakElP99: elStats?.max ?? null,
      stepStatus,
    };
  });
}

function buildRampChartSvg(enrichedSteps, height = 240, width = 880) {
  if (enrichedSteps.length === 0) return "";
  const pad = { top: 28, right: 64, bottom: 38, left: 60 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const maxRps = Math.max(...enrichedSteps.map((s) => s.rps), 10);
  const yMaxRps = Math.ceil(maxRps * 1.15);
  const maxLat = Math.max(...enrichedSteps.map((s) => s.latencyMs.p99), 50);
  const yMaxLat = Math.ceil(maxLat * 1.15);

  const slotW = plotW / enrichedSteps.length;
  const xCenter = (idx) => pad.left + slotW * (idx + 0.5);
  const yForRps = (val) => pad.top + plotH - (val / yMaxRps) * plotH;
  const yForLat = (val) => pad.top + plotH - (val / yMaxLat) * plotH;

  const yTicks = 4;
  const gridLines = Array.from({ length: yTicks + 1 }, (_, i) => {
    const frac = i / yTicks;
    const y = pad.top + plotH - frac * plotH;
    const rpsVal = Math.round(yMaxRps * frac);
    const latVal = Math.round(yMaxLat * frac);
    return `
      <line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${pad.left + plotW}" y2="${y.toFixed(1)}" class="grid-line" />
      <text x="${pad.left - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" class="axis-label" fill="#38bdf8">${rpsVal}</text>
      <text x="${pad.left + plotW + 8}" y="${(y + 4).toFixed(1)}" text-anchor="start" class="axis-label" fill="#fb7185">${latVal}ms</text>
    `;
  }).join("");

  const barW = Math.min(54, slotW * 0.45);
  const bars = enrichedSteps
    .map((s, idx) => {
      const x = xCenter(idx) - barW / 2;
      const y = yForRps(s.rps);
      const h = pad.top + plotH - y;
      return `
        <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(1, h).toFixed(1)}" rx="4" fill="rgba(56,189,248,0.28)" stroke="#38bdf8" stroke-width="1.5" />
        <text x="${xCenter(idx).toFixed(1)}" y="${height - 12}" text-anchor="middle" class="axis-label">${s.concurrency} conc</text>
      `;
    })
    .join("");

  const p95Pts = enrichedSteps
    .map((s, idx) => `${xCenter(idx).toFixed(1)},${yForLat(s.latencyMs.p95).toFixed(1)}`)
    .join(" ");
  const p99Pts = enrichedSteps
    .map((s, idx) => `${xCenter(idx).toFixed(1)},${yForLat(s.latencyMs.p99).toFixed(1)}`)
    .join(" ");

  const dots = enrichedSteps
    .map(
      (s, idx) => `
      <circle cx="${xCenter(idx).toFixed(1)}" cy="${yForLat(s.latencyMs.p95).toFixed(1)}" r="4" fill="#fbbf24" />
      <circle cx="${xCenter(idx).toFixed(1)}" cy="${yForLat(s.latencyMs.p99).toFixed(1)}" r="4" fill="#fb7185" />
    `,
    )
    .join("");

  return `
    <div class="chart-card">
      <div class="chart-header">
        <h3>Concurrency Ramp: Throughput vs Latency <span class="unit">(req/s & ms)</span></h3>
        <div class="legend">
          <span class="legend-item"><span class="swatch" style="background:#38bdf8"></span>Throughput (req/s)</span>
          <span class="legend-item"><span class="swatch" style="background:#fbbf24"></span>Latency p95 (ms)</span>
          <span class="legend-item"><span class="swatch" style="background:#fb7185"></span>Latency p99 (ms)</span>
        </div>
      </div>
      <svg viewBox="0 0 ${width} ${height}" class="chart-svg" role="img" aria-label="Concurrency Ramp: Throughput vs Latency">
        ${gridLines}
        ${bars}
        <polyline fill="none" stroke="#fbbf24" stroke-width="2.2" points="${p95Pts}" />
        <polyline fill="none" stroke="#fb7185" stroke-width="2.2" points="${p99Pts}" />
        ${dots}
      </svg>
    </div>
  `;
}

function buildEvenNodeAssessment(data, summaries, enrichedRamp) {
  const profile = data.targetProfile ?? {
    name: "EvenNode",
    ramMb: 768,
    maxProcesses: 10,
    storageGb: 4,
    heapLimitMb: null,
    vcpuBudget: 1,
  };

  const notes = [];
  let riskScore = 0;

  const peakRss = summaries.rss?.max ?? null;
  const ramPct = peakRss !== null ? Number(((peakRss / profile.ramMb) * 100).toFixed(1)) : null;
  if (ramPct !== null) {
    const headroom = Number((profile.ramMb - peakRss).toFixed(1));
    if (ramPct >= 85) {
      riskScore += 2;
      notes.push({
        level: "warn",
        text: `RAM risk on EvenNode (${profile.ramMb} MB): peak RSS reached ${peakRss} MB (${ramPct}% of limit, only ${headroom} MB headroom). High risk of OOM restart under concurrent traffic.`,
      });
    } else if (ramPct >= 65) {
      riskScore += 1;
      notes.push({
        level: "warn",
        text: `RAM is tight for EvenNode (${profile.ramMb} MB): peak RSS reached ${peakRss} MB (${ramPct}% of limit, ${headroom} MB headroom). Keep --max-old-space-size=${profile.heapLimitMb ?? 512} in production.`,
      });
    } else {
      notes.push({
        level: "ok",
        text: `RAM fits comfortably inside EvenNode ${profile.ramMb} MB limit: peak RSS ${peakRss} MB (${ramPct}%, ${headroom} MB headroom).`,
      });
    }
  }

  const peakCpu = summaries.nodeCpu?.max ?? summaries.osCpu?.max ?? null;
  const cpuBudgetPct = profile.vcpuBudget * 100;
  if (peakCpu !== null) {
    if (peakCpu > cpuBudgetPct) {
      riskScore += 1;
      notes.push({
        level: "warn",
        text: `CPU exceeded ${profile.vcpuBudget} vCPU (${cpuBudgetPct}%): peaked at ${peakCpu}% on this ${data.host.cpus}-core Mac. On EvenNode, heavy SSR routes will saturate CPU and increase tail latency.`,
      });
    } else {
      notes.push({
        level: "ok",
        text: `Peak CPU (${peakCpu}%) stayed within ${profile.vcpuBudget} vCPU budget (${cpuBudgetPct}%).`,
      });
    }
  }

  if (data.processTree) {
    const { count, names } = data.processTree;
    if (count > profile.maxProcesses) {
      riskScore += 2;
      notes.push({
        level: "warn",
        text: `Process limit exceeded: observed ${count} / ${profile.maxProcesses} processes (${names.join(", ")}).`,
      });
    } else {
      notes.push({
        level: "ok",
        text: `Process count within EvenNode limit: ${count} / ${profile.maxProcesses} (${names.join(" -> ")}). Note: launching via "pnpm start" adds wrapper processes; running node/tsx directly saves RAM and process slots.`,
      });
    }
  }

  const total5xx = data.routeResults.reduce((acc, r) => acc + r.statusCounts["5xx"], 0);
  const totalErrors = data.routeResults.reduce((acc, r) => acc + r.statusCounts.error, 0);
  if (total5xx > 0 || totalErrors > 0) {
    riskScore += 2;
    notes.push({
      level: "warn",
      text: `Detected ${total5xx} HTTP 5xx responses and ${totalErrors} network/timeout errors during load.`,
    });
  } else {
    notes.push({
      level: "ok",
      text: "Zero HTTP 5xx or connection errors across all load phases.",
    });
  }

  if (summaries.elP99 && summaries.elP99.max > 100) {
    riskScore += 1;
    notes.push({
      level: "warn",
      text: `Event loop p99 delay peaked at ${summaries.elP99.max} ms (>100 ms indicates synchronous SSR/CPU work blocking concurrent requests).`,
    });
  } else if (summaries.elP99) {
    notes.push({
      level: "ok",
      text: `Event loop stayed responsive (peak p99 delay: ${summaries.elP99.max} ms).`,
    });
  }

  const idlePhase = data.phases.find((p) => p.id === "idle");
  const cooldownPhase = data.phases.find((p) => p.id === "cooldown");
  if (idlePhase && cooldownPhase) {
    const memKey = summaries.heapUsed ? "heapUsedMb" : "osRssMb";
    const idleMem = statsFor(
      data.samples
        .filter((s) => s.ts >= idlePhase.startTs && s.ts <= idlePhase.endTs)
        .map((s) => s[memKey]),
    );
    const coolMem = statsFor(
      data.samples
        .filter((s) => s.ts >= cooldownPhase.startTs && s.ts <= cooldownPhase.endTs)
        .map((s) => s[memKey]),
    );
    if (idleMem && coolMem) {
      const deltaMb = Number((coolMem.last - idleMem.avg).toFixed(2));
      const label = memKey === "heapUsedMb" ? "V8 Heap Used" : "OS RSS";
      notes.push({
        level: deltaMb > 50 ? "warn" : "info",
        text: `${label} changed by ${deltaMb >= 0 ? "+" : ""}${deltaMb} MB between idle (${idleMem.avg} MB) and post-load cooldown (${coolMem.last} MB).`,
      });
    }
  }

  if (enrichedRamp.length > 0) {
    const firstDegraded = enrichedRamp.find((s) => s.stepStatus.cls === "err");
    const firstSat = enrichedRamp.find((s) => s.stepStatus.cls !== "ok");
    const lastOk = [...enrichedRamp].reverse().find((s) => s.stepStatus.cls === "ok");

    if (firstDegraded) {
      notes.push({
        level: "warn",
        text: `Ramp breaking point at ${firstDegraded.concurrency} concurrent workers (p95 ${firstDegraded.latencyMs.p95} ms, p99 ${firstDegraded.latencyMs.p99} ms, 5xx/err ${firstDegraded.statusCounts["5xx"] + firstDegraded.statusCounts.error}).${lastOk ? ` Clean headroom up to ${lastOk.concurrency} concurrent.` : ""}`,
      });
    } else if (firstSat) {
      notes.push({
        level: "info",
        text: `Ramp stayed error-free up to ${enrichedRamp[enrichedRamp.length - 1].concurrency} concurrent workers; EvenNode ${profile.vcpuBudget}-vCPU saturation started at ${firstSat.concurrency} concurrent (peak CPU ${firstSat.peakCpu ?? "—"}%, EL p99 ${firstSat.peakElP99 ?? "—"} ms).`,
      });
    } else {
      notes.push({
        level: "ok",
        text: `All ramp steps up to ${enrichedRamp[enrichedRamp.length - 1].concurrency} concurrent workers stayed healthy within EvenNode limits.`,
      });
    }
  }

  const verdict =
    riskScore >= 3
      ? { label: "AT RISK", cls: "err" }
      : riskScore >= 1
        ? { label: "TIGHT / WATCH", cls: "warn" }
        : { label: "READY", cls: "ok" };

  return { profile, ramPct, notes, verdict };
}

export function renderHtmlReport(data) {
  const summaries = {
    nodeCpu: statsFor(data.samples.map((s) => s.cpuTotalPct)),
    osCpu: statsFor(data.samples.map((s) => s.osCpuPct)),
    rss: statsFor(data.samples.map((s) => s.rssMb ?? s.osRssMb)),
    heapUsed: statsFor(data.samples.map((s) => s.heapUsedMb)),
    elP95: statsFor(data.samples.map((s) => s.elP95Ms)),
    elP99: statsFor(data.samples.map((s) => s.elP99Ms)),
  };

  const profileInput = data.targetProfile ?? {
    name: "EvenNode",
    ramMb: 768,
    maxProcesses: 10,
    storageGb: 4,
    heapLimitMb: null,
    vcpuBudget: 1,
  };
  const enrichedRamp = enrichRampSteps(data.rampSteps ?? [], data.samples, profileInput);
  const { profile, ramPct, notes, verdict } = buildEvenNodeAssessment(
    data,
    summaries,
    enrichedRamp,
  );
  const isRamp = enrichedRamp.length > 0;
  const primaryCpu = summaries.nodeCpu ?? summaries.osCpu;
  const totalRequests = data.routeResults.reduce((acc, r) => acc + r.totalRequests, 0);
  const totalDuration = data.routeResults.reduce((acc, r) => acc + r.durationSec, 0);
  const overallRps = totalDuration > 0 ? Number((totalRequests / totalDuration).toFixed(1)) : 0;

  const loadRowsHtml = isRamp
    ? enrichedRamp
        .map(
          (r) => `
      <tr>
        <td class="mono"><strong>${r.concurrency} concurrent</strong></td>
        <td class="num">${r.totalRequests}</td>
        <td class="num"><strong>${r.rps}</strong></td>
        <td class="num">${r.latencyMs.avg} ms</td>
        <td class="num">${r.latencyMs.p50} ms</td>
        <td class="num">${r.latencyMs.p95} ms</td>
        <td class="num">${r.latencyMs.p99} ms</td>
        <td class="num">${fmt(r.peakCpu, "%")}</td>
        <td class="num">${fmt(r.peakRss, " MB")}</td>
        <td class="num">${fmt(r.peakElP99, " ms")}</td>
        <td><span class="badge ${r.stepStatus.cls}">${escapeHtml(r.stepStatus.label)}</span></td>
      </tr>`,
        )
        .join("")
    : data.routeResults
        .map(
          (r) => `
      <tr>
        <td class="mono">${escapeHtml(r.route)}</td>
        <td class="num">${r.totalRequests}</td>
        <td class="num"><strong>${r.rps}</strong></td>
        <td class="num">${r.latencyMs.avg} ms</td>
        <td class="num">${r.latencyMs.p50} ms</td>
        <td class="num">${r.latencyMs.p95} ms</td>
        <td class="num">${r.latencyMs.p99} ms</td>
        <td class="num">${r.latencyMs.max} ms</td>
        <td class="mono statuses">
          <span class="badge ok">2xx:${r.statusCounts["2xx"]}</span>
          ${r.statusCounts["3xx"] ? `<span class="badge info">3xx:${r.statusCounts["3xx"]}</span>` : ""}
          ${r.statusCounts["4xx"] ? `<span class="badge warn">4xx:${r.statusCounts["4xx"]}</span>` : ""}
          ${r.statusCounts["5xx"] ? `<span class="badge err">5xx:${r.statusCounts["5xx"]}</span>` : ""}
          ${r.statusCounts.error ? `<span class="badge err">err:${r.statusCounts.error}</span>` : ""}
        </td>
      </tr>`,
        )
        .join("");

  const rampChart = isRamp ? buildRampChartSvg(enrichedRamp) : "";

  const sampleT0 = data.samples[0]?.ts ?? Date.now();
  const sampleRows = data.samples
    .map(
      (s) => `
      <tr>
        <td class="num">${((s.ts - sampleT0) / 1000).toFixed(1)}s</td>
        <td class="num">${fmt(s.cpuTotalPct, "%")}</td>
        <td class="num">${fmt(s.osCpuPct, "%")}</td>
        <td class="num">${fmt(s.rssMb ?? s.osRssMb, " MB")}</td>
        <td class="num">${fmt(s.heapUsedMb, " MB")}</td>
        <td class="num">${fmt(s.heapTotalMb, " MB")}</td>
        <td class="num">${fmt(s.elP95Ms, " ms")}</td>
        <td class="num">${fmt(s.elP99Ms, " ms")}</td>
      </tr>`,
    )
    .join("");

  const cpuChart = buildLineChartSvg({
    title: "CPU Usage Over Time",
    unit: "%",
    samples: data.samples,
    phases: data.phases,
    minYMax: profile.vcpuBudget * 100,
    thresholds: [
      {
        value: profile.vcpuBudget * 100,
        label: `EvenNode ${profile.vcpuBudget} vCPU (${profile.vcpuBudget * 100}%)`,
        color: "#f59e0b",
      },
    ],
    series: [
      { key: "cpuTotalPct", label: "Node CPU (user+sys)", color: "#38bdf8" },
      { key: "cpuUserPct", label: "Node CPU (user)", color: "#818cf8" },
      { key: "osCpuPct", label: "OS ps %CPU", color: "#fbbf24" },
    ],
  });

  const warnRamMb = Math.round(profile.ramMb * 0.8);
  const memoryChart = buildLineChartSvg({
    title: `Memory Usage vs EvenNode ${profile.ramMb} MB Limit`,
    unit: "MB",
    samples: data.samples,
    phases: data.phases,
    minYMax: profile.ramMb,
    thresholds: [
      {
        value: warnRamMb,
        label: `80% Warning (${warnRamMb} MB)`,
        color: "#f59e0b",
      },
      {
        value: profile.ramMb,
        label: `EvenNode RAM Limit (${profile.ramMb} MB)`,
        color: "#ef4444",
        dash: "4 3",
      },
    ],
    series: [
      { key: "osRssMb", label: "OS RSS (ps)", color: "#fbbf24" },
      { key: "rssMb", label: "Node RSS", color: "#f472b6" },
      { key: "heapTotalMb", label: "V8 Heap Total", color: "#a78bfa" },
      { key: "heapUsedMb", label: "V8 Heap Used", color: "#34d399" },
    ],
  });

  const eventLoopChart = buildLineChartSvg({
    title: "Event Loop Delay Over Time",
    unit: "ms",
    samples: data.samples,
    phases: data.phases,
    thresholds: [{ value: 100, label: "100 ms blocking threshold", color: "#f59e0b" }],
    series: [
      { key: "elP50Ms", label: "p50", color: "#34d399" },
      { key: "elP95Ms", label: "p95", color: "#38bdf8" },
      { key: "elP99Ms", label: "p99", color: "#fb7185" },
    ],
  });

  const heapCapLabel = profile.heapLimitMb ? `${profile.heapLimitMb} MB` : "Uncapped";
  const ramHeadroom =
    summaries.rss !== null ? Number((profile.ramMb - summaries.rss.max).toFixed(1)) : null;

  const centerLoad = data.centerLoad ?? null;
  if (centerLoad) {
    const centerErrors =
      (centerLoad.statusCounts["5xx"] ?? 0) + (centerLoad.statusCounts.error ?? 0);
    const center4xx = centerLoad.statusCounts["4xx"] ?? 0;
    const centerLevel = centerErrors > 0 || center4xx > 0 ? "warn" : "ok";
    notes.push({
      level: centerLevel,
      text: `Concurrent Center App (${centerLoad.centers} centers, ~${centerLoad.thinkMs}ms think, ${centerLoad.authMode}): ${centerLoad.totalRequests} req (${centerLoad.rps} req/s), avg ${centerLoad.latencyMs.avg} ms, p95 ${centerLoad.latencyMs.p95} ms, 2xx=${centerLoad.statusCounts["2xx"]} 4xx=${center4xx} 5xx=${centerLoad.statusCounts["5xx"]} err=${centerLoad.statusCounts.error}.`,
    });
  }

  const centerSpecItem = centerLoad
    ? `<span>· Center App: <strong>${centerLoad.centers} centers (~${centerLoad.thinkMs}ms think · ${escapeHtml(centerLoad.authMode)})</strong></span>`
    : "";

  const centerSectionHtml = centerLoad
    ? `
    <h2>Concurrent Center App Load (${centerLoad.centers} centers · ${escapeHtml(centerLoad.centerIds.join(", "))} · ~${centerLoad.thinkMs}ms think · ${escapeHtml(centerLoad.authMode)})</h2>
    <div class="panel" style="overflow-x:auto">
      <div class="meta" style="margin-bottom:10px">
        Duration: <strong>${centerLoad.durationSec}s</strong> ·
        Total: <strong>${centerLoad.totalRequests} req</strong> (${centerLoad.rps} req/s) ·
        Avg: <strong>${centerLoad.latencyMs.avg} ms</strong> ·
        p50: <strong>${centerLoad.latencyMs.p50} ms</strong> ·
        p95: <strong>${centerLoad.latencyMs.p95} ms</strong> ·
        p99: <strong>${centerLoad.latencyMs.p99} ms</strong> ·
        Date: <span class="mono">${escapeHtml(centerLoad.dateIso)}</span>
      </div>
      <table>
        <thead>
          <tr>
            <th>Endpoint</th>
            <th class="num">Requests</th>
            <th class="num">Req/s</th>
            <th class="num">Avg</th>
            <th class="num">p50</th>
            <th class="num">p95</th>
            <th class="num">p99</th>
            <th class="num">Max</th>
            <th>Statuses</th>
          </tr>
        </thead>
        <tbody>
          ${(centerLoad.endpoints ?? [])
            .map(
              (ep) => `
          <tr>
            <td class="mono">${escapeHtml(ep.name)}</td>
            <td class="num">${ep.totalRequests}</td>
            <td class="num">${ep.rps}</td>
            <td class="num">${ep.latencyMs.avg} ms</td>
            <td class="num">${ep.latencyMs.p50} ms</td>
            <td class="num">${ep.latencyMs.p95} ms</td>
            <td class="num">${ep.latencyMs.p99} ms</td>
            <td class="num">${ep.latencyMs.max} ms</td>
            <td class="statuses">
              ${ep.statusCounts["2xx"] ? `<span class="badge ok">2xx:${ep.statusCounts["2xx"]}</span>` : ""}
              ${ep.statusCounts["3xx"] ? `<span class="badge info">3xx:${ep.statusCounts["3xx"]}</span>` : ""}
              ${ep.statusCounts["4xx"] ? `<span class="badge warn">4xx:${ep.statusCounts["4xx"]}</span>` : ""}
              ${ep.statusCounts["5xx"] ? `<span class="badge err">5xx:${ep.statusCounts["5xx"]}</span>` : ""}
              ${ep.statusCounts.error ? `<span class="badge err">err:${ep.statusCounts.error}</span>` : ""}
            </td>
          </tr>`,
            )
            .join("")}
        </tbody>
      </table>
    </div>`
    : "";

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>EvenNode Performance Audit — ${escapeHtml(data.generatedAtIso)}</title>
  <style>
    :root {
      color-scheme: dark;
      --bg: #0b1120;
      --card: #111827;
      --border: #1f2937;
      --text: #e5e7eb;
      --muted: #94a3b8;
      --accent: #38bdf8;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 28px 20px 56px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.5;
    }
    .container { max-width: 1120px; margin: 0 auto; }
    header { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 16px; margin-bottom: 18px; }
    h1 { margin: 0 0 6px; font-size: 1.65rem; display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
    h2 { margin: 28px 0 12px; font-size: 1.15rem; }
    h3 { margin: 0; font-size: 1rem; }
    .meta { color: var(--muted); font-size: 0.875rem; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    .spec-strip {
      display: flex;
      flex-wrap: wrap;
      gap: 10px 18px;
      background: rgba(56, 189, 248, 0.08);
      border: 1px solid rgba(56, 189, 248, 0.25);
      border-radius: 10px;
      padding: 11px 16px;
      margin-bottom: 18px;
      font-size: 0.87rem;
    }
    .kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 12px; margin-bottom: 18px; }
    .kpi, .chart-card, .panel {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 14px 16px;
    }
    .kpi-label { color: var(--muted); font-size: 0.78rem; text-transform: uppercase; letter-spacing: 0.04em; }
    .kpi-val { font-size: 1.38rem; font-weight: 700; margin-top: 4px; }
    .kpi-sub { color: var(--muted); font-size: 0.8rem; margin-top: 2px; }
    .findings { display: flex; flex-direction: column; gap: 8px; margin-bottom: 20px; }
    .finding { padding: 10px 14px; border-radius: 8px; border: 1px solid var(--border); font-size: 0.9rem; }
    .finding.ok { background: rgba(16, 185, 129, 0.10); border-color: rgba(16, 185, 129, 0.35); }
    .finding.warn { background: rgba(245, 158, 11, 0.12); border-color: rgba(245, 158, 11, 0.40); }
    .finding.info { background: rgba(56, 189, 248, 0.10); border-color: rgba(56, 189, 248, 0.35); }
    .charts { display: flex; flex-direction: column; gap: 16px; }
    .chart-header { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 10px; margin-bottom: 8px; }
    .unit { color: var(--muted); font-weight: 400; font-size: 0.88rem; }
    .legend { display: flex; flex-wrap: wrap; gap: 12px; font-size: 0.8rem; color: var(--muted); }
    .legend-item { display: inline-flex; align-items: center; gap: 6px; }
    .swatch { width: 10px; height: 10px; border-radius: 2px; display: inline-block; }
    .chart-svg { width: 100%; height: auto; display: block; }
    .grid-line { stroke: rgba(148, 163, 184, 0.16); stroke-width: 1; }
    .axis-label { fill: #94a3b8; font-size: 11px; }
    .phase-label { fill: #cbd5e1; font-size: 10px; font-weight: 600; }
    .threshold-label { font-size: 10px; font-weight: 600; }
    table { width: 100%; border-collapse: collapse; font-size: 0.88rem; }
    th, td { padding: 9px 10px; border-bottom: 1px solid var(--border); text-align: left; }
    th { color: var(--muted); font-weight: 600; font-size: 0.78rem; text-transform: uppercase; }
    .num { text-align: right; font-variant-numeric: tabular-nums; }
    .statuses { display: flex; flex-wrap: wrap; gap: 4px; }
    .badge { padding: 2px 6px; border-radius: 4px; font-size: 0.75rem; font-weight: 600; }
    .badge.ok { background: rgba(16, 185, 129, 0.18); color: #6ee7b7; }
    .badge.info { background: rgba(56, 189, 248, 0.16); color: #7dd3fc; }
    .badge.warn { background: rgba(245, 158, 11, 0.20); color: #fcd34d; }
    .badge.err { background: rgba(239, 68, 68, 0.22); color: #fca5a5; }
    details { margin-top: 22px; }
    summary { cursor: pointer; color: var(--accent); font-weight: 600; }
    .muted { color: var(--muted); }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <div>
        <h1>
          EvenNode Performance Audit
          <span class="badge ${verdict.cls}">${escapeHtml(verdict.label)}</span>
        </h1>
        <div class="meta">
          Target: <span class="mono">${escapeHtml(data.baseUrl)}</span> · Mode: <strong>${escapeHtml(data.mode)}</strong> · PID: <span class="mono">${escapeHtml(data.targetPid ?? "unknown")}</span>
        </div>
      </div>
      <div class="meta">
        <div>${escapeHtml(data.generatedAtIso)}</div>
        <div>Measured on ${escapeHtml(data.host.platform)} · Node ${escapeHtml(data.host.nodeVersion)} · ${data.host.cpus} host vCPU · ${data.host.totalMemMb} MB host RAM</div>
      </div>
    </header>

    <div class="spec-strip">
      <span><strong>EvenNode Plan Limits:</strong> ${profile.ramMb} MB RAM</span>
      <span>· ${profile.maxProcesses} processes</span>
      <span>· ${profile.storageGb} GB storage (dist build: ${fmt(data.distSizeMb, " MB")})</span>
      <span>· V8 Heap Cap: <strong>${escapeHtml(heapCapLabel)}</strong></span>
      <span>· CPU Reference: <strong>${profile.vcpuBudget} vCPU (${profile.vcpuBudget * 100}%)</strong></span>
      ${centerSpecItem}
    </div>

    <section class="kpis">
      <div class="kpi">
        <div class="kpi-label">Peak RSS vs ${profile.ramMb} MB</div>
        <div class="kpi-val">${summaries.rss ? `${summaries.rss.max} MB (${ramPct}%)` : "—"}</div>
        <div class="kpi-sub">${ramHeadroom !== null ? `${ramHeadroom} MB headroom · Avg ${summaries.rss.avg} MB` : "Resident memory"}</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">Peak Heap vs ${escapeHtml(heapCapLabel)}</div>
        <div class="kpi-val">${summaries.heapUsed ? `${summaries.heapUsed.max} MB` : "—"}</div>
        <div class="kpi-sub">${summaries.heapUsed && profile.heapLimitMb ? `${((summaries.heapUsed.max / profile.heapLimitMb) * 100).toFixed(1)}% of --max-old-space-size` : "V8 heap used"}</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">Peak / Avg CPU</div>
        <div class="kpi-val">${primaryCpu ? `${primaryCpu.max}% / ${primaryCpu.avg}%` : "—"}</div>
        <div class="kpi-sub">${summaries.osCpu ? `OS ps peak ${summaries.osCpu.max}% · ref ${profile.vcpuBudget} vCPU` : "Process CPU"}</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">Processes vs ${profile.maxProcesses} Max</div>
        <div class="kpi-val">${data.processTree ? `${data.processTree.count} / ${profile.maxProcesses}` : "—"}</div>
        <div class="kpi-sub">${data.processTree ? escapeHtml(data.processTree.names.join(" + ")) : "Process tree"}</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">Event Loop p99 · RPS</div>
        <div class="kpi-val">${summaries.elP99 ? `${summaries.elP99.max} ms` : `${overallRps} req/s`}</div>
        <div class="kpi-sub">${overallRps} req/s (${totalRequests} req · ${isRamp ? `ramp ${data.config.rampSteps.join("→")}` : `${data.config.concurrency} conc.`})</div>
      </div>
    </section>

    <section class="findings">
      ${notes.map((n) => `<div class="finding ${n.level}">${escapeHtml(n.text)}</div>`).join("")}
    </section>

    <section class="charts">
      ${rampChart}
      ${memoryChart}
      ${cpuChart}
      ${eventLoopChart}
    </section>

    <h2>${isRamp ? `Step/Ramp Results (${data.config.durationSec}s / step · routes: ${escapeHtml(data.config.routes.join(", "))})` : `Route Load Results (${data.config.durationSec}s / route, ${data.config.concurrency} concurrent)`}</h2>
    <div class="panel" style="overflow-x:auto">
      <table>
        <thead>
          ${
            isRamp
              ? `<tr>
            <th>Step</th>
            <th class="num">Requests</th>
            <th class="num">Req/s</th>
            <th class="num">Avg</th>
            <th class="num">p50</th>
            <th class="num">p95</th>
            <th class="num">p99</th>
            <th class="num">Peak CPU</th>
            <th class="num">Peak RSS</th>
            <th class="num">EL p99</th>
            <th>Status</th>
          </tr>`
              : `<tr>
            <th>Route</th>
            <th class="num">Requests</th>
            <th class="num">Req/s</th>
            <th class="num">Avg</th>
            <th class="num">p50</th>
            <th class="num">p95</th>
            <th class="num">p99</th>
            <th class="num">Max</th>
            <th>Statuses</th>
          </tr>`
          }
        </thead>
        <tbody>
          ${loadRowsHtml}
        </tbody>
      </table>
    </div>

    ${centerSectionHtml}

    <details class="panel">
      <summary>Raw Telemetry Samples (${data.samples.length} samples @ ${data.intervalMs}ms)</summary>
      <div style="overflow-x:auto; margin-top:12px;">
        <table>
          <thead>
            <tr>
              <th class="num">Elapsed</th>
              <th class="num">Node CPU</th>
              <th class="num">OS CPU</th>
              <th class="num">RSS</th>
              <th class="num">Heap Used</th>
              <th class="num">Heap Total</th>
              <th class="num">EL p95</th>
              <th class="num">EL p99</th>
            </tr>
          </thead>
          <tbody>
            ${sampleRows}
          </tbody>
        </table>
      </div>
    </details>
  </div>
</body>
</html>
`;
}
