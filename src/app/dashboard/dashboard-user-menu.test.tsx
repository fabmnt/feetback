import { cleanup, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const clerkMocks = vi.hoisted(() => ({
  useUser: vi.fn(),
}));

vi.mock("@clerk/nextjs", () => ({
  useUser: () => clerkMocks.useUser(),
  UserButton: () => <button type="button">Manage account</button>,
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

import { DashboardUserMenu } from "./dashboard-user-menu";

describe("DashboardUserMenu", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clerkMocks.useUser.mockReturnValue({
      user: {
        fullName: "Ada Lovelace",
        primaryEmailAddress: { emailAddress: "ada@example.com" },
      },
    });
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllEnvs();
  });

  it("renders profile and logout controls when Clerk is configured", () => {
    vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "pk_test_configured");

    render(<DashboardUserMenu isCollapsed={false} />);

    expect(
      screen.getByRole("button", { name: "Manage account" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Ada Lovelace")).toBeInTheDocument();
    expect(screen.getByText("ada@example.com")).toBeInTheDocument();
    expect(screen.getByTestId("clerk-signout")).toHaveAttribute(
      "data-redirect",
      "/",
    );
    expect(
      screen.getByRole("button", { name: "Sign out" }),
    ).toBeInTheDocument();
  });

  it("renders nothing when Clerk is not configured", () => {
    vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", "");

    const { container } = render(<DashboardUserMenu isCollapsed={false} />);

    expect(container).toBeEmptyDOMElement();
  });
});
