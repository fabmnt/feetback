"use client";

import { ClerkProvider, useAuth } from "@clerk/nextjs";
import { ConvexProvider, ConvexReactClient } from "convex/react";
import { ConvexProviderWithClerk } from "convex/react-clerk";
import type { ReactNode } from "react";

import {
  AFTER_SIGN_OUT_URL,
  DASHBOARD_PATH,
  getClerkPublishableKey,
} from "@/lib/clerk-config";

let cachedConvexClient: ConvexReactClient | null = null;

function getConvexClient() {
  if (cachedConvexClient) {
    return cachedConvexClient;
  }

  const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL?.trim();

  if (!convexUrl) {
    throw new Error("NEXT_PUBLIC_CONVEX_URL is not configured.");
  }

  cachedConvexClient = new ConvexReactClient(convexUrl);
  return cachedConvexClient;
}

export function ConvexClientProvider({ children }: { children: ReactNode }) {
  const convex = getConvexClient();
  const clerkPublishableKey = getClerkPublishableKey();

  if (!clerkPublishableKey) {
    return <ConvexProvider client={convex}>{children}</ConvexProvider>;
  }

  return (
    <ClerkProvider
      publishableKey={clerkPublishableKey}
      signInFallbackRedirectUrl={DASHBOARD_PATH}
      signUpFallbackRedirectUrl={DASHBOARD_PATH}
      afterSignOutUrl={AFTER_SIGN_OUT_URL}
    >
      <AuthenticatedConvexProvider convex={convex}>
        {children}
      </AuthenticatedConvexProvider>
    </ClerkProvider>
  );
}

function AuthenticatedConvexProvider({
  children,
  convex,
}: {
  children: ReactNode;
  convex: ConvexReactClient;
}) {
  return (
    <ConvexProviderWithClerk client={convex} useAuth={useAuth}>
      {children}
    </ConvexProviderWithClerk>
  );
}
