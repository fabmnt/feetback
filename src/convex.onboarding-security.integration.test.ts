import rateLimiterTest from "@convex-dev/rate-limiter/test";
import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";
import { api } from "../convex/_generated/api";
import schema from "../convex/schema";

const modules = import.meta.glob("../convex/**/*.*s");

function createTestConvex() {
  const t = convexTest(schema, modules);
  rateLimiterTest.register(t);
  return t;
}

describe("Onboarding and first feedback detection", () => {
  it("creates an app with an automatic Allowed Origin and flips status from pending to receiving on first real feedback", async () => {
    const t = createTestConvex();
    const user = t.withIdentity({
      tokenIdentifier: "clerk|onboarding-owner",
      email: "owner@example.com",
      name: "Owner",
    });

    await user.mutation(api.dashboard.ensureViewerUser, {});

    expect(await user.query(api.onboarding.getAppsReceptionStatus, {})).toEqual(
      [],
    );

    const firstApp = await user.mutation(api.onboarding.createOnboardingApp, {
      name: "Acme Web",
      appUrl: "https://app.acme.test/settings?tab=billing",
    });
    const secondApp = await user.mutation(api.onboarding.createOnboardingApp, {
      name: "Acme Docs",
      appUrl: "docs.acme.test/getting-started",
    });

    expect(firstApp).toMatchObject({
      name: "Acme Web",
      allowedOrigins: ["https://app.acme.test"],
      status: "pending",
      firstFeedbackAt: null,
    });
    expect(firstApp.clientKey).toMatch(/^fbk_[0-9a-f]{24}$/);
    expect(secondApp.allowedOrigins).toEqual(["https://docs.acme.test"]);

    const beforeFeedback = await user.query(
      api.onboarding.getAppsReceptionStatus,
      {},
    );
    expect(beforeFeedback).toHaveLength(2);
    expect(beforeFeedback.every((app) => app.status === "pending")).toBe(true);

    // Rejected origin must not flip status.
    const rejected = await t.fetch("/api/feedback", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://evil.example",
      },
      body: JSON.stringify({
        clientKey: firstApp.clientKey,
        content: "Blocked report from wrong origin.",
      }),
    });
    expect(rejected.status).toBe(400);

    const afterRejected = await user.query(
      api.onboarding.getAppsReceptionStatus,
      {},
    );
    expect(
      afterRejected.find((app) => app.appId === firstApp.appId)?.status,
    ).toBe("pending");

    // Real submission from derived Allowed Origin flips only the target app.
    const accepted = await t.fetch("/api/feedback", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://app.acme.test",
      },
      body: JSON.stringify({
        clientKey: firstApp.clientKey,
        content: "First real report from Acme Web.",
      }),
    });
    expect(accepted.status).toBe(201);

    const afterAccepted = await user.query(
      api.onboarding.getAppsReceptionStatus,
      {},
    );
    const updatedFirst = afterAccepted.find(
      (app) => app.appId === firstApp.appId,
    );
    const updatedSecond = afterAccepted.find(
      (app) => app.appId === secondApp.appId,
    );

    expect(updatedFirst?.status).toBe("receiving");
    expect(updatedFirst?.firstFeedbackAt).toEqual(expect.any(String));
    expect(updatedSecond?.status).toBe("pending");
    expect(updatedSecond?.firstFeedbackAt).toBeNull();
  });

  it("rejects invalid app URLs during onboarding", async () => {
    const t = createTestConvex();
    const user = t.withIdentity({ tokenIdentifier: "clerk|url-validation" });
    await user.mutation(api.dashboard.ensureViewerUser, {});

    await expect(
      user.mutation(api.onboarding.createOnboardingApp, {
        name: "Broken App",
        appUrl: "javascript:alert(1)",
      }),
    ).rejects.toThrow("valid http:// or https:// URL");
  });
});

describe("Demo removal and Convex authorization isolation", () => {
  it("never auto-creates demo customers or apps when demo Client Keys are submitted", async () => {
    const t = createTestConvex();

    for (const demoKey of ["demo_customer_app", "customer-app-demo"]) {
      const response = await t.fetch("/api/feedback", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "http://localhost:3000",
        },
        body: JSON.stringify({
          clientKey: demoKey,
          content: "Demo submission must not write to Convex.",
        }),
      });

      expect(response.status).toBe(400);
      await expect(response.json()).resolves.toEqual({
        errors: ["Unknown Client Key."],
      });
    }

    const dbState = await t.run(async (ctx) => ({
      customers: await ctx.db.query("customers").take(10),
      apps: await ctx.db.query("customerApps").take(10),
      items: await ctx.db.query("feedbackItems").take(10),
    }));

    expect(dbState).toEqual({ customers: [], apps: [], items: [] });
  });

  it("rejects unauthenticated calls to every private dashboard and onboarding operation", async () => {
    const t = createTestConvex();
    const owner = t.withIdentity({ tokenIdentifier: "clerk|private-owner" });
    const { customerId } = await owner.mutation(
      api.dashboard.ensureViewerUser,
      {},
    );
    const app = await owner.mutation(api.onboarding.createOnboardingApp, {
      name: "Private App",
      appUrl: "https://private.example",
    });

    const { issueId, secondIssueId, itemId } = await t.run(async (ctx) => {
      const firstId = await ctx.db.insert("feedbackIssues", {
        customerId,
        summary: "Private issue",
        groupingKey: "private-1",
        status: "open",
        priority: "unset",
        primaryFeedbackType: "bug_report",
        signalScore: 1,
        signalReasons: [],
        itemCount: 1,
        firstSubmittedAt: "2026-01-01T00:00:00.000Z",
        lastSubmittedAt: "2026-01-01T00:00:00.000Z",
      });
      const secondId = await ctx.db.insert("feedbackIssues", {
        customerId,
        summary: "Second private issue",
        groupingKey: "private-2",
        status: "open",
        priority: "unset",
        primaryFeedbackType: "bug_report",
        signalScore: 1,
        signalReasons: [],
        itemCount: 1,
        firstSubmittedAt: "2026-01-01T00:00:00.000Z",
        lastSubmittedAt: "2026-01-01T00:00:00.000Z",
      });
      const createdItemId = await ctx.db.insert("feedbackItems", {
        customerId,
        customerAppId: app.appId,
        issueId: firstId,
        clientKey: app.clientKey,
        content: "Private report",
        type: "bug_report",
        media: [],
        submittedAt: "2026-01-01T00:00:00.000Z",
      });
      return {
        issueId: firstId,
        secondIssueId: secondId,
        itemId: createdItemId,
      };
    });

    // currentUser safely returns null when unauthenticated.
    expect(await t.query(api.dashboard.currentUser, {})).toBeNull();

    // Every private query and mutation fails closed.
    await expect(
      t.query(api.dashboard.listIssues, {
        paginationOpts: { numItems: 10, cursor: null },
      }),
    ).rejects.toThrow("Authentication is required.");
    await expect(
      t.query(api.dashboard.countIssuesToReview, {}),
    ).rejects.toThrow("Authentication is required.");
    await expect(t.query(api.dashboard.getIssue, { issueId })).rejects.toThrow(
      "Authentication is required.",
    );
    await expect(
      t.mutation(api.dashboard.updateIssue, { issueId, priority: "high" }),
    ).rejects.toThrow("Authentication is required.");
    await expect(t.query(api.customerApps.list, {})).rejects.toThrow(
      "Authentication is required.",
    );
    await expect(
      t.mutation(api.customerApps.createCustomerApp, { name: "Anon App" }),
    ).rejects.toThrow("Authentication is required.");
    await expect(
      t.mutation(api.customerApps.updateCustomerApp, {
        customerAppId: app.appId,
        name: "Hijacked",
        allowedOrigins: ["https://evil.example"],
      }),
    ).rejects.toThrow("Authentication is required.");
    await expect(
      t.query(api.onboarding.getAppsReceptionStatus, {}),
    ).rejects.toThrow("Authentication is required.");
    await expect(
      t.mutation(api.onboarding.createOnboardingApp, {
        name: "Anon Onboarding",
        appUrl: "https://anon.example",
      }),
    ).rejects.toThrow("Authentication is required.");
    await expect(
      t.mutation(api.issueGrouping.mergeIssues, {
        sourceIssueId: issueId,
        targetIssueId: secondIssueId,
      }),
    ).rejects.toThrow("Authentication is required.");
    await expect(
      t.mutation(api.issueGrouping.splitItem, {
        itemId,
        sourceIssueId: issueId,
      }),
    ).rejects.toThrow("Authentication is required.");
  });

  it("isolates onboarding reception status across Customers", async () => {
    const t = createTestConvex();
    const first = t.withIdentity({ tokenIdentifier: "clerk|customer-a" });
    const second = t.withIdentity({ tokenIdentifier: "clerk|customer-b" });

    await first.mutation(api.dashboard.ensureViewerUser, {});
    await second.mutation(api.dashboard.ensureViewerUser, {});

    await first.mutation(api.onboarding.createOnboardingApp, {
      name: "Customer A App",
      appUrl: "https://a.example",
    });

    expect(
      await second.query(api.onboarding.getAppsReceptionStatus, {}),
    ).toEqual([]);
  });
});
