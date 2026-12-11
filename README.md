# Feetback

Feetback is a product for collecting, organizing, and reviewing feedback from users inside customer web applications.

The product has three main parts:

- **Embeddable script** (`src/feetback`, built to `public/feetback.js`): a framework-free script Customers embed in their Customer App with a small settings snippet. It renders an isolated Script UI (Shadow DOM) with a feedback button and popover, captures an automatic screenshot, supports element selection and image uploads, and sends Feedback Submissions to the Feetback API.
- **Customer dashboard** (`src/app/dashboard`): where Users review grouped Feedback Issues, inspect evidence including stored screenshots and uploaded images, and manage Customer Apps (Client Keys, Allowed Origins, and the embed snippet).
- **Landing page** (`src/app/page.tsx`): the public marketing surface for the product.

## Development

```bash
pnpm install
pnpm dev        # runs `convex dev` and `next dev` together
pnpm build      # builds the embeddable script, then the Next.js app
pnpm lint       # biome check
pnpm format     # biome format
pnpm typecheck
pnpm test
```

The app requires these Next.js public environment variables:

- `NEXT_PUBLIC_CONVEX_URL` points at the Convex deployment.
- `NEXT_PUBLIC_CONVEX_SITE_URL` points at the Convex HTTP site URL.
- `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` enables Clerk authentication for the landing page and Dashboard.

`convex dev` sets the two Convex variables in `.env.local`. Without `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, the public landing page and demo app still load, but `/dashboard` stays locked and refuses access until authentication is configured.

### Authentication setup (Clerk + Convex)

Configure Clerk separately for each environment (for example, development and production):

1. **Clerk instance**: Enable **Email + password** (with password recovery enabled) and **Google** OAuth in the Clerk Dashboard.
2. **Convex JWT template**: In Clerk Dashboard, create a JWT template using the **Convex** preset (template name `convex`) and copy its **Issuer** URL (for example `https://<instance>.clerk.accounts.dev` in development, or your custom Clerk frontend domain in production).
3. **Convex deployment env var**: Set `CLERK_JWT_ISSUER_DOMAIN` on the matching Convex deployment so `convex/auth.config.ts` trusts only that environment's Clerk issuer:

```bash
pnpm exec convex env set CLERK_JWT_ISSUER_DOMAIN https://<instance>.clerk.accounts.dev
```

4. **Next.js env var**: Add `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` for that same Clerk instance in `.env.local` (or your hosting environment variables).

Sign-up and sign-in from the landing page or `/dashboard` redirect to `/dashboard`, where a Customer workspace and User record are provisioned automatically and idempotently on first login. Signing out from the Dashboard sidebar returns to `/`.

When `pnpm dev` starts, the built-in demo Customer App automatically includes the current Git branch and full commit hash in each Feedback Item. For another Customer App tested locally, include the source revision in the script settings:

```js
window.FeetbackSettings = {
  clientKey: "your-client-key",
  developmentContext: {
    branch: "feature/feedback-context",
    commit: "0123456789abcdef0123456789abcdef01234567"
  }
};
```

Production settings can omit `developmentContext`.

The first-run guide derives an Allowed Origin from the app URL. Copy the snippet into the Customer App and send a report to confirm receipt. You can pause the guide and resume it from the Inbox.

The demo validates submissions without storing them. To collect reports from the landing page, register it separately, allow its origin and configure `FEETBACK_LANDING_CLIENT_KEY` in Next.js. Without a key, the landing page omits the feedback button.

Customer Apps created in Settings start with no Allowed Origins and reject feedback until at least one origin is saved in Dashboard Settings.

Feedback submissions are limited to 10 per minute per Client Key, with a burst capacity of 3. Limited requests return HTTP `429` and a `Retry-After` header.

Useful routes once the dev server is running:

- `/demo/customer-app` — demo Customer App with the script embedded through a real script tag.
- `/dashboard` — Feetback dashboard reviewing the submitted feedback.
- `/dashboard/settings` — manage Customer Apps, Client Keys, Allowed Origins, and embed snippets.

## Docs

- `CONTEXT.md` — product glossary and shared language.
- `docs/adr` — accepted architecture decisions (Shadow DOM boundary, framework-free script runtime).
- `docs/prd` — product requirements, starting with the embeddable script v1.
