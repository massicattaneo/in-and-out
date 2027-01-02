import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const RETRY_AFTER_SECONDS = "900";

const MAINTENANCE_HTML = `<!doctype html>
<html lang="es">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="robots" content="noindex, nofollow" />
    <title>In&amp;Out Belleza — Estamos actualizando nuestra web</title>
    <style>
      :root {
        --brand: #56ab29;
        --brand-dark: #36671b;
        --brand-soft: #d3edc4;
        --ink: #111111;
        --muted: #5f6368;
        --canvas: #eeeeee;
        --surface: #ffffff;
      }

      * {
        box-sizing: border-box;
      }

      html,
      body {
        margin: 0;
        min-height: 100%;
        background: var(--canvas);
        color: var(--ink);
        font-family:
          ui-sans-serif,
          -apple-system,
          BlinkMacSystemFont,
          "Segoe UI",
          Roboto,
          Helvetica,
          Arial,
          sans-serif;
        -webkit-font-smoothing: antialiased;
      }

      body {
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 24px;
      }

      main {
        width: 100%;
        max-width: 560px;
        background: var(--surface);
        border-radius: 20px;
        padding: 44px 36px;
        box-shadow: 0 18px 48px rgba(17, 17, 17, 0.08);
        text-align: center;
      }

      .brand {
        font-size: 14px;
        font-weight: 700;
        letter-spacing: 0.16em;
        text-transform: uppercase;
        color: var(--brand-dark);
        margin-bottom: 18px;
      }

      .badge {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        padding: 6px 14px;
        border-radius: 999px;
        background: var(--brand-soft);
        color: var(--brand-dark);
        font-size: 13px;
        font-weight: 600;
        margin-bottom: 22px;
      }

      .dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: var(--brand);
      }

      h1 {
        margin: 0 0 14px;
        font-size: clamp(26px, 4vw, 34px);
        line-height: 1.15;
        letter-spacing: -0.02em;
      }

      p {
        margin: 0 0 14px;
        font-size: 16px;
        line-height: 1.6;
        color: var(--muted);
      }

      .en {
        font-size: 14px;
        padding-top: 16px;
        margin-top: 20px;
        border-top: 1px solid #ececec;
      }

      .contact {
        margin-top: 26px;
        padding-top: 20px;
        border-top: 1px solid #ececec;
        font-size: 14px;
        color: var(--muted);
      }

      a {
        color: var(--brand-dark);
        font-weight: 600;
        text-decoration: none;
      }

      a:hover {
        text-decoration: underline;
      }

      .centers {
        margin-top: 8px;
        font-size: 13px;
        color: #7d7d7d;
      }

      @media (max-width: 480px) {
        main {
          padding: 32px 22px;
        }
      }
    </style>
  </head>
  <body>
    <main>
      <div class="brand">In&amp;Out Belleza</div>
      <div class="badge">
        <span class="dot" aria-hidden="true"></span>
        <span>Mantenimiento programado</span>
      </div>
      <h1>Estamos actualizando nuestra web</h1>
      <p>
        Estamos realizando mejoras técnicas para ofrecerte una experiencia aún mejor.
        Volveremos a estar disponibles en unos minutos.
      </p>
      <p class="en" lang="en">
        <strong>We are updating our website.</strong> We&rsquo;re making improvements and will be
        back online in just a few minutes.
      </p>
      <div class="contact">
        ¿Necesitas ayuda urgente? Escríbenos a
        <a href="mailto:info@inandoutbelleza.es">info@inandoutbelleza.es</a>
        <div class="centers">Málaga &middot; Salitre &middot; Buenaventura &middot; Portanueva</div>
      </div>
    </main>
    <script>
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker
          .getRegistrations()
          .then(function (regs) {
            return Promise.all(regs.map(function (reg) { return reg.unregister(); }));
          })
          .catch(function () {});
      }
      if ("caches" in window) {
        caches
          .keys()
          .then(function (keys) {
            return Promise.all(keys.map(function (key) { return caches.delete(key); }));
          })
          .catch(function () {});
      }
    </script>
  </body>
</html>
`;

const ROBOTS_TXT = "User-agent: *\nDisallow: /\n";

const LEGACY_SERVICE_WORKER_PATHS = new Set([
  "/sw.js",
  "/service-worker.js",
  "/admin/sw.js",
  "/admin/service-worker.js",
]);

const LEGACY_SERVICE_WORKER_CLEANUP_SCRIPT = `self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      try {
        const cacheNames = await caches.keys();
        await Promise.all(cacheNames.map((name) => caches.delete(name)));
      } catch {
        // Ignore cache cleanup errors.
      }
      try {
        await self.registration.unregister();
      } catch {
        // Ignore unregister errors.
      }
      try {
        const windowClients = await self.clients.matchAll({ type: "window" });
        for (const client of windowClients) {
          if ("navigate" in client) {
            await client.navigate(client.url);
          }
        }
      } catch {
        // Ignore client navigation errors.
      }
    })(),
  );
});
`;

function isApiPath(pathname) {
  return (
    pathname.startsWith("/api/") ||
    pathname === "/api" ||
    pathname.startsWith("/trpc/") ||
    pathname === "/trpc" ||
    pathname.startsWith("/trpc-admin/") ||
    pathname === "/trpc-admin"
  );
}

/** Resolves the HTTP status, headers, and body for a maintenance-mode request. */
export function resolveMaintenanceResponse(method = "GET", rawUrl = "/") {
  const pathname = rawUrl.split("?")[0] || "/";
  const isHead = method === "HEAD";

  if (pathname === "/health") {
    return {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
      },
      body: isHead
        ? undefined
        : JSON.stringify({
            ok: true,
            maintenance: true,
            service: "in-and-out-maintenance",
          }),
    };
  }

  if (LEGACY_SERVICE_WORKER_PATHS.has(pathname)) {
    return {
      status: 200,
      headers: {
        "Content-Type": "application/javascript; charset=utf-8",
        "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
        Pragma: "no-cache",
        Expires: "0",
      },
      body: isHead ? undefined : LEGACY_SERVICE_WORKER_CLEANUP_SCRIPT,
    };
  }

  if (pathname === "/robots.txt") {
    return {
      status: 200,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
      },
      body: isHead ? undefined : ROBOTS_TXT,
    };
  }

  if (isApiPath(pathname)) {
    return {
      status: 503,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Retry-After": RETRY_AFTER_SECONDS,
        "Cache-Control": "no-store",
      },
      body: isHead
        ? undefined
        : JSON.stringify({
            error: "Service temporarily unavailable for scheduled maintenance",
            maintenance: true,
          }),
    };
  }

  return {
    status: 503,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Retry-After": RETRY_AFTER_SECONDS,
      "Cache-Control": "no-store, no-cache, must-revalidate",
    },
    body: isHead ? undefined : MAINTENANCE_HTML,
  };
}

/** Creates a zero-dependency HTTP server serving a 503 branded maintenance page. */
export function createMaintenanceServer() {
  return http.createServer((req, res) => {
    const response = resolveMaintenanceResponse(req.method, req.url);
    res.writeHead(response.status, response.headers);
    res.end(response.body);
  });
}

function isExecutedDirectly() {
  const entryPath = process.argv[1];
  if (!entryPath) return false;
  return path.resolve(entryPath) === fileURLToPath(import.meta.url);
}

if (isExecutedDirectly()) {
  const rawPort = Number(process.env.PORT ?? "3000");
  const port = Number.isFinite(rawPort) && rawPort > 0 ? rawPort : 3000;
  const server = createMaintenanceServer();

  server.listen(port, () => {
    console.info(`In&Out Belleza maintenance server listening on port ${port}`);
  });

  const shutdown = () => {
    server.close(() => process.exit(0));
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}
