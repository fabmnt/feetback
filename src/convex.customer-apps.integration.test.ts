import rateLimiterTest from "@convex-dev/rate-limiter/test";
import { convexTest } from "convex-test";
import { describe, expect, it, vi } from "vitest";
import { api } from "../convex/_generated/api";
import { EMBEDDING_DIMENSIONS } from "../convex/lib/triageConfig";
import schema from "../convex/schema";

const modules = import.meta.glob("../convex/**/*.*s");

function createTestConvex() {
  const t = convexTest(schema, modules);
  rateLimiterTest.register(t);
  return t;
}

function createSubmission(clientKey: string, content: string) {
  return {
    clientKey,
    content,
    type: "bug_report",
    pageContext: {
      url: "https://customer.example/settings",
    },
  };
}

async function provisionCustomer(
  t: ReturnType<typeof createTestConvex>,
  tokenIdentifier: string,
  name: string,
) {
  const authed = t.withIdentity({
    tokenIdentifier,
    email: `${name.toLowerCase().replace(/\s+/g, ".")}@example.com`,
    name,
  });
  const workspace = await authed.mutation(api.dashboard.ensureViewerUser, {});
  return { authed, workspace };
}

describe("Customer App settings lifecycle", () => {
  it("enforces authenticated owner authorization on all Customer App mutations", async () => {
    const t = createTestConvex();
    const owner = await provisionCustomer(t, "clerk|owner", "Owner User");
    const intruder = await provisionCustomer(
      t,
      "clerk|intruder",
      "Intruder User",
    );

    await expect(
      t.mutation(api.customerApps.createCustomerApp, { name: "Anon App" }),
    ).rejects.toThrow("Authentication is required.");

    const app = await owner.authed.mutation(
      api.customerApps.createCustomerApp,
      { name: "Owner App" },
    );
    expect(app).not.toBeNull();
    if (!app) {
      throw new Error("Expected created app");
    }

    await expect(
      t.mutation(api.customerApps.setReceptionEnabled, {
        customerAppId: app._id,
        isActive: false,
      }),
    ).rejects.toThrow("Authentication is required.");
    await expect(
      t.mutation(api.customerApps.regenerateClientKey, {
        customerAppId: app._id,
      }),
    ).rejects.toThrow("Authentication is required.");
    await expect(
      t.mutation(api.customerApps.deleteCustomerApp, {
        customerAppId: app._id,
      }),
    ).rejects.toThrow("Authentication is required.");

    await expect(
      intruder.authed.mutation(api.customerApps.updateCustomerApp, {
        customerAppId: app._id,
        name: "Hijacked",
        allowedOrigins: ["https://evil.example"],
      }),
    ).rejects.toThrow("Unknown Customer App.");
    await expect(
      intruder.authed.mutation(api.customerApps.setReceptionEnabled, {
        customerAppId: app._id,
        isActive: false,
      }),
    ).rejects.toThrow("Unknown Customer App.");
    await expect(
      intruder.authed.mutation(api.customerApps.regenerateClientKey, {
        customerAppId: app._id,
      }),
    ).rejects.toThrow("Unknown Customer App.");
    await expect(
      intruder.authed.mutation(api.customerApps.deleteCustomerApp, {
        customerAppId: app._id,
      }),
    ).rejects.toThrow("Unknown Customer App.");

    const ownerApps = await owner.authed.query(api.customerApps.list, {});
    expect(ownerApps).toHaveLength(1);
    expect(ownerApps[0]?.name).toBe("Owner App");
    expect(ownerApps[0]?.isActive).toBe(true);
  });

  it("blocks feedback when reception is paused and accepts it again when reactivated", async () => {
    const t = createTestConvex();
    const { authed } = await provisionCustomer(t, "clerk|toggle", "Toggle");
    const app = await authed.mutation(api.customerApps.createCustomerApp, {
      name: "Toggle App",
    });

    if (!app) {
      throw new Error("Expected created app");
    }

    await authed.mutation(api.customerApps.updateCustomerApp, {
      customerAppId: app._id,
      name: app.name,
      allowedOrigins: ["https://toggle.example"],
    });

    await authed.mutation(api.customerApps.setReceptionEnabled, {
      customerAppId: app._id,
      isActive: false,
    });

    const pausedApps = await authed.query(api.customerApps.list, {});
    expect(pausedApps[0]).toMatchObject({
      isActive: false,
      installationStatus: "pending",
      lastFeedbackAt: null,
    });

    const rejected = await t.fetch("/api/feedback", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://toggle.example",
      },
      body: JSON.stringify(
        createSubmission(app.clientKey, "Should be rejected while paused."),
      ),
    });

    expect(rejected.status).toBe(400);
    await expect(rejected.json()).resolves.toEqual({
      errors: ["Feedback reception is disabled for this Customer App."],
    });

    const storedWhilePaused = await t.run((ctx) =>
      ctx.db
        .query("feedbackItems")
        .withIndex("by_customerAppId", (q) => q.eq("customerAppId", app._id))
        .take(10),
    );
    expect(storedWhilePaused).toHaveLength(0);

    await authed.mutation(api.customerApps.setReceptionEnabled, {
      customerAppId: app._id,
      isActive: true,
    });

    const accepted = await t.fetch("/api/feedback", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://toggle.example",
      },
      body: JSON.stringify(
        createSubmission(app.clientKey, "Accepted after reactivation."),
      ),
    });

    expect(accepted.status).toBe(201);
    const body = await accepted.json();

    const activeApps = await authed.query(api.customerApps.list, {});
    expect(activeApps[0]).toMatchObject({
      isActive: true,
      installationStatus: "installed",
      lastFeedbackAt: body.submittedAt,
    });
  });

  it("regenerates Client Key and immediately invalidates the previous key", async () => {
    const t = createTestConvex();
    const { authed } = await provisionCustomer(t, "clerk|rotate", "Rotate");
    const app = await authed.mutation(api.customerApps.createCustomerApp, {
      name: "Rotate App",
    });

    if (!app) {
      throw new Error("Expected created app");
    }

    await authed.mutation(api.customerApps.updateCustomerApp, {
      customerAppId: app._id,
      name: app.name,
      allowedOrigins: ["https://rotate.example"],
    });

    const previousKey = app.clientKey;
    const regenerated = await authed.mutation(
      api.customerApps.regenerateClientKey,
      { customerAppId: app._id },
    );

    expect(regenerated?.clientKey).toMatch(/^fbk_[0-9a-f]{24}$/);
    expect(regenerated?.clientKey).not.toBe(previousKey);

    const oldKeyResponse = await t.fetch("/api/feedback", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://rotate.example",
      },
      body: JSON.stringify(
        createSubmission(previousKey, "Old key must be rejected."),
      ),
    });

    expect(oldKeyResponse.status).toBe(400);
    await expect(oldKeyResponse.json()).resolves.toEqual({
      errors: ["Unknown Client Key."],
    });

    const newKeyResponse = await t.fetch("/api/feedback", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://rotate.example",
      },
      body: JSON.stringify(
        createSubmission(
          regenerated?.clientKey ?? "",
          "New key must be accepted.",
        ),
      ),
    });

    expect(newKeyResponse.status).toBe(201);

    const storedItems = await t.run((ctx) =>
      ctx.db
        .query("feedbackItems")
        .withIndex("by_customerAppId", (q) => q.eq("customerAppId", app._id))
        .take(10),
    );
    expect(storedItems).toHaveLength(1);
    expect(storedItems[0]?.clientKey).toBe(regenerated?.clientKey);
  });

  it("derives installation status and last feedback timestamp from legacy items when lastFeedbackAt is absent", async () => {
    const t = createTestConvex();
    const { authed, workspace } = await provisionCustomer(
      t,
      "clerk|legacy",
      "Legacy",
    );
    const submittedAt = "2026-04-10T12:30:00.000Z";

    await t.run(async (ctx) => {
      const appId = await ctx.db.insert("customerApps", {
        customerId: workspace.customerId,
        name: "Legacy App",
        clientKey: "fbk_legacy_app",
        allowedOrigins: ["https://legacy.example"],
      });
      const issueId = await ctx.db.insert("feedbackIssues", {
        customerId: workspace.customerId,
        summary: "Legacy issue",
        groupingKey: "bug_report:legacy issue",
        status: "open",
        priority: "unset",
        primaryFeedbackType: "bug_report",
        signalScore: 2,
        signalReasons: ["1 Feedback Item"],
        itemCount: 1,
        firstSubmittedAt: submittedAt,
        lastSubmittedAt: submittedAt,
      });
      await ctx.db.insert("feedbackItems", {
        customerId: workspace.customerId,
        customerAppId: appId,
        issueId,
        clientKey: "fbk_legacy_app",
        content: "Legacy issue",
        type: "bug_report",
        media: [],
        submittedAt,
      });
    });

    const apps = await authed.query(api.customerApps.list, {});
    expect(apps).toHaveLength(1);
    expect(apps[0]).toMatchObject({
      isActive: true,
      installationStatus: "installed",
      lastFeedbackAt: submittedAt,
    });
  });

  it.each([0, 205])(
    "deletes an app with %i extra items",
    async (extraReports) => {
      const t = createTestConvex();
      const { authed, workspace } = await provisionCustomer(
        t,
        "clerk|delete",
        "Delete",
      );
      const appToDelete = await authed.mutation(
        api.customerApps.createCustomerApp,
        { name: "Web Portal" },
      );
      const survivingApp = await authed.mutation(
        api.customerApps.createCustomerApp,
        { name: "Mobile Web" },
      );

      if (!appToDelete || !survivingApp) {
        throw new Error("Expected created apps");
      }

      const seeded = await t.run(async (ctx) => {
        const screenshotId = await ctx.storage.store(
          new Blob(["fake-image"], { type: "image/png" }),
        );
        const vector = Array.from({ length: EMBEDDING_DIMENSIONS }, () => 0.1);

        const exclusiveIssueId = await ctx.db.insert("feedbackIssues", {
          customerId: workspace.customerId,
          summary: "Portal only crash",
          groupingKey: "bug_report:portal only crash",
          status: "open",
          priority: "high",
          primaryFeedbackType: "bug_report",
          signalScore: 3,
          signalReasons: ["1 Feedback Item", "Includes visual context"],
          itemCount: 1,
          firstSubmittedAt: "2026-04-01T10:00:00.000Z",
          lastSubmittedAt: "2026-04-01T10:00:00.000Z",
        });
        const exclusiveItemId = await ctx.db.insert("feedbackItems", {
          customerId: workspace.customerId,
          customerAppId: appToDelete._id,
          issueId: exclusiveIssueId,
          clientKey: appToDelete.clientKey,
          content: "Portal only crash",
          type: "bug_report",
          media: [{ kind: "screenshot", storageId: screenshotId }],
          submittedAt: "2026-04-01T10:00:00.000Z",
        });
        await ctx.db.insert("feedbackItemEmbeddings", {
          customerId: workspace.customerId,
          itemId: exclusiveItemId,
          embedding: vector,
        });
        await ctx.db.insert("issueCustomerApps", {
          customerId: workspace.customerId,
          issueId: exclusiveIssueId,
          customerAppId: appToDelete._id,
        });

        const sharedIssueId = await ctx.db.insert("feedbackIssues", {
          customerId: workspace.customerId,
          summary: "Shared login timeout",
          groupingKey: "bug_report:shared login timeout",
          status: "in_progress",
          priority: "urgent",
          primaryFeedbackType: "bug_report",
          signalScore: 4,
          signalReasons: ["2 Feedback Items", "Feedback Type: bug report"],
          itemCount: 2 + extraReports,
          firstSubmittedAt: "2026-04-02T09:00:00.000Z",
          lastSubmittedAt: "2026-04-05T15:00:00.000Z",
        });
        const sharedItemDeletedAppId = await ctx.db.insert("feedbackItems", {
          customerId: workspace.customerId,
          customerAppId: appToDelete._id,
          issueId: sharedIssueId,
          clientKey: appToDelete.clientKey,
          content: "Shared login timeout on portal",
          type: "bug_report",
          media: [],
          submittedAt: "2026-04-02T09:00:00.000Z",
        });
        for (let index = 0; index < extraReports; index++) {
          await ctx.db.insert("feedbackItems", {
            customerId: workspace.customerId,
            customerAppId: appToDelete._id,
            issueId: sharedIssueId,
            clientKey: appToDelete.clientKey,
            content: "Repeated timeout",
            type: "bug_report",
            media: [],
            submittedAt: "2026-04-02T10:00:00.000Z",
          });
        }
        const sharedItemSurvivingAppId = await ctx.db.insert("feedbackItems", {
          customerId: workspace.customerId,
          customerAppId: survivingApp._id,
          issueId: sharedIssueId,
          clientKey: survivingApp.clientKey,
          content: "Shared login timeout on mobile",
          type: "bug_report",
          media: [],
          submittedAt: "2026-04-05T15:00:00.000Z",
        });
        await ctx.db.insert("feedbackItemEmbeddings", {
          customerId: workspace.customerId,
          itemId: sharedItemDeletedAppId,
          embedding: vector,
        });
        await ctx.db.insert("feedbackItemEmbeddings", {
          customerId: workspace.customerId,
          itemId: sharedItemSurvivingAppId,
          embedding: vector,
        });
        await ctx.db.insert("issueCustomerApps", {
          customerId: workspace.customerId,
          issueId: sharedIssueId,
          customerAppId: appToDelete._id,
        });
        await ctx.db.insert("issueCustomerApps", {
          customerId: workspace.customerId,
          issueId: sharedIssueId,
          customerAppId: survivingApp._id,
        });

        return {
          screenshotId,
          exclusiveIssueId,
          exclusiveItemId,
          sharedIssueId,
          sharedItemDeletedAppId,
          sharedItemSurvivingAppId,
        };
      });

      vi.useFakeTimers();
      try {
        const result = await authed.mutation(
          api.customerApps.deleteCustomerApp,
          {
            customerAppId: appToDelete._id,
          },
        );

        expect(result).toEqual({
          deletedCustomerAppId: appToDelete._id,
          remainingCleanupScheduled: extraReports > 0,
        });
        await t.finishAllScheduledFunctions(vi.runAllTimers);
      } finally {
        vi.useRealTimers();
      }

      const afterState = await t.run(async (ctx) => {
        const deletedApp = await ctx.db.get(appToDelete._id);
        const remainingApp = await ctx.db.get(survivingApp._id);
        const exclusiveIssue = await ctx.db.get(seeded.exclusiveIssueId);
        const sharedIssue = await ctx.db.get(seeded.sharedIssueId);
        const deletedAppItems = await ctx.db
          .query("feedbackItems")
          .withIndex("by_customerAppId", (q) =>
            q.eq("customerAppId", appToDelete._id),
          )
          .take(10);
        const survivingItem = await ctx.db.get(seeded.sharedItemSurvivingAppId);
        const deletedItemEmbedding = await ctx.db
          .query("feedbackItemEmbeddings")
          .withIndex("by_itemId", (q) => q.eq("itemId", seeded.exclusiveItemId))
          .first();
        const sharedDeletedEmbedding = await ctx.db
          .query("feedbackItemEmbeddings")
          .withIndex("by_itemId", (q) =>
            q.eq("itemId", seeded.sharedItemDeletedAppId),
          )
          .first();
        const survivingEmbedding = await ctx.db
          .query("feedbackItemEmbeddings")
          .withIndex("by_itemId", (q) =>
            q.eq("itemId", seeded.sharedItemSurvivingAppId),
          )
          .first();
        const deletedAppLinks = await ctx.db
          .query("issueCustomerApps")
          .withIndex("by_customerAppId", (q) =>
            q.eq("customerAppId", appToDelete._id),
          )
          .take(10);
        const sharedIssueLinks = await ctx.db
          .query("issueCustomerApps")
          .withIndex("by_issueId", (q) => q.eq("issueId", seeded.sharedIssueId))
          .take(10);
        const screenshotUrl = await ctx.storage.getUrl(seeded.screenshotId);

        return {
          deletedApp,
          remainingApp,
          exclusiveIssue,
          sharedIssue,
          deletedAppItems,
          survivingItem,
          deletedItemEmbedding,
          sharedDeletedEmbedding,
          survivingEmbedding,
          deletedAppLinks,
          sharedIssueLinks,
          screenshotUrl,
        };
      });

      expect(afterState.deletedApp).toBeNull();
      expect(afterState.remainingApp?._id).toBe(survivingApp._id);
      expect(afterState.exclusiveIssue).toBeNull();
      expect(afterState.deletedAppItems).toHaveLength(0);
      expect(afterState.deletedItemEmbedding).toBeNull();
      expect(afterState.sharedDeletedEmbedding).toBeNull();
      expect(afterState.survivingEmbedding).not.toBeNull();
      expect(afterState.deletedAppLinks).toHaveLength(0);
      expect(afterState.screenshotUrl).toBeNull();

      expect(afterState.survivingItem?.content).toBe(
        "Shared login timeout on mobile",
      );
      expect(afterState.sharedIssue).toMatchObject({
        _id: seeded.sharedIssueId,
        summary: "Shared login timeout",
        status: "in_progress",
        priority: "urgent",
        itemCount: 1,
        firstSubmittedAt: "2026-04-05T15:00:00.000Z",
        lastSubmittedAt: "2026-04-05T15:00:00.000Z",
      });
      expect(afterState.sharedIssue?.signalReasons).toContain(
        "1 Feedback Item",
      );
      expect(afterState.sharedIssueLinks).toHaveLength(1);
      expect(afterState.sharedIssueLinks[0]?.customerAppId).toBe(
        survivingApp._id,
      );

      const rejectedAfterDelete = await t.fetch("/api/feedback", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "https://portal.example",
        },
        body: JSON.stringify(
          createSubmission(appToDelete.clientKey, "App was deleted."),
        ),
      });
      expect(rejectedAfterDelete.status).toBe(400);
    },
  );
});
