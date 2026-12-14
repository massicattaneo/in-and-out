import { describe, expect, it } from "vitest";
import {
  ADMIN_SESSION_COOKIE,
  CENTER_SESSION_COOKIE,
  isHttpsRequest,
  resolveDesktopSessionFromRequest,
  serializeClearDesktopSessionCookie,
  serializeDesktopSessionCookie,
  WORKER_SESSION_COOKIE,
} from "./desktopSessionCookie.js";
import { createDesktopSessionTokenService } from "./desktopSessionToken.js";

describe("desktopSessionCookie", () => {
  const tokens = createDesktopSessionTokenService("test-cookie-secret-1234567890");
  const adminToken = tokens.signToken({ userId: "maxi", adminLevel: 2 });
  const centerToken = tokens.signToken({ userId: "salitre", adminLevel: 0 });
  const workerToken = tokens.signToken({ userId: "worker-1", adminLevel: 1 });

  it("allows admin cookie on both admin and desktop (center) modes, but not worker", () => {
    const headers = new Headers({ cookie: `${ADMIN_SESSION_COOKIE}=${adminToken}` });

    expect(resolveDesktopSessionFromRequest(headers, tokens, "admin")?.kind).toBe("admin");
    expect(resolveDesktopSessionFromRequest(headers, tokens, "desktop")?.kind).toBe("admin");
    expect(resolveDesktopSessionFromRequest(headers, tokens, "worker")).toBeNull();
  });

  it("isolates center cookie to desktop mode and blocks it on admin and worker", () => {
    const headers = new Headers({ cookie: `${CENTER_SESSION_COOKIE}=${centerToken}` });

    expect(resolveDesktopSessionFromRequest(headers, tokens, "desktop")?.kind).toBe("center");
    expect(resolveDesktopSessionFromRequest(headers, tokens, "admin")).toBeNull();
    expect(resolveDesktopSessionFromRequest(headers, tokens, "worker")).toBeNull();
  });

  it("isolates worker cookie strictly to worker mode", () => {
    const headers = new Headers({ cookie: `${WORKER_SESSION_COOKIE}=${workerToken}` });

    expect(resolveDesktopSessionFromRequest(headers, tokens, "worker")?.kind).toBe("worker");
    expect(resolveDesktopSessionFromRequest(headers, tokens, "desktop")).toBeNull();
    expect(resolveDesktopSessionFromRequest(headers, tokens, "admin")).toBeNull();
  });

  it("prefers center cookie over admin cookie in desktop mode, falling back to admin if center is invalid", () => {
    const bothValid = new Headers({
      cookie: `${CENTER_SESSION_COOKIE}=${centerToken}; ${ADMIN_SESSION_COOKIE}=${adminToken}`,
    });
    expect(resolveDesktopSessionFromRequest(bothValid, tokens, "desktop")?.kind).toBe("center");

    const invalidCenter = new Headers({
      cookie: `${CENTER_SESSION_COOKIE}=bad.token; ${ADMIN_SESSION_COOKIE}=${adminToken}`,
    });
    expect(resolveDesktopSessionFromRequest(invalidCenter, tokens, "desktop")?.kind).toBe("admin");
  });

  it("still accepts Authorization Bearer header for backwards compatibility", () => {
    const headers = new Headers({ authorization: `Bearer ${adminToken}` });
    expect(resolveDesktopSessionFromRequest(headers, tokens, "admin")?.kind).toBe("admin");
  });

  it("serializes HttpOnly SameSite=Lax cookies with optional Secure and Domain flags", () => {
    const cookie = serializeDesktopSessionCookie("admin", adminToken, {
      secure: true,
      domain: ".inandoutbelleza.es",
    });
    expect(cookie).toContain(`${ADMIN_SESSION_COOKIE}=${adminToken}`);
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Lax");
    expect(cookie).toContain("Path=/");
    expect(cookie).toContain("Domain=.inandoutbelleza.es");
    expect(cookie).toContain("Secure");

    const cleared = serializeClearDesktopSessionCookie("center", { secure: false });
    expect(cleared).toContain(`${CENTER_SESSION_COOKIE}=`);
    expect(cleared).toContain("Max-Age=0");
    expect(cleared).not.toContain("Secure");
  });

  it("detects HTTPS requests via x-forwarded-proto or URL scheme", () => {
    expect(
      isHttpsRequest(new Headers({ "x-forwarded-proto": "https" }), "http://localhost:3000"),
    ).toBe(true);
    expect(isHttpsRequest(new Headers(), "https://example.com/trpc-admin")).toBe(true);
    expect(isHttpsRequest(new Headers(), "http://localhost:3000/trpc-admin")).toBe(false);
  });
});
