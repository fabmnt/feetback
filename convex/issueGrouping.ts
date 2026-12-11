// User corrections to how Feedback Items are grouped into Feedback Issues.
// Both operations mark the issues as edited, so AI triage leaves them alone.
import { ConvexError, v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { type MutationCtx, mutation } from "./_generated/server";
import { ensureIssueBelongsToViewer, getViewerCustomerId } from "./dashboard";
import {
  buildIssueSignal,
  deleteEmptyIssue,
  ensureIssueCustomerAppLink,
  signalInputFromItem,
  summarizeContent,
} from "./lib/issues";

// Keeps a merge inside the write limits of one transaction.
const MAX_MERGE_ITEMS = 500;

const REVIEWED_BY_USER = { needsReview: false, editedByUser: true } as const;

/**
 * Moves every Feedback Item of the source issue into the target and deletes
 * the source. The target keeps its own title, status, priority and type.
 */
export const mergeIssues = mutation({
  args: {
    sourceIssueId: v.id("feedbackIssues"),
    targetIssueId: v.id("feedbackIssues"),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    if (args.sourceIssueId === args.targetIssueId) {
      throw new ConvexError("An issue cannot be merged into itself.");
    }

    const { issue: source } = await ensureIssueBelongsToViewer(
      ctx,
      args.sourceIssueId,
    );
    const { issue: target } = await ensureIssueBelongsToViewer(
      ctx,
      args.targetIssueId,
    );
    const items = await ctx.db
      .query("feedbackItems")
      .withIndex("by_issueId", (q) => q.eq("issueId", source._id))
      .take(MAX_MERGE_ITEMS + 1);

    if (items.length > MAX_MERGE_ITEMS) {
      throw new ConvexError(
        `Issues with more than ${MAX_MERGE_ITEMS} reports cannot be merged.`,
      );
    }

    for (const item of items) {
      await ctx.db.patch(item._id, { issueId: target._id });
    }
    for (const customerAppId of new Set(
      items.map((item) => item.customerAppId),
    )) {
      await ensureIssueCustomerAppLink(
        ctx,
        target.customerId,
        target._id,
        customerAppId,
      );
    }

    await deleteEmptyIssue(ctx, source._id);
    await refreshIssueTotals(ctx, target, target.itemCount + items.length);
    return null;
  },
});

/**
 * Moves one Feedback Item out of its issue into a new open issue and returns
 * the new issue's id.
 */
export const splitItem = mutation({
  args: {
    itemId: v.id("feedbackItems"),
    sourceIssueId: v.id("feedbackIssues"),
  },
  returns: v.id("feedbackIssues"),
  handler: async (ctx, args) => {
    await getViewerCustomerId(ctx);
    const item = await ctx.db.get(args.itemId);

    if (!item) {
      throw new ConvexError("Unknown Feedback Item.");
    }

    const { issue: source } = await ensureIssueBelongsToViewer(
      ctx,
      item.issueId,
    );

    if (source._id !== args.sourceIssueId) {
      throw new ConvexError(
        "The report has moved. Open its current issue to split it.",
      );
    }

    if (source.itemCount < 2) {
      throw new ConvexError("The only report of an issue cannot be split.");
    }

    const newIssueId = await ctx.db.insert("feedbackIssues", {
      customerId: source.customerId,
      summary: summarizeContent(item.content),
      // Grouping keys are unique per Customer and the source may already own
      // the one derived from this text.
      groupingKey: `split:${item._id}`,
      status: "open",
      priority: "unset",
      primaryFeedbackType: item.type,
      ...buildIssueSignal(signalInputFromItem(item, 1)),
      itemCount: 1,
      ...REVIEWED_BY_USER,
      firstSubmittedAt: item.submittedAt,
      lastSubmittedAt: item.submittedAt,
    });
    await ctx.db.patch(item._id, { issueId: newIssueId });
    await ensureIssueCustomerAppLink(
      ctx,
      item.customerId,
      newIssueId,
      item.customerAppId,
    );
    await removeUnusedAppLink(ctx, source._id, item.customerAppId);
    await refreshIssueTotals(ctx, source, source.itemCount - 1);
    return newIssueId;
  },
});

async function refreshIssueTotals(
  ctx: MutationCtx,
  issue: Doc<"feedbackIssues">,
  itemCount: number,
) {
  const issueItems = () =>
    ctx.db
      .query("feedbackItems")
      .withIndex("by_issueId_and_submittedAt", (q) =>
        q.eq("issueId", issue._id),
      );
  const oldest = await issueItems().order("asc").first();
  const newest = await issueItems().order("desc").first();

  if (!oldest || !newest) {
    throw new Error("Feedback Issue has no Feedback Items.");
  }

  await ctx.db.patch(issue._id, {
    itemCount,
    ...buildIssueSignal(signalInputFromItem(newest, itemCount)),
    ...REVIEWED_BY_USER,
    firstSubmittedAt: oldest.submittedAt,
    lastSubmittedAt: newest.submittedAt,
  });
}

async function removeUnusedAppLink(
  ctx: MutationCtx,
  issueId: Id<"feedbackIssues">,
  customerAppId: Id<"customerApps">,
) {
  const remainingItem = await ctx.db
    .query("feedbackItems")
    .withIndex("by_issueId_and_customerAppId", (q) =>
      q.eq("issueId", issueId).eq("customerAppId", customerAppId),
    )
    .first();

  if (remainingItem) {
    return;
  }

  const link = await ctx.db
    .query("issueCustomerApps")
    .withIndex("by_issueId_and_customerAppId", (q) =>
      q.eq("issueId", issueId).eq("customerAppId", customerAppId),
    )
    .unique();

  if (link) {
    await ctx.db.delete(link._id);
  }
}
