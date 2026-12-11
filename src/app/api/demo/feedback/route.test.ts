import { afterEach, describe, expect, it, vi } from "vitest";
import { DEMO_SANDBOX_CLIENT_KEY } from "@/lib/demo-sandbox";
import { OPTIONS, POST } from "./route";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("POST /api/demo/feedback", () => {
  it("answers CORS preflight requests", async () => {
    const response = await OPTIONS(
      new Request("http://feetback.test/api/demo/feedback", {
        method: "OPTIONS",
        headers: { Origin: "http://localhost:3000" },
      }),
    );

    expect(response.status).toBe(204);
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe(
      "http://localhost:3000",
    );
  });

  it("returns an ephemeral demo response without calling Convex", async () => {
    vi.stubEnv("NEXT_PUBLIC_CONVEX_SITE_URL", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const response = await POST(
      new Request("http://feetback.test/api/demo/feedback", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "http://localhost:3000",
        },
        body: JSON.stringify({
          clientKey: DEMO_SANDBOX_CLIENT_KEY,
          content: "Testing the isolated demo popover.",
        }),
      }),
    );

    expect(response.status).toBe(201);
    expect(fetchMock).not.toHaveBeenCalled();

    const body = await response.json();
    expect(body).toMatchObject({
      demo: true,
      clientKey: DEMO_SANDBOX_CLIENT_KEY,
      content: "Testing the isolated demo popover.",
      type: "uncategorized",
    });
    expect(body.id).toMatch(/^demo_/);
  });

  it("validates required submission fields", async () => {
    const response = await POST(
      new Request("http://feetback.test/api/demo/feedback", {
        method: "POST",
        body: JSON.stringify({ clientKey: "", content: "" }),
      }),
    );

    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.errors).toEqual(
      expect.arrayContaining([
        "clientKey is required.",
        "content is required.",
      ]),
    );
  });
});
