import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createAdminStaticApp } from "./adminApp.js";

describe("createAdminStaticApp", () => {
  let distRoot: string;

  beforeAll(async () => {
    distRoot = await fs.mkdtemp(path.join(os.tmpdir(), "admin-dist-"));
    await fs.mkdir(path.join(distRoot, "assets"));
    await fs.writeFile(path.join(distRoot, "index.html"), "<!doctype html><div id=root></div>");
    await fs.writeFile(path.join(distRoot, "assets", "index-abc.js"), "console.log(1);");
  });

  afterAll(async () => {
    await fs.rm(distRoot, { recursive: true, force: true });
  });

  it("redirects the bare base path to the trailing-slash URL", async () => {
    const app = await createAdminStaticApp({ distRoot });
    const res = await app.request("http://localhost/admin?x=1");
    expect(res.status).toBe(301);
    expect(res.headers.get("location")).toBe("/admin/?x=1");
  });

  it("serves hashed assets with immutable caching and 404s missing ones", async () => {
    const app = await createAdminStaticApp({ distRoot });
    const res = await app.request("http://localhost/admin/assets/index-abc.js");
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("immutable");
    expect((await app.request("http://localhost/admin/assets/missing.js")).status).toBe(404);
  });

  it("falls back to index.html for client-side routes", async () => {
    const app = await createAdminStaticApp({ distRoot });
    for (const route of ["/admin/", "/admin/settings"]) {
      const res = await app.request(`http://localhost${route}`);
      expect(res.status).toBe(200);
      expect(res.headers.get("cache-control")).toBe("no-cache");
      await expect(res.text()).resolves.toContain("<div id=root>");
    }
  });

  it("responds 503 when the build is missing", async () => {
    const app = await createAdminStaticApp({ distRoot: path.join(distRoot, "nope") });
    const res = await app.request("http://localhost/admin/");
    expect(res.status).toBe(503);
    await expect(res.text()).resolves.toBe("Admin app is not built");
  });
});
