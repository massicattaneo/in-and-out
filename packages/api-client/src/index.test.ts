import { describe, expect, it, vi } from "vitest";
import { createApiClient } from "./index.js";

describe("createApiClient", () => {
  it("normalizes trailing slashes and forwards auth headers", async () => {
    const mockFetch = vi.fn<typeof fetch>(async () => {
      return new Response(JSON.stringify([{ result: { data: { ok: true } } }]), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    });

    const client = createApiClient({
      baseUrl: "https://api.example.com///",
      credentials: "omit",
      fetchImpl: mockFetch,
      getHeaders: () => ({ Authorization: "Bearer test-token" }),
    });

    const res = await client.health.check.query();
    expect(res).toEqual({ ok: true });
    expect(mockFetch).toHaveBeenCalledTimes(1);

    const [url, init] = mockFetch.mock.calls[0]!;
    expect(String(url)).toMatch(/^https:\/\/api\.example\.com\/trpc\//);
    expect(init?.credentials).toBe("omit");
    expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer test-token");
  });
});
