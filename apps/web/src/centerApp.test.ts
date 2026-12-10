import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createCenterStaticApp } from "./centerApp.js";

describe("createCenterStaticApp", () => {
  let distRoot: string;

  beforeAll(async () => {
    distRoot = await fs.mkdtemp(path.join(os.tmpdir(), "center-dist-"));
    await fs.mkdir(path.join(distRoot, "assets"));
    await fs.writeFile(path.join(distRoot, "index.html"), "<!doctype html><div id=root></div>");
    await fs.writeFile(path.join(distRoot, "assets", "index-abc.js"), "console.log(1);");
    await fs.writeFile(path.join(distRoot, "favicon.svg"), "<svg></svg>");
  });

  afterAll(async () => {
    await fs.rm(distRoot, { recursive: true, force: true });
  });

  it("redirects the bare base path to the trailing-slash URL", async () => {
    const app = await createCenterStaticApp({ distRoot });
    const res = await app.request("http://localhost/center?x=1");
    expect(res.status).toBe(301);
    expect(res.headers.get("location")).toBe("/center/?x=1");
  });

  it("serves hashed assets with immutable caching", async () => {
    const app = await createCenterStaticApp({ distRoot });
    const res = await app.request("http://localhost/center/assets/index-abc.js");
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("immutable");
    await expect(res.text()).resolves.toBe("console.log(1);");
  });

  it("returns 404 for missing assets and files", async () => {
    const app = await createCenterStaticApp({ distRoot });
    expect((await app.request("http://localhost/center/assets/missing.js")).status).toBe(404);
    expect((await app.request("http://localhost/center/missing.png")).status).toBe(404);
  });

  it("serves other static files from the dist root", async () => {
    const app = await createCenterStaticApp({ distRoot });
    const res = await app.request("http://localhost/center/favicon.svg");
    expect(res.status).toBe(200);
    await expect(res.text()).resolves.toBe("<svg></svg>");
  });

  it("falls back to index.html for client-side routes", async () => {
    const app = await createCenterStaticApp({ distRoot });
    for (const route of ["/center/", "/center/citas", "/center/clientes/cli-2"]) {
      const res = await app.request(`http://localhost${route}`);
      expect(res.status).toBe(200);
      expect(res.headers.get("cache-control")).toBe("no-cache");
      await expect(res.text()).resolves.toContain("<div id=root>");
    }
  });

  it("responds 503 when the build is missing", async () => {
    const app = await createCenterStaticApp({ distRoot: path.join(distRoot, "nope") });
    const res = await app.request("http://localhost/center/");
    expect(res.status).toBe(503);
  });
});
