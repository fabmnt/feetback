import { ConvexError, v } from "convex/values";
import { deriveAllowedOrigin } from "../src/lib/app-origin";
import { mutation, query } from "./_generated/server";
import { getViewerCustomerId } from "./dashboard";

const CLIENT_KEY_PREFIX = "fbk";
const CLIENT_KEY_RANDOM_LENGTH = 24;
const MAX_CUSTOMER_APPS = 50;

const appReceptionStatus = v.object({
  appId: v.id("customerApps"),
  name: v.string(),
  clientKey: v.string(),
  allowedOrigins: v.array(v.string()),
  status: v.union(
    v.literal("pending"),
    v.literal("receiving"),
    v.literal("paused"),
  ),
  firstFeedbackAt: v.union(v.string(), v.null()),
});

/**
 * Creates a Customer App during onboarding with an automatically derived
 * Allowed Origin from the provided app URL.
 */
export const createOnboardingApp = mutation({
  args: {
    name: v.string(),
    appUrl: v.string(),
  },
  returns: appReceptionStatus,
  handler: async (ctx, args) => {
    const customerId = await getViewerCustomerId(ctx);
    const name = args.name.trim();

    if (!name) {
      throw new ConvexError("Customer App name is required.");
    }

    const origin = deriveAllowedOrigin(args.appUrl);

    if (!origin) {
      throw new ConvexError(
        "Enter a valid http:// or https:// URL for your Customer App.",
      );
    }

    const clientKey = generateClientKey();
    const appId = await ctx.db.insert("customerApps", {
      customerId,
      name,
      clientKey,
      allowedOrigins: [origin],
    });

    return {
      appId,
      name,
      clientKey,
      allowedOrigins: [origin],
      status: "pending" as const,
      firstFeedbackAt: null,
    };
  },
});

/**
 * Returns the authenticated Customer's apps together with live reception status
 * ("pending" until the first real Feedback Item arrives, then "receiving").
 */
export const getAppsReceptionStatus = query({
  args: {},
  returns: v.array(appReceptionStatus),
  handler: async (ctx) => {
    const customerId = await getViewerCustomerId(ctx);
    const apps = await ctx.db
      .query("customerApps")
      .withIndex("by_customerId", (q) => q.eq("customerId", customerId))
      .take(MAX_CUSTOMER_APPS);

    return await Promise.all(
      apps.map(async (app) => {
        const firstItem = await ctx.db
          .query("feedbackItems")
          .withIndex("by_customerAppId", (q) => q.eq("customerAppId", app._id))
          .order("asc")
          .first();

        return {
          appId: app._id,
          name: app.name,
          clientKey: app.clientKey,
          allowedOrigins: app.allowedOrigins,
          status:
            app.isActive === false
              ? ("paused" as const)
              : firstItem
                ? ("receiving" as const)
                : ("pending" as const),
          firstFeedbackAt: firstItem?.submittedAt ?? null,
        };
      }),
    );
  },
});

function generateClientKey() {
  const bytes = crypto.getRandomValues(
    new Uint8Array(CLIENT_KEY_RANDOM_LENGTH / 2),
  );
  const random = Array.from(bytes, (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");

  return `${CLIENT_KEY_PREFIX}_${random}`;
}
