import { cleanup, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const clerkMocks = vi.hoisted(() => ({
  useAuth: vi.fn(),
}));

vi.mock("@clerk/nextjs", () => ({
  useAuth: () => clerkMocks.useAuth(),
  SignInButton: ({
    children,
    mode,
    forceRedirectUrl,
  }: {
    children: ReactNode;
    mode?: string;
    forceRedirectUrl?: string;
  }) => (
    <div
      data-testid="landing-signin"
      data-mode={mode}
      data-redirect={forceRedirectUrl}
    >
      {children}
    </div>
  ),
  SignUpButton: ({
    children,
    mode,
    forceRedirectUrl,
  }: {
    children: ReactNode;
    mode?: string;
    forceRedirectUrl?: string;
  }) => (
    <div
      data-testid="landing-signup"
      data-mode={mode}
      data-redirect={forceRedirectUrl}
    >
      {children}
    </div>
  ),
}));

import { LandingHeaderAuth, LandingSignUpCta } from "./landing-auth-actions";

describe("Landing auth CTAs", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clerkMocks.useAuth.mockReturnValue({ isSignedIn: false });
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllEnvs();
  });

  it("renders Clerk sign-in and sign-up buttons redirecting to /dashboard when signed out", () => {
    vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "pk_test_configured");

    render(
      <>
        <LandingHeaderAuth
          signInLabel="Sign in"
          signUpLabel="Sign up"
          openDashboardLabel="Open dashboard"
        />
        <LandingSignUpCta
          signUpLabel="Start collecting feedback"
          openDashboardLabel="Open dashboard"
          className="cta"
        />
      </>,
    );

    expect(screen.getByTestId("landing-signin")).toHaveAttribute(
      "data-mode",
      "modal",
    );
    expect(screen.getByTestId("landing-signin")).toHaveAttribute(
      "data-redirect",
      "/dashboard",
    );
    const signUpTriggers = screen.getAllByTestId("landing-signup");
    expect(signUpTriggers).toHaveLength(2);
    for (const trigger of signUpTriggers) {
      expect(trigger).toHaveAttribute("data-mode", "modal");
      expect(trigger).toHaveAttribute("data-redirect", "/dashboard");
    }
  });

  it("links directly to /dashboard when the User is already signed in", () => {
    vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "pk_test_configured");
    clerkMocks.useAuth.mockReturnValue({ isSignedIn: true });

    render(
      <>
        <LandingHeaderAuth
          signInLabel="Sign in"
          signUpLabel="Sign up"
          openDashboardLabel="Open dashboard"
        />
        <LandingSignUpCta
          signUpLabel="Start collecting feedback"
          openDashboardLabel="Open dashboard"
          className="cta"
        />
      </>,
    );

    const dashboardLinks = screen.getAllByRole("link", {
      name: "Open dashboard",
    });
    expect(dashboardLinks).toHaveLength(2);
    for (const link of dashboardLinks) {
      expect(link).toHaveAttribute("href", "/dashboard");
    }
  });

  it("falls back to /dashboard links when Clerk is not configured", () => {
    vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "");

    render(
      <>
        <LandingHeaderAuth
          signInLabel="Sign in"
          signUpLabel="Sign up"
          openDashboardLabel="Open dashboard"
        />
        <LandingSignUpCta
          signUpLabel="Start collecting feedback"
          openDashboardLabel="Open dashboard"
          className="cta"
        />
      </>,
    );

    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute(
      "href",
      "/dashboard",
    );
    expect(screen.getByRole("link", { name: "Sign up" })).toHaveAttribute(
      "href",
      "/dashboard",
    );
    expect(
      screen.getByRole("link", { name: "Start collecting feedback" }),
    ).toHaveAttribute("href", "/dashboard");
  });
});
