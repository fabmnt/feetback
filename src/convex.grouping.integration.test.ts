import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";
import { api } from "../convex/_generated/api";
import type { Doc, Id } from "../convex/_generated/dataModel";
import schema from "../convex/schema";

const modules = import.meta.glob("../convex/**/*.*s");
const IDENTITY = { tokenIdentifier: "clerk|owner" };
const FIRST_PAGE = { numItems: 10, cursor: null };

async function setup() {
  const t = convexTest(schema, modules);
  const owner = t.withIdentity(IDENTITY);
  const stranger = t.withIdentity({ tokenIdentifier: "clerk|stranger" });
  const { customerId } = await owner.mutation(
    api.dashboard.ensureViewerUser,
    {},
  );
  await stranger.mutation(api.dashboard.ensureViewerUser, {});
  const [webAppId, mobileAppId] = await t.run(async (ctx) => {
    const insertApp = (name: string) =>
      ctx.db.insert("customerApps", {
        customerId,
        name,
        clientKey: `fbk_${name}`,
        allowedOrigins: [],
      });
    return [await insertApp("web"), await insertApp("mobile")];
  });

  const addIssue = (
    summary: string,
    reports: Array<{ day: number; appId: Id<"customerApps"> }>,
    fields: Partial<Doc<"feedbackIssues">> = {},
  ) =>
    t.run(async (ctx) => {
      const issueId = await ctx.db.insert("feedbackIssues", {
        customerId,
        summary,
        groupingKey: summary,
        status: "open",
        priority: "unset",
        primaryFeedbackType: "bug_report",
        signalScore: 1,
        signalReasons: [],
        itemCount: reports.length,
        firstSubmittedAt: date(reports[0].day),
        lastSubmittedAt: date(reports[reports.length - 1].day),
        ...fields,
      });
      const itemIds = [];
      for (const { day, appId } of reports) {
        itemIds.push(
          await ctx.db.insert("feedbackItems", {
            customerId,
            customerAppId: appId,
            issueId,
            clientKey: "fbk",
            content: `${summary} day ${day}`,
            type: "bug_report",
            media: [],
            submittedAt: date(day),
          }),
        );
      }
      for (const customerAppId of new Set(reports.map(({ appId }) => appId))) {
        await ctx.db.insert("issueCustomerApps", {
          customerId,
          issueId,
          customerAppId,
        });
      }
      return { issueId, itemIds };
    });

  const listSummaries = async (
    args: Omit<
      (typeof api.dashboard.listIssues)["_args"],
      "paginationOpts"
    > = {},
    numItems = FIRST_PAGE.numItems,
  ) => {
    const result = await owner.query(api.dashboard.listIssues, {
      ...args,
      paginationOpts: { numItems, cursor: null },
    });
    return result.page.map(({ summary }) => summary);
  };
  const getIssue = (issueId: string) =>
    owner.query(api.dashboard.getIssue, { issueId });

  return {
    t,
    owner,
    stranger,
    webAppId,
    mobileAppId,
    addIssue,
    listSummaries,
    getIssue,
  };
}

function date(day: number) {
  return `2026-01-${String(day).padStart(2, "0")}T00:00:00.000Z`;
}

describe("Inbox filters", () => {
  it("fills a page with matches that are not in the first results", async () => {
    const { addIssue, listSummaries, webAppId } = await setup();
    const reports = [{ day: 1, appId: webAppId }];
    for (let index = 0; index < 5; index++) {
      await addIssue(`noise ${index}`, reports, { signalScore: 50 });
    }
    await addIssue("match", reports, {
      signalScore: 2,
      status: "planned",
      priority: "high",
    });

    expect(
      await listSummaries({ status: "planned", priority: "high" }, 2),
    ).toEqual(["match"]);
  });

  it("sorts filtered issues and can show only the ones to review", async () => {
    const { addIssue, listSummaries, owner, webAppId } = await setup();
    const reports = [{ day: 1, appId: webAppId }];
    await addIssue("low", reports, { needsReview: true, itemCount: 2 });
    await addIssue("reviewed", reports, { needsReview: false, itemCount: 9 });
    await addIssue("high", reports, { needsReview: true, itemCount: 7 });

    expect(
      await listSummaries({ needsReview: true, sort: "item_count" }),
    ).toEqual(["high", "low"]);
    expect(await owner.query(api.dashboard.countIssuesToReview, {})).toBe(2);
  });

  it("combines the Customer App with other filters", async () => {
    const { addIssue, listSummaries, webAppId, mobileAppId } = await setup();
    await addIssue("web", [{ day: 1, appId: webAppId }]);
    await addIssue("mobile", [{ day: 1, appId: mobileAppId }]);
    await addIssue("mobile done", [{ day: 1, appId: mobileAppId }], {
      status: "closed",
    });

    expect(
      await listSummaries({ customerAppId: mobileAppId, status: "open" }),
    ).toEqual(["mobile"]);
  });

  it("continues after a bounded page with no matching issues", async () => {
    const { t, owner, addIssue, webAppId } = await setup();
    const { issueId } = await addIssue("match", [{ day: 1, appId: webAppId }], {
      status: "planned",
    });
    await t.run(async (ctx) => {
      const match = await ctx.db.get(issueId);
      if (!match) throw new Error("Missing test fixture.");
      const { _id, _creationTime, ...fields } = match;
      for (let index = 0; index < 300; index++) {
        await ctx.db.insert("feedbackIssues", {
          ...fields,
          groupingKey: `noise ${index}`,
          status: "open",
          signalScore: 50,
        });
      }
    });

    const first = await owner.query(api.dashboard.listIssues, {
      status: "planned",
      paginationOpts: { numItems: 10, cursor: null },
    });
    expect(first.page).toEqual([]);
    expect(first.isDone).toBe(false);

    const next = await owner.query(api.dashboard.listIssues, {
      status: "planned",
      paginationOpts: { numItems: 10, cursor: first.continueCursor },
    });
    expect(next.page.map(({ _id }) => _id)).toEqual([issueId]);
  });

  it("never shows or counts issues of another Customer", async () => {
    const { addIssue, stranger, webAppId } = await setup();
    await addIssue("private", [{ day: 1, appId: webAppId }], {
      needsReview: true,
    });

    const result = await stranger.query(api.dashboard.listIssues, {
      paginationOpts: FIRST_PAGE,
    });
    expect(result.page).toEqual([]);
    expect(await stranger.query(api.dashboard.countIssuesToReview, {})).toBe(0);
  });

  it("returns null when the URL holds an invalid issue id", async () => {
    const { getIssue } = await setup();
    expect(await getIssue("not-an-id")).toBeNull();
  });

  it("returns null for an issue the viewer cannot open", async () => {
    const { addIssue, stranger, webAppId } = await setup();
    const { issueId } = await addIssue("private", [
      { day: 1, appId: webAppId },
    ]);

    expect(
      await stranger.query(api.dashboard.getIssue, { issueId }),
    ).toBeNull();
  });
});

describe("Merging issues", () => {
  it("moves reports, apps and dates to the target and deletes the source", async () => {
    const { t, owner, addIssue, getIssue, webAppId, mobileAppId } =
      await setup();
    const source = await addIssue("source", [
      { day: 1, appId: mobileAppId },
      { day: 9, appId: webAppId },
    ]);
    const target = await addIssue("target", [{ day: 5, appId: webAppId }], {
      needsReview: true,
      priority: "high",
    });

    await owner.mutation(api.issueGrouping.mergeIssues, {
      sourceIssueId: source.issueId,
      targetIssueId: target.issueId,
    });

    const merged = await getIssue(target.issueId);
    expect(merged?.issue).toMatchObject({
      summary: "target",
      priority: "high",
      itemCount: 3,
      firstSubmittedAt: date(1),
      lastSubmittedAt: date(9),
      needsReview: false,
      editedByUser: true,
    });
    expect(merged?.items).toHaveLength(3);
    expect(merged?.affectedApps.map(({ name }) => name).sort()).toEqual([
      "mobile",
      "web",
    ]);
    expect(await getIssue(source.issueId)).toBeNull();
    const orphanLinks = await t.run((ctx) =>
      ctx.db
        .query("issueCustomerApps")
        .withIndex("by_issueId", (q) => q.eq("issueId", source.issueId))
        .take(1),
    );
    expect(orphanLinks).toEqual([]);
  });

  it("rejects merging an issue into itself", async () => {
    const { owner, addIssue, getIssue, webAppId } = await setup();
    const { issueId } = await addIssue("only", [{ day: 1, appId: webAppId }]);

    await expect(
      owner.mutation(api.issueGrouping.mergeIssues, {
        sourceIssueId: issueId,
        targetIssueId: issueId,
      }),
    ).rejects.toThrow("into itself");
    expect(await getIssue(issueId)).not.toBeNull();
  });

  it("rejects a source or a target of another Customer", async () => {
    const { t, stranger, owner, addIssue, webAppId } = await setup();
    const mine = await addIssue("mine", [{ day: 1, appId: webAppId }]);
    const foreignCustomerId = await t.run(async (ctx) => {
      const user = await ctx.db
        .query("users")
        .withIndex("by_tokenIdentifier", (q) =>
          q.eq("tokenIdentifier", "clerk|stranger"),
        )
        .unique();
      if (!user) throw new Error("Missing test fixture.");
      return user.customerId;
    });
    const foreign = await addIssue("foreign", [{ day: 1, appId: webAppId }], {
      customerId: foreignCustomerId,
    });

    for (const viewer of [owner, stranger]) {
      for (const [sourceIssueId, targetIssueId] of [
        [mine.issueId, foreign.issueId],
        [foreign.issueId, mine.issueId],
      ]) {
        await expect(
          viewer.mutation(api.issueGrouping.mergeIssues, {
            sourceIssueId,
            targetIssueId,
          }),
        ).rejects.toThrow("Unauthorized");
      }
    }
  });
});

describe("Splitting a report", () => {
  it("rejects a split from an issue that has since been merged", async () => {
    const { owner, addIssue, getIssue, webAppId } = await setup();
    const source = await addIssue("source", [{ day: 1, appId: webAppId }]);
    const target = await addIssue("target", [{ day: 2, appId: webAppId }]);
    await owner.mutation(api.issueGrouping.mergeIssues, {
      sourceIssueId: source.issueId,
      targetIssueId: target.issueId,
    });

    await expect(
      owner.mutation(api.issueGrouping.splitItem, {
        itemId: source.itemIds[0],
        sourceIssueId: source.issueId,
      }),
    ).rejects.toThrow("The report has moved");
    expect((await getIssue(target.issueId))?.issue.itemCount).toBe(2);
  });

  it("creates a reviewed issue and updates the one it leaves", async () => {
    const { owner, addIssue, getIssue, webAppId, mobileAppId } = await setup();
    const { issueId, itemIds } = await addIssue(
      "shared",
      [
        { day: 1, appId: webAppId },
        { day: 8, appId: mobileAppId },
      ],
      { needsReview: true },
    );

    const newIssueId = await owner.mutation(api.issueGrouping.splitItem, {
      itemId: itemIds[1],
      sourceIssueId: issueId,
    });

    const source = await getIssue(issueId);
    expect(source?.issue).toMatchObject({
      itemCount: 1,
      lastSubmittedAt: date(1),
      needsReview: false,
      editedByUser: true,
    });
    expect(source?.affectedApps.map(({ name }) => name)).toEqual(["web"]);
    const created = await getIssue(newIssueId);
    expect(created?.issue).toMatchObject({
      summary: "shared day 8",
      itemCount: 1,
      firstSubmittedAt: date(8),
      editedByUser: true,
    });
    expect(created?.affectedApps.map(({ name }) => name)).toEqual(["mobile"]);
  });

  it("keeps the app of the source while other reports use it", async () => {
    const { owner, addIssue, getIssue, webAppId } = await setup();
    const { issueId, itemIds } = await addIssue("shared", [
      { day: 1, appId: webAppId },
      { day: 2, appId: webAppId },
    ]);

    await owner.mutation(api.issueGrouping.splitItem, {
      itemId: itemIds[0],
      sourceIssueId: issueId,
    });

    const source = await getIssue(issueId);
    expect(source?.affectedApps.map(({ name }) => name)).toEqual(["web"]);
  });

  it("rejects the only report of an issue", async () => {
    const { owner, addIssue, webAppId } = await setup();
    const { issueId, itemIds } = await addIssue("one", [
      { day: 1, appId: webAppId },
    ]);

    await expect(
      owner.mutation(api.issueGrouping.splitItem, {
        itemId: itemIds[0],
        sourceIssueId: issueId,
      }),
    ).rejects.toThrow("cannot be split");
  });

  it("rejects a report of another Customer", async () => {
    const { stranger, addIssue, webAppId } = await setup();
    const { issueId, itemIds } = await addIssue("two", [
      { day: 1, appId: webAppId },
      { day: 2, appId: webAppId },
    ]);

    await expect(
      stranger.mutation(api.issueGrouping.splitItem, {
        itemId: itemIds[0],
        sourceIssueId: issueId,
      }),
    ).rejects.toThrow("Unauthorized");
  });
});
