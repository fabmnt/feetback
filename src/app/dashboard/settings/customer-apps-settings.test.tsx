import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { useMutation, useQuery } from "convex/react";
import { getFunctionName } from "convex/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { copyText } from "@/lib/copy-text";
import type { Id } from "../../../../convex/_generated/dataModel";
import { CustomerAppsSettings } from "./customer-apps-settings";

vi.mock("convex/react", () => ({
  useQuery: vi.fn(),
  useMutation: vi.fn(),
}));

vi.mock("@/lib/copy-text", () => ({
  copyText: vi.fn(),
}));

const customerId = "customer-1" as Id<"customers">;

function buildApp(
  overrides: Partial<{
    _id: Id<"customerApps">;
    name: string;
    clientKey: string;
    allowedOrigins: string[];
    isActive: boolean;
    lastFeedbackAt: string | null;
    installationStatus: "installed" | "pending";
  }> = {},
) {
  return {
    _id: "app-1" as Id<"customerApps">,
    _creationTime: 0,
    customerId,
    name: "Acme Console",
    clientKey: "fbk_0123456789abcdef01234567",
    allowedOrigins: ["https://acme.example"],
    isActive: true,
    lastFeedbackAt: null,
    installationStatus: "pending" as const,
    ...overrides,
  };
}

describe("CustomerAppsSettings", () => {
  const createCustomerApp = vi.fn();
  const updateCustomerApp = vi.fn();
  const setReceptionEnabled = vi.fn();
  const regenerateClientKey = vi.fn();
  const deleteCustomerApp = vi.fn();
  const ensureDemoData = vi.fn();

  beforeEach(() => {
    vi.mocked(copyText).mockResolvedValue(true);
    ensureDemoData.mockResolvedValue(null);
    createCustomerApp.mockResolvedValue(null);
    updateCustomerApp.mockResolvedValue(null);
    setReceptionEnabled.mockResolvedValue(null);
    regenerateClientKey.mockResolvedValue(null);
    deleteCustomerApp.mockResolvedValue({
      deletedCustomerAppId: "app-1",
      remainingCleanupScheduled: false,
    });

    vi.mocked(useMutation).mockImplementation((ref) => {
      const name = getFunctionName(ref);
      if (name === "customerApps:createCustomerApp") {
        return createCustomerApp as never;
      }
      if (name === "customerApps:updateCustomerApp") {
        return updateCustomerApp as never;
      }
      if (name === "customerApps:setReceptionEnabled") {
        return setReceptionEnabled as never;
      }
      if (name === "customerApps:regenerateClientKey") {
        return regenerateClientKey as never;
      }
      if (name === "customerApps:deleteCustomerApp") {
        return deleteCustomerApp as never;
      }
      return ensureDemoData as never;
    });
  });

  afterEach(() => {
    cleanup();
    vi.resetAllMocks();
  });

  it("shows pending installation status when no feedback has been received and copies full instructions", async () => {
    vi.mocked(useQuery).mockReturnValue([buildApp()] as never);

    render(<CustomerAppsSettings />);

    const card = within(screen.getByRole("region", { name: "Acme Console" }));
    expect(card.getByText("Receiving feedback")).toBeInTheDocument();
    expect(card.getByText("Pending installation")).toBeInTheDocument();
    expect(card.getByText(/No feedback received yet/)).toBeInTheDocument();

    fireEvent.click(card.getByRole("button", { name: "Copy instructions" }));

    await waitFor(() => {
      expect(copyText).toHaveBeenCalledTimes(1);
    });
    const copiedText = vi.mocked(copyText).mock.calls[0]?.[0] ?? "";
    expect(copiedText).toContain("# Feetback installation for Acme Console");
    expect(copiedText).toContain("fbk_0123456789abcdef01234567");
    expect(copiedText).toContain("https://acme.example");
    expect(copiedText).toContain("<script");
  });

  it("shows installed status, last feedback date, and toggles reception", async () => {
    const lastFeedbackAt = "2026-04-10T12:30:00.000Z";
    vi.mocked(useQuery).mockReturnValue([
      buildApp({
        isActive: true,
        lastFeedbackAt,
        installationStatus: "installed",
      }),
    ] as never);

    const { rerender } = render(<CustomerAppsSettings />);

    const card = within(screen.getByRole("region", { name: "Acme Console" }));
    expect(card.getByText("Installed")).toBeInTheDocument();
    expect(card.getByText(/Last feedback:/)).toBeInTheDocument();
    expect(
      document.querySelector(`time[datetime="${lastFeedbackAt}"]`),
    ).not.toBeNull();

    fireEvent.click(card.getByRole("button", { name: "Pause reception" }));
    await waitFor(() => {
      expect(setReceptionEnabled).toHaveBeenCalledWith({
        customerAppId: "app-1",
        isActive: false,
      });
    });

    vi.mocked(useQuery).mockReturnValue([
      buildApp({
        isActive: false,
        lastFeedbackAt,
        installationStatus: "installed",
      }),
    ] as never);
    rerender(<CustomerAppsSettings />);

    const pausedCard = within(
      screen.getByRole("region", { name: "Acme Console" }),
    );
    expect(pausedCard.getByText("Reception paused")).toBeInTheDocument();
    fireEvent.click(
      pausedCard.getByRole("button", { name: "Reactivate reception" }),
    );
    await waitFor(() => {
      expect(setReceptionEnabled).toHaveBeenCalledWith({
        customerAppId: "app-1",
        isActive: true,
      });
    });
  });

  it("requires confirmation before regenerating Client Key and before deleting a Customer App", async () => {
    vi.mocked(useQuery).mockReturnValue([buildApp()] as never);

    render(<CustomerAppsSettings />);

    const card = within(screen.getByRole("region", { name: "Acme Console" }));

    fireEvent.click(card.getByRole("button", { name: "Regenerate key" }));
    const regenDialog = within(screen.getByRole("dialog"));
    expect(regenDialog.getByText("Regenerate Client Key")).toBeInTheDocument();
    fireEvent.click(
      regenDialog.getByRole("button", { name: "Regenerate key" }),
    );
    await waitFor(() => {
      expect(regenerateClientKey).toHaveBeenCalledWith({
        customerAppId: "app-1",
      });
    });

    fireEvent.click(card.getByRole("button", { name: "Delete app" }));
    const deleteDialog = within(screen.getByRole("dialog"));
    const confirmDeleteButton = deleteDialog.getByRole("button", {
      name: "Delete app",
    });
    expect(confirmDeleteButton).toBeDisabled();

    fireEvent.change(deleteDialog.getByLabelText("Confirm Customer App name"), {
      target: { value: "Wrong Name" },
    });
    expect(confirmDeleteButton).toBeDisabled();

    fireEvent.change(deleteDialog.getByLabelText("Confirm Customer App name"), {
      target: { value: "Acme Console" },
    });
    expect(confirmDeleteButton).toBeEnabled();

    fireEvent.click(confirmDeleteButton);
    await waitFor(() => {
      expect(deleteCustomerApp).toHaveBeenCalledWith({
        customerAppId: "app-1",
      });
    });
  });
});
