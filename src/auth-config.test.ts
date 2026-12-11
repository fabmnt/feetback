import { afterEach, describe, expect, it, vi } from "vitest";

describe("Convex auth config", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("uses CLERK_JWT_ISSUER_DOMAIN from the environment", async () => {
    vi.stubEnv("CLERK_JWT_ISSUER_DOMAIN", "https://clerk.feetback.example");
    vi.resetModules();

    const { default: authConfig } = await import("../convex/auth.config");

    expect(authConfig).toEqual({
      providers: [
        {
          domain: "https://clerk.feetback.example",
          applicationID: "convex",
        },
      ],
    });
  });

  it("registers no providers when CLERK_JWT_ISSUER_DOMAIN is missing", async () => {
    vi.stubEnv("CLERK_JWT_ISSUER_DOMAIN", "");
    vi.resetModules();

    const { default: authConfig } = await import("../convex/auth.config");

    expect(authConfig).toEqual({ providers: [] });
  });
});
