import { paginationOptsValidator } from "convex/server";
import { ConvexError, v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, type QueryCtx, query } from "./_generated/server";

const issueStatus = v.union(
  v.literal("open"),
  v.literal("planned"),
  v.literal("in_progress"),
  v.literal("resolved"),
  v.literal("closed"),
);

const priority = v.union(
  v.literal("unset"),
  v.literal("low"),
  v.literal("medium"),
  v.literal("high"),
  v.literal("urgent"),
);

const feedbackType = v.union(
  v.literal("bug_report"),
  v.literal("complaint"),
  v.literal("security_concern"),
  v.literal("improvement_suggestion"),
  v.literal("performance_issue"),
  v.literal("question"),
  v.literal("other"),
  v.literal("uncategorized"),
);

const viewerUser = v.object({
  customerId: v.id("customers"),
  userId: v.id("users"),
});

async function getDemoCustomerId(ctx: QueryCtx) {
  const customer = await ctx.db
    .query("customers")
    .withIndex("by_slug", (q) => q.eq("slug", "demo"))
    .unique();

  if (!customer) {
    return null;
  }

  return customer._id;
}

export async function getViewerCustomerId(ctx: QueryCtx) {
  const identity = await ctx.auth.getUserIdentity();

  if (!identity) {
    return await getDemoCustomerId(ctx);
  }

  const user = await ctx.db
    .query("users")
    .withIndex("by_tokenIdentifier", (q) =>
      q.eq("tokenIdentifier", identity.tokenIdentifier),
    )
    .unique();

  if (!user) {
    throw new Error("No Feetback User is linked to this identity.");
  }

  return user.customerId;
}

export const currentUser = query({
  args: {},
  returns: v.union(viewerUser, v.null()),
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();

    if (!identity) {
      return null;
    }

    const user = await ctx.db
      .query("users")
      .withIndex("by_tokenIdentifier", (q) =>
        q.eq("tokenIdentifier", identity.tokenIdentifier),
      )
      .unique();

    return user ? { customerId: user.customerId, userId: user._id } : null;
  },
});

export const ensureViewerUser = mutation({
  args: {},
  returns: viewerUser,
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();

    if (!identity) {
      throw new ConvexError("Authentication is required.");
    }

    const existingUser = await ctx.db
      .query("users")
      .withIndex("by_tokenIdentifier", (q) =>
        q.eq("tokenIdentifier", identity.tokenIdentifier),
      )
      .unique();

    if (existingUser) {
      return { customerId: existingUser.customerId, userId: existingUser._id };
    }

    const customerSlug = `customer-${identity.tokenIdentifier}`;
    const existingCustomer = await ctx.db
      .query("customers")
      .withIndex("by_slug", (q) => q.eq("slug", customerSlug))
      .unique();
    const customerId =
      existingCustomer?._id ??
      (await ctx.db.insert("customers", {
        name: identity.name?.trim() || identity.email?.trim() || "Customer",
        slug: customerSlug,
      }));

    const userId = await ctx.db.insert("users", {
      customerId,
      tokenIdentifier: identity.tokenIdentifier,
      ...(identity.email ? { email: identity.email } : {}),
      ...(identity.name ? { name: identity.name } : {}),
    });

    return { customerId, userId };
  },
});

export async function ensureIssueBelongsToViewer(
  ctx: QueryCtx,
  issueId: Id<"feedbackIssues">,
) {
  const customerId = await getViewerCustomerId(ctx);

  if (!customerId) {
    throw new Error("No Customer is available for this dashboard.");
  }

  const issue = await ctx.db.get(issueId);

  if (!issue || issue.customerId !== customerId) {
    throw new Error("Unauthorized");
  }

  return { customerId, issue };
}

async function affectedAppsForIssue(
  ctx: QueryCtx,
  issueId: Id<"feedbackIssues">,
) {
  const links = await ctx.db
    .query("issueCustomerApps")
    .withIndex("by_issueId", (q) => q.eq("issueId", issueId))
    .take(20);

  return await Promise.all(
    links.map(async (link) => {
      const app = await ctx.db.get(link.customerAppId);
      return app
        ? { id: app._id, name: app.name, clientKey: app.clientKey }
        : null;
    }),
  ).then((apps) => apps.filter((app) => app !== null));
}

const inboxSort = v.union(
  v.literal("signal"),
  v.literal("recency"),
  v.literal("item_count"),
);

const SORT_INDEXES = {
  signal: "by_customerId_and_signalScore",
  recency: "by_customerId_and_lastSubmittedAt",
  item_count: "by_customerId_and_itemCount",
} as const;

// The Inbox shows "99+" above this, so larger counts are never read.
const REVIEW_COUNT_LIMIT = 100;
const MAX_INBOX_ROWS_PER_PAGE = 240;

/**
 * Lists the Customer's Feedback Issues. Filters can be combined with each
 * other and with any sort. A text search returns results by relevance instead
 * of `sort`. With `customerAppId`, pages can be shorter than requested while
 * more results remain, so callers must rely on `isDone`.
 */
export const listIssues = query({
  args: {
    customerAppId: v.optional(v.id("customerApps")),
    status: v.optional(issueStatus),
    priority: v.optional(priority),
    primaryFeedbackType: v.optional(feedbackType),
    needsReview: v.optional(v.boolean()),
    search: v.optional(v.string()),
    sort: v.optional(inboxSort),
    paginationOpts: paginationOptsValidator,
  },
  handler: async (ctx, args) => {
    const customerId = await getViewerCustomerId(ctx);

    if (!customerId) {
      return {
        page: [],
        isDone: true,
        continueCursor: "",
      };
    }

    const { customerAppId } = args;

    if (customerAppId) {
      const app = await ctx.db.get(customerAppId);

      if (!app || app.customerId !== customerId) {
        throw new Error("Unauthorized");
      }
    }

    const search = args.search?.trim();
    const issues = ctx.db.query("feedbackIssues");
    const orderedIssues = search
      ? issues.withSearchIndex("search_summary", (q) => {
          let match = q.search("summary", search).eq("customerId", customerId);
          if (args.status) match = match.eq("status", args.status);
          if (args.priority) match = match.eq("priority", args.priority);
          if (args.primaryFeedbackType) {
            match = match.eq("primaryFeedbackType", args.primaryFeedbackType);
          }
          if (args.needsReview) match = match.eq("needsReview", true);
          return match;
        })
      : issues
          .withIndex(SORT_INDEXES[args.sort ?? "signal"], (q) =>
            q.eq("customerId", customerId),
          )
          .order("desc")
          .filter((q) =>
            q.and(
              args.status ? q.eq(q.field("status"), args.status) : true,
              args.priority ? q.eq(q.field("priority"), args.priority) : true,
              args.primaryFeedbackType
                ? q.eq(q.field("primaryFeedbackType"), args.primaryFeedbackType)
                : true,
              args.needsReview ? q.eq(q.field("needsReview"), true) : true,
            ),
          );
    const result = await orderedIssues.paginate({
      ...args.paginationOpts,
      maximumRowsRead: Math.min(
        args.paginationOpts.maximumRowsRead ?? MAX_INBOX_ROWS_PER_PAGE,
        MAX_INBOX_ROWS_PER_PAGE,
      ),
    });
    if (!customerAppId) return result;

    const included = await Promise.all(
      result.page.map((issue) =>
        isIssueInCustomerApp(ctx, issue._id, customerAppId),
      ),
    );

    return {
      ...result,
      page: result.page.filter((_, index) => included[index]),
    };
  },
});

async function isIssueInCustomerApp(
  ctx: QueryCtx,
  issueId: Id<"feedbackIssues">,
  customerAppId: Id<"customerApps">,
) {
  const link = await ctx.db
    .query("issueCustomerApps")
    .withIndex("by_issueId_and_customerAppId", (q) =>
      q.eq("issueId", issueId).eq("customerAppId", customerAppId),
    )
    .unique();
  return link !== null;
}

/** Issues waiting for a User's review, counted up to REVIEW_COUNT_LIMIT. */
export const countIssuesToReview = query({
  args: {},
  returns: v.number(),
  handler: async (ctx) => {
    const customerId = await getViewerCustomerId(ctx);

    if (!customerId) {
      return 0;
    }

    const issues = await ctx.db
      .query("feedbackIssues")
      .withIndex("by_customerId_and_needsReview", (q) =>
        q.eq("customerId", customerId).eq("needsReview", true),
      )
      .take(REVIEW_COUNT_LIMIT);
    return issues.length;
  },
});

export const getIssue = query({
  // The id comes from the page URL, so it can be any text.
  args: {
    issueId: v.string(),
  },
  handler: async (ctx, args) => {
    const issueId = ctx.db.normalizeId("feedbackIssues", args.issueId);

    // AI triage and merges delete issues whose items join another issue, so a
    // dashboard page can outlive the issue it shows.
    if (!issueId) return null;

    const customerId = await getViewerCustomerId(ctx);
    const issue = await ctx.db.get(issueId);
    if (!issue || issue.customerId !== customerId) return null;
    const itemDocs = await ctx.db
      .query("feedbackItems")
      .withIndex("by_issueId", (q) => q.eq("issueId", issue._id))
      .order("desc")
      .take(50);
    const apps = await affectedAppsForIssue(ctx, issue._id);

    return {
      issue,
      affectedApps: apps,
      items: await Promise.all(
        itemDocs.map((item) => withMediaUrls(ctx, item)),
      ),
    };
  },
});

// Storage files are served through signed URLs minted at query time, so media
// entries are hydrated with a `url` field before reaching the dashboard.
async function withMediaUrls(ctx: QueryCtx, item: Doc<"feedbackItems">) {
  return {
    ...item,
    media: await Promise.all(
      item.media.map(async (entry) => ({
        ...entry,
        url: entry.storageId ? await ctx.storage.getUrl(entry.storageId) : null,
      })),
    ),
  };
}

/** Updates an issue and marks it as reviewed; no changes approves it as is. */
export const updateIssue = mutation({
  args: {
    issueId: v.id("feedbackIssues"),
    status: v.optional(issueStatus),
    priority: v.optional(priority),
    primaryFeedbackType: v.optional(feedbackType),
  },
  handler: async (ctx, args) => {
    const { issue } = await ensureIssueBelongsToViewer(ctx, args.issueId);

    // Any User edit counts as reviewing the AI triage of this issue.
    await ctx.db.patch(issue._id, {
      needsReview: false,
      editedByUser: true,
      ...(args.status ? { status: args.status } : {}),
      ...(args.priority ? { priority: args.priority } : {}),
      ...(args.primaryFeedbackType
        ? { primaryFeedbackType: args.primaryFeedbackType }
        : {}),
    });

    return await ctx.db.get(issue._id);
  },
});
