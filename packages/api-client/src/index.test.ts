import { describe, expect, it, vi } from "vitest";
import { createApiClient, createAuthApiClient } from "./index.js";

describe("createApiClient", () => {
  it("normalizes trailing slashes and forwards auth headers", async () => {
    const mockFetch = vi.fn<typeof fetch>(async () => {
      return new Response(JSON.stringify([{ result: { data: [] } }]), {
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

    const res = await client.centers.list.query();
    expect(res).toEqual([]);
    expect(mockFetch).toHaveBeenCalledTimes(1);

    const [url, init] = mockFetch.mock.calls[0]!;
    expect(String(url)).toMatch(/^https:\/\/api\.example\.com\/trpc\//);
    expect(init?.credentials).toBe("omit");
    expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer test-token");
  });

  it("creates a Better Auth client with bearer token and set-auth-token capture", async () => {
    const tokens: Array<string | null> = [];
    const mockFetch = vi.fn<typeof fetch>(async () => {
      return new Response(JSON.stringify({ status: true }), {
        status: 200,
        headers: {
          "content-type": "application/json",
          "set-auth-token": "bearer-abc-123",
        },
      });
    });

    const auth = createAuthApiClient({
      baseUrl: "https://api.example.com/",
      credentials: "omit",
      fetchImpl: mockFetch,
      getToken: () => "existing-token",
      onTokenChange: (token) => tokens.push(token),
    });

    await auth.emailOtp.sendVerificationOtp({
      email: "lucia@example.com",
      type: "sign-in",
    });

    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [url, init] = mockFetch.mock.calls[0]!;
    expect(String(url)).toBe("https://api.example.com/api/auth/email-otp/send-verification-otp");
    expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer existing-token");
    expect(tokens).toEqual(["bearer-abc-123"]);
  });
});
