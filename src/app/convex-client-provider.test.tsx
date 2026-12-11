import { cleanup, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@clerk/nextjs", () => ({
  useAuth: vi.fn(),
  ClerkProvider: ({
    children,
    publishableKey,
    signInFallbackRedirectUrl,
    signUpFallbackRedirectUrl,
    afterSignOutUrl,
  }: {
    children: ReactNode;
    publishableKey?: string;
    signInFallbackRedirectUrl?: string;
    signUpFallbackRedirectUrl?: string;
    afterSignOutUrl?: string;
  }) => (
    <div
      data-testid="clerk-provider"
      data-key={publishableKey}
      data-signin-redirect={signInFallbackRedirectUrl}
      data-signup-redirect={signUpFallbackRedirectUrl}
      data-signout-url={afterSignOutUrl}
    >
      {children}
    </div>
  ),
}));

vi.mock("convex/react", () => ({
  ConvexReactClient: class MockConvexReactClient {
    url: string;
    constructor(url: string) {
      this.url = url;
    }
  },
  ConvexProvider: ({ children }: { children: ReactNode }) => (
    <div data-testid="convex-provider">{children}</div>
  ),
}));

vi.mock("convex/react-clerk", () => ({
  ConvexProviderWithClerk: ({ children }: { children: ReactNode }) => (
    <div data-testid="convex-provider-with-clerk">{children}</div>
  ),
}));

import { ConvexClientProvider } from "./convex-client-provider";

describe("ConvexClientProvider", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllEnvs();
  });

  it("mounts ClerkProvider and ConvexProviderWithClerk when Clerk is configured", () => {
    vi.stubEnv("NEXT_PUBLIC_CONVEX_URL", "https://example.convex.cloud");
    vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "pk_test_configured");

    render(
      <ConvexClientProvider>
        <div>App content</div>
      </ConvexClientProvider>,
    );

    const clerkProvider = screen.getByTestId("clerk-provider");
    expect(clerkProvider).toHaveAttribute("data-key", "pk_test_configured");
    expect(clerkProvider).toHaveAttribute("data-signin-redirect", "/dashboard");
    expect(clerkProvider).toHaveAttribute("data-signup-redirect", "/dashboard");
    expect(clerkProvider).toHaveAttribute("data-signout-url", "/");
    expect(
      screen.getByTestId("convex-provider-with-clerk"),
    ).toBeInTheDocument();
    expect(screen.getByText("App content")).toBeInTheDocument();
  });

  it("mounts plain ConvexProvider when Clerk is not configured", () => {
    vi.stubEnv("NEXT_PUBLIC_CONVEX_URL", "https://example.convex.cloud");
    vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "");

    render(
      <ConvexClientProvider>
        <div>App content</div>
      </ConvexClientProvider>,
    );

    expect(screen.queryByTestId("clerk-provider")).not.toBeInTheDocument();
    expect(screen.getByTestId("convex-provider")).toBeInTheDocument();
    expect(screen.getByText("App content")).toBeInTheDocument();
  });
});
