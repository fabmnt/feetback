import { describe, expect, it } from "vitest";
import { deriveAllowedOrigin } from "./app-origin";

describe("deriveAllowedOrigin", () => {
  it("extracts the exact origin from full http and https URLs", () => {
    expect(
      deriveAllowedOrigin("https://app.example.com/dashboard?tab=1#top"),
    ).toBe("https://app.example.com");
    expect(deriveAllowedOrigin("http://localhost:3000/demo")).toBe(
      "http://localhost:3000",
    );
    expect(deriveAllowedOrigin("https://staging.example.com:8443/login")).toBe(
      "https://staging.example.com:8443",
    );
  });

  it("adds https:// for bare domains and http:// for localhost", () => {
    expect(deriveAllowedOrigin("app.example.com/home")).toBe(
      "https://app.example.com",
    );
    expect(deriveAllowedOrigin("localhost:3001")).toBe("http://localhost:3001");
    expect(deriveAllowedOrigin("127.0.0.1:8080/app")).toBe(
      "http://127.0.0.1:8080",
    );
  });

  it("rejects empty, malformed, and non-http(s) URLs", () => {
    expect(deriveAllowedOrigin("")).toBeNull();
    expect(deriveAllowedOrigin("   ")).toBeNull();
    expect(deriveAllowedOrigin("javascript:alert(1)")).toBeNull();
    expect(deriveAllowedOrigin("ftp://files.example.com")).toBeNull();
    expect(deriveAllowedOrigin("not a url")).toBeNull();
    expect(deriveAllowedOrigin("intranet")).toBeNull();
  });
});
