import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import {
  internalMutation,
  type MutationCtx,
  mutation,
  type QueryCtx,
  query,
} from "./_generated/server";
import { getViewerCustomerId } from "./dashboard";
import {
  buildIssueSignal,
  deleteEmptyIssue,
  signalInputFromItem,
} from "./lib/issues";

const CLIENT_KEY_PREFIX = "fbk";
const CLIENT_KEY_RANDOM_LENGTH = 24;
const MAX_KEY_GENERATION_ATTEMPTS = 5;
const DELETE_BATCH_SIZE = 100;
const ORIGIN_PROTOCOLS = new Set(["http:", "https:"]);

export const list = query({
  args: {},
  handler: async (ctx) => {
    const customerId = await getViewerCustomerId(ctx);

    if (!customerId) {
      return [];
    }

    const apps = await ctx.db
      .query("customerApps")
      .withIndex("by_customerId", (q) => q.eq("customerId", customerId))
      .take(50);

    return await Promise.all(
      apps.map(async (app) => {
        const lastFeedbackAt =
          app.lastFeedbackAt ??
          (await getLatestFeedbackTimestamp(ctx, app._id));
        return {
          ...app,
          isActive: app.isActive !== false,
          lastFeedbackAt,
          installationStatus: lastFeedbackAt
            ? ("installed" as const)
            : ("pending" as const),
        };
      }),
    );
  },
});

export const createCustomerApp = mutation({
  args: { name: v.string() },
  handler: async (ctx, args) => {
    const customerId = await requireAuthenticatedCustomerId(ctx);
    const name = args.name.trim();

    if (!name) {
      throw new ConvexError("Customer App name is required.");
    }

    const clientKey = await generateUniqueClientKey(ctx);
    const customerAppId = await ctx.db.insert("customerApps", {
      customerId,
      name,
      clientKey,
      allowedOrigins: [],
      isActive: true,
    });

    return await ctx.db.get(customerAppId);
  },
});

export const updateCustomerApp = mutation({
  args: {
    customerAppId: v.id("customerApps"),
    name: v.string(),
    allowedOrigins: v.array(v.string()),
  },
  handler: async (ctx, args) => {
    const { app } = await requireOwnedCustomerApp(ctx, args.customerAppId);
    const name = args.name.trim();

    if (!name) {
      throw new ConvexError("Customer App name is required.");
    }

    const { origins, invalidOrigins } = normalizeAllowedOrigins(
      args.allowedOrigins,
    );

    if (invalidOrigins.length > 0) {
      throw new ConvexError(
        `Invalid Allowed Origins: ${invalidOrigins.join(", ")}`,
      );
    }

    await ctx.db.patch(app._id, { name, allowedOrigins: origins });

    return await ctx.db.get(app._id);
  },
});

export const setReceptionEnabled = mutation({
  args: {
    customerAppId: v.id("customerApps"),
    isActive: v.boolean(),
  },
  handler: async (ctx, args) => {
    const { app } = await requireOwnedCustomerApp(ctx, args.customerAppId);

    await ctx.db.patch(app._id, { isActive: args.isActive });

    return await ctx.db.get(app._id);
  },
});

export const regenerateClientKey = mutation({
  args: {
    customerAppId: v.id("customerApps"),
  },
  handler: async (ctx, args) => {
    const { app } = await requireOwnedCustomerApp(ctx, args.customerAppId);
    const nextClientKey = await generateUniqueClientKey(ctx, app.clientKey);

    await ctx.db.patch(app._id, { clientKey: nextClientKey });

    return await ctx.db.get(app._id);
  },
});

export const deleteCustomerApp = mutation({
  args: {
    customerAppId: v.id("customerApps"),
  },
  returns: v.object({
    deletedCustomerAppId: v.id("customerApps"),
    remainingCleanupScheduled: v.boolean(),
  }),
  handler: async (ctx, args) => {
    const { app } = await requireOwnedCustomerApp(ctx, args.customerAppId);

    await ctx.db.delete(app._id);
    const hasMore = await cleanupCustomerAppDataBatch(ctx, app._id);

    if (hasMore) {
      await ctx.scheduler.runAfter(
        0,
        internal.customerApps.cleanupDeletedAppBatch,
        { customerAppId: app._id },
      );
    }

    return {
      deletedCustomerAppId: app._id,
      remainingCleanupScheduled: hasMore,
    };
  },
});

export const cleanupDeletedAppBatch = internalMutation({
  args: {
    customerAppId: v.id("customerApps"),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const hasMore = await cleanupCustomerAppDataBatch(ctx, args.customerAppId);

    if (hasMore) {
      await ctx.scheduler.runAfter(
        0,
        internal.customerApps.cleanupDeletedAppBatch,
        { customerAppId: args.customerAppId },
      );
    }

    return null;
  },
});

async function requireAuthenticatedCustomerId(ctx: QueryCtx) {
  const identity = await ctx.auth.getUserIdentity();

  if (!identity) {
    throw new ConvexError("Authentication is required.");
  }

  const user = await ctx.db
    .query("users")
    .withIndex("by_tokenIdentifier", (q) =>
      q.eq("tokenIdentifier", identity.tokenIdentifier),
    )
    .unique();

  if (!user) {
    throw new ConvexError("No Feetback User is linked to this identity.");
  }

  return user.customerId;
}

async function requireOwnedCustomerApp(
  ctx: QueryCtx,
  customerAppId: Id<"customerApps">,
) {
  const customerId = await requireAuthenticatedCustomerId(ctx);
  const app = await ctx.db.get(customerAppId);

  if (!app || app.customerId !== customerId) {
    throw new ConvexError("Unknown Customer App.");
  }

  return { customerId, app };
}

async function getLatestFeedbackTimestamp(
  ctx: QueryCtx,
  customerAppId: Id<"customerApps">,
) {
  const latestItem = await ctx.db
    .query("feedbackItems")
    .withIndex("by_customerAppId_and_submittedAt", (q) =>
      q.eq("customerAppId", customerAppId),
    )
    .order("desc")
    .first();

  return latestItem?.submittedAt ?? null;
}

async function cleanupCustomerAppDataBatch(
  ctx: MutationCtx,
  customerAppId: Id<"customerApps">,
) {
  const items = await ctx.db
    .query("feedbackItems")
    .withIndex("by_customerAppId", (q) => q.eq("customerAppId", customerAppId))
    .take(DELETE_BATCH_SIZE + 1);
  const hasMoreItems = items.length > DELETE_BATCH_SIZE;
  const batch = items.slice(0, DELETE_BATCH_SIZE);
  const deletedCountByIssue = new Map<Id<"feedbackIssues">, number>();

  for (const item of batch) {
    await deleteItemEmbeddings(ctx, item._id);
    await deleteItemMedia(ctx, item.media);
    await ctx.db.delete(item._id);
    deletedCountByIssue.set(
      item.issueId,
      (deletedCountByIssue.get(item.issueId) ?? 0) + 1,
    );
  }

  for (const [issueId, deletedCount] of deletedCountByIssue) {
    await reconcileIssueAfterAppItemDeletion(
      ctx,
      issueId,
      customerAppId,
      deletedCount,
    );
  }

  if (hasMoreItems) {
    return true;
  }

  const remainingLinks = await ctx.db
    .query("issueCustomerApps")
    .withIndex("by_customerAppId", (q) => q.eq("customerAppId", customerAppId))
    .take(DELETE_BATCH_SIZE + 1);
  const hasMoreLinks = remainingLinks.length > DELETE_BATCH_SIZE;

  for (const link of remainingLinks.slice(0, DELETE_BATCH_SIZE)) {
    await ctx.db.delete(link._id);
    const remainingIssueItem = await ctx.db
      .query("feedbackItems")
      .withIndex("by_issueId", (q) => q.eq("issueId", link.issueId))
      .first();

    if (!remainingIssueItem) {
      const issue = await ctx.db.get(link.issueId);
      if (issue) {
        await deleteEmptyIssue(ctx, issue._id);
      }
    }
  }

  return hasMoreLinks;
}

async function deleteItemEmbeddings(
  ctx: MutationCtx,
  itemId: Id<"feedbackItems">,
) {
  const embeddings = ctx.db
    .query("feedbackItemEmbeddings")
    .withIndex("by_itemId", (q) => q.eq("itemId", itemId));

  for await (const embedding of embeddings) {
    await ctx.db.delete(embedding._id);
  }
}

async function deleteItemMedia(
  ctx: MutationCtx,
  media: ReadonlyArray<{ storageId?: Id<"_storage"> }>,
) {
  for (const entry of media) {
    if (!entry.storageId) {
      continue;
    }

    try {
      await ctx.storage.delete(entry.storageId);
    } catch {
      // Storage blobs may already be removed; cleanup should still proceed.
    }
  }
}

async function reconcileIssueAfterAppItemDeletion(
  ctx: MutationCtx,
  issueId: Id<"feedbackIssues">,
  customerAppId: Id<"customerApps">,
  deletedCount: number,
) {
  const issue = await ctx.db.get(issueId);

  if (!issue) {
    return;
  }

  const issueItems = () =>
    ctx.db
      .query("feedbackItems")
      .withIndex("by_issueId_and_submittedAt", (q) => q.eq("issueId", issueId));
  const oldest = await issueItems().order("asc").first();
  const newest = await issueItems().order("desc").first();

  if (!oldest || !newest) {
    await deleteEmptyIssue(ctx, issueId);
    return;
  }

  const remainingAppItem = await ctx.db
    .query("feedbackItems")
    .withIndex("by_issueId_and_customerAppId", (q) =>
      q.eq("issueId", issueId).eq("customerAppId", customerAppId),
    )
    .first();

  if (!remainingAppItem) {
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

  const nextItemCount = Math.max(1, issue.itemCount - deletedCount);

  await ctx.db.patch(issueId, {
    itemCount: nextItemCount,
    ...buildIssueSignal(signalInputFromItem(newest, nextItemCount)),
    firstSubmittedAt: oldest.submittedAt,
    lastSubmittedAt: newest.submittedAt,
  });
}

async function generateUniqueClientKey(
  ctx: QueryCtx,
  previousClientKey?: string,
) {
  for (let attempt = 0; attempt < MAX_KEY_GENERATION_ATTEMPTS; attempt++) {
    const candidate = generateClientKey();

    if (candidate === previousClientKey) {
      continue;
    }

    const existing = await ctx.db
      .query("customerApps")
      .withIndex("by_clientKey", (q) => q.eq("clientKey", candidate))
      .unique();

    if (!existing) {
      return candidate;
    }
  }

  throw new ConvexError("Could not generate a unique Client Key.");
}

function generateClientKey() {
  const bytes = crypto.getRandomValues(
    new Uint8Array(CLIENT_KEY_RANDOM_LENGTH / 2),
  );
  const random = Array.from(bytes, (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");

  return `${CLIENT_KEY_PREFIX}_${random}`;
}

// Allowed Origins must match the origin format browsers send in the Origin
// header (protocol://host[:port]) so submissions can be compared exactly.
function normalizeAllowedOrigins(values: string[]) {
  const origins: string[] = [];
  const invalidOrigins: string[] = [];

  for (const value of values) {
    const trimmed = value.trim();

    if (!trimmed) {
      continue;
    }

    let origin: string | null = null;

    try {
      const url = new URL(trimmed);
      const isPlainOrigin =
        ORIGIN_PROTOCOLS.has(url.protocol) &&
        url.pathname === "/" &&
        !url.search &&
        !url.hash;
      origin = isPlainOrigin ? url.origin : null;
    } catch {
      origin = null;
    }

    if (origin && !origins.includes(origin)) {
      origins.push(origin);
    } else if (!origin) {
      invalidOrigins.push(trimmed);
    }
  }

  return { origins, invalidOrigins };
}
