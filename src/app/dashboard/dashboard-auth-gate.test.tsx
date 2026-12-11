import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const clerkMocks = vi.hoisted(() => ({
  useAuth: vi.fn(),
}));

const convexMocks = vi.hoisted(() => ({
  useConvexAuth: vi.fn(),
  useQuery: vi.fn(),
  useMutation: vi.fn(),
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
      data-testid="clerk-signin"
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
      data-testid="clerk-signup"
      data-mode={mode}
      data-redirect={forceRedirectUrl}
    >
      {children}
    </div>
  ),
  SignOutButton: ({
    children,
    redirectUrl,
  }: {
    children: ReactNode;
    redirectUrl?: string;
  }) => (
    <div data-testid="clerk-signout" data-redirect={redirectUrl}>
      {children}
    </div>
  ),
}));

vi.mock("convex/react", () => ({
  useConvexAuth: () => convexMocks.useConvexAuth(),
  useQuery: (...args: unknown[]) => convexMocks.useQuery(...args),
  useMutation: (...args: unknown[]) => convexMocks.useMutation(...args),
}));

import { DashboardAuthGate } from "./dashboard-auth-gate";

describe("DashboardAuthGate", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clerkMocks.useAuth.mockReturnValue({
      isLoaded: true,
      isSignedIn: false,
      userId: null,
    });
    convexMocks.useConvexAuth.mockReturnValue({
      isLoading: false,
      isAuthenticated: false,
    });
    convexMocks.useQuery.mockReturnValue(undefined);
    convexMocks.useMutation.mockReturnValue(vi.fn());
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllEnvs();
  });

  it("blocks access to the Dashboard when Clerk is not configured", () => {
    vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "");

    render(
      <DashboardAuthGate>
        <div>Secret dashboard</div>
      </DashboardAuthGate>,
    );

    expect(screen.queryByText("Secret dashboard")).not.toBeInTheDocument();
    expect(
      screen.getByText("Dashboard authentication is not configured"),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to home" })).toHaveAttribute(
      "href",
      "/",
    );
  });

  it("shows Sign in and Create account actions when signed out", () => {
    vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "pk_test_configured");

    render(
      <DashboardAuthGate>
        <div>Secret dashboard</div>
      </DashboardAuthGate>,
    );

    expect(screen.queryByText("Secret dashboard")).not.toBeInTheDocument();
    expect(screen.getByTestId("clerk-signin")).toHaveAttribute(
      "data-mode",
      "modal",
    );
    expect(screen.getByTestId("clerk-signin")).toHaveAttribute(
      "data-redirect",
      "/dashboard",
    );
    expect(screen.getByTestId("clerk-signup")).toHaveAttribute(
      "data-redirect",
      "/dashboard",
    );
  });

  it("shows a session verification error when Clerk is signed in but Convex is not authenticated", () => {
    vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "pk_test_configured");
    clerkMocks.useAuth.mockReturnValue({
      isLoaded: true,
      isSignedIn: true,
      userId: "user_123",
    });
    convexMocks.useConvexAuth.mockReturnValue({
      isLoading: false,
      isAuthenticated: false,
    });

    render(
      <DashboardAuthGate>
        <div>Secret dashboard</div>
      </DashboardAuthGate>,
    );

    expect(screen.queryByText("Secret dashboard")).not.toBeInTheDocument();
    expect(
      screen.getByText("Could not verify your session"),
    ).toBeInTheDocument();
    expect(screen.getByTestId("clerk-signout")).toHaveAttribute(
      "data-redirect",
      "/",
    );
  });

  it("automatically provisions the workspace on first authenticated login", async () => {
    vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "pk_test_configured");
    const ensureViewerUser = vi.fn().mockResolvedValue({
      customerId: "customer_1",
      userId: "user_doc_1",
    });
    clerkMocks.useAuth.mockReturnValue({
      isLoaded: true,
      isSignedIn: true,
      userId: "user_123",
    });
    convexMocks.useConvexAuth.mockReturnValue({
      isLoading: false,
      isAuthenticated: true,
    });
    convexMocks.useQuery.mockReturnValue(null);
    convexMocks.useMutation.mockReturnValue(ensureViewerUser);

    render(
      <DashboardAuthGate>
        <div>Secret dashboard</div>
      </DashboardAuthGate>,
    );

    expect(
      screen.getByText("Setting up your Feetback workspace..."),
    ).toBeInTheDocument();

    await waitFor(() => {
      expect(ensureViewerUser).toHaveBeenCalledTimes(1);
    });
    expect(ensureViewerUser).toHaveBeenCalledWith({});
  });

  it("allows retrying when automatic workspace provisioning fails", async () => {
    vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "pk_test_configured");
    const ensureViewerUser = vi
      .fn()
      .mockRejectedValueOnce(new Error("transient failure"))
      .mockResolvedValueOnce({
        customerId: "customer_1",
        userId: "user_doc_1",
      });
    clerkMocks.useAuth.mockReturnValue({
      isLoaded: true,
      isSignedIn: true,
      userId: "user_123",
    });
    convexMocks.useConvexAuth.mockReturnValue({
      isLoading: false,
      isAuthenticated: true,
    });
    convexMocks.useQuery.mockReturnValue(null);
    convexMocks.useMutation.mockReturnValue(ensureViewerUser);

    render(
      <DashboardAuthGate>
        <div>Secret dashboard</div>
      </DashboardAuthGate>,
    );

    await waitFor(() => {
      expect(screen.getByText("Workspace setup failed")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "Retry" }));

    await waitFor(() => {
      expect(ensureViewerUser).toHaveBeenCalledTimes(2);
    });
  });

  it("renders dashboard children once the User is provisioned", () => {
    vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "pk_test_configured");
    clerkMocks.useAuth.mockReturnValue({
      isLoaded: true,
      isSignedIn: true,
      userId: "user_123",
    });
    convexMocks.useConvexAuth.mockReturnValue({
      isLoading: false,
      isAuthenticated: true,
    });
    convexMocks.useQuery.mockReturnValue({
      customerId: "customer_1",
      userId: "user_doc_1",
    });

    render(
      <DashboardAuthGate>
        <div>Secret dashboard</div>
      </DashboardAuthGate>,
    );

    expect(screen.getByText("Secret dashboard")).toBeInTheDocument();
  });
});
