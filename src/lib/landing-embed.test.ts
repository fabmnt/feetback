import { afterEach, describe, expect, it, vi } from "vitest";
import { getLandingClientKey } from "./landing-embed";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("getLandingClientKey", () => {
  it("returns null when no dedicated landing Client Key is configured", () => {
    vi.stubEnv("NEXT_PUBLIC_FEETBACK_LANDING_CLIENT_KEY", "");
    vi.stubEnv("FEETBACK_LANDING_CLIENT_KEY", "");

    expect(getLandingClientKey()).toBeNull();
  });

  it("prefers NEXT_PUBLIC_FEETBACK_LANDING_CLIENT_KEY when set", () => {
    vi.stubEnv("NEXT_PUBLIC_FEETBACK_LANDING_CLIENT_KEY", "  fbk_landing_pub ");
    vi.stubEnv("FEETBACK_LANDING_CLIENT_KEY", "fbk_landing_srv");

    expect(getLandingClientKey()).toBe("fbk_landing_pub");
  });

  it("falls back to FEETBACK_LANDING_CLIENT_KEY when public env is unset", () => {
    vi.stubEnv("NEXT_PUBLIC_FEETBACK_LANDING_CLIENT_KEY", "");
    vi.stubEnv("FEETBACK_LANDING_CLIENT_KEY", "fbk_landing_srv");

    expect(getLandingClientKey()).toBe("fbk_landing_srv");
  });
});
