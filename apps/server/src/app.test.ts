import { describe, expect, it } from "vitest";
import { createApp } from "./app.js";
import { resolveMongoUri } from "./config/env.js";
import { appRouter } from "./trpc/router.js";

describe("server app", () => {
  it("responds to /health", async () => {
    const app = createApp();
    const res = await app.request("/health");

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ ok: true, service: "in-and-out-server" });
  });

  it("handles tRPC health.check procedure", async () => {
    const caller = appRouter.createCaller({
      headers: new Headers(),
      session: null,
      db: null,
    });

    await expect(caller.health.check()).resolves.toEqual({ ok: true });
  });

  it("throws INTERNAL_SERVER_ERROR on centers.list when db is unavailable", async () => {
    const caller = appRouter.createCaller({
      headers: new Headers(),
      session: null,
      db: null,
    });

    await expect(caller.centers.list()).rejects.toThrow("Database connection unavailable");
  });

  it("parses EvenNode APP_CONFIG for MongoDB connection string", () => {
    const uri = resolveMongoUri({
      APP_CONFIG: JSON.stringify({
        mongo: {
          user: "dbuser",
          hostString: "host1:27017,host2:27017/mydb?replicaSet=rs0",
        },
      }),
      MONGO_PASSWORD: "s3cr3t@value",
    });

    expect(uri).toBe("mongodb://dbuser:s3cr3t%40value@host1:27017,host2:27017/mydb?replicaSet=rs0");
  });
});
