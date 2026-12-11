import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { useMutation, usePaginatedQuery, useQuery } from "convex/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Id } from "../../../../convex/_generated/dataModel";
import { DashboardInbox } from "../_inbox/dashboard-inbox";
import type { AppReceptionStatus } from "./onboarding-flow";

vi.mock("convex/react", () => ({
  usePaginatedQuery: vi.fn(),
  useQuery: vi.fn(),
  useMutation: vi.fn(),
}));

vi.mock("../_inbox/use-inbox-url", () => ({
  useInboxUrl: () => ({
    state: {},
    setFilters: vi.fn(),
    openIssue: vi.fn(),
    replaceIssue: vi.fn(),
  }),
}));

const EMPTY_PAGE = {
  status: "Exhausted",
  isLoading: false,
  results: [],
  loadMore: vi.fn(),
} as const;

const APP_ID = "app_1" as Id<"customerApps">;

function makeApp(
  overrides: Partial<AppReceptionStatus> = {},
): AppReceptionStatus {
  return {
    appId: APP_ID,
    name: "Acme Console",
    clientKey: "fbk_0123456789abcdef01234567",
    allowedOrigins: ["https://app.acme.test"],
    status: "pending",
    firstFeedbackAt: null,
    ...overrides,
  };
}

function installMemoryStorage() {
  const store = new Map<string, string>();
  Object.defineProperty(window, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, String(value));
      },
      removeItem: (key: string) => {
        store.delete(key);
      },
      clear: () => {
        store.clear();
      },
    },
  });
}

describe("Dashboard onboarding and reception status", () => {
  beforeEach(() => {
    installMemoryStorage();
    vi.mocked(usePaginatedQuery).mockReturnValue({
      ...EMPTY_PAGE,
      results: [],
    });
  });

  afterEach(() => {
    cleanup();
    vi.resetAllMocks();
  });

  it("shows onboarding on /dashboard when the Customer has no apps, previews Allowed Origin, and creates the first app", async () => {
    const createApp = vi.fn().mockResolvedValue(makeApp());
    vi.mocked(useMutation).mockReturnValue(
      createApp as unknown as ReturnType<typeof useMutation>,
    );
    vi.mocked(useQuery).mockReturnValue([]);

    const { rerender } = render(<DashboardInbox />);

    expect(
      screen.getByRole("heading", { name: "Connect your first Customer App" }),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("App name"), {
      target: { value: "Acme Console" },
    });
    fireEvent.change(screen.getByLabelText("App URL"), {
      target: { value: "https://app.acme.test/settings?tab=1" },
    });

    expect(screen.getByText("https://app.acme.test")).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /Create app & get snippet/i }),
    );

    await waitFor(() => {
      expect(createApp).toHaveBeenCalledWith({
        name: "Acme Console",
        appUrl: "https://app.acme.test/settings?tab=1",
      });
    });
    vi.mocked(useQuery).mockReturnValue([makeApp()]);
    rerender(<DashboardInbox />);
    expect(screen.getByText(/Waiting for first feedback/)).toBeInTheDocument();
  });

  it("lets the user pause onboarding and resume it from the dashboard banner", () => {
    vi.mocked(useMutation).mockReturnValue(
      vi.fn() as unknown as ReturnType<typeof useMutation>,
    );
    vi.mocked(useQuery).mockReturnValue([]);

    render(<DashboardInbox />);

    fireEvent.click(screen.getByRole("button", { name: /Pause setup/i }));

    expect(screen.getByText("Setup paused.")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Resume setup/i }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Resume setup/i }));

    expect(
      screen.getByRole("heading", { name: "Connect your first Customer App" }),
    ).toBeInTheDocument();
  });

  it("shows HTML, React, and Next.js install snippets and transitions from Pending to Receiving", () => {
    vi.mocked(useMutation).mockReturnValue(
      vi.fn() as unknown as ReturnType<typeof useMutation>,
    );
    const pendingApp = makeApp({ status: "pending" });
    vi.mocked(useQuery).mockReturnValue([pendingApp]);

    const { rerender } = render(<DashboardInbox />);

    // Inbox banner shows pending status and lets the user resume setup.
    expect(screen.getByText("Pending")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Resume setup/i }));

    expect(
      screen.getByRole("heading", { name: "Install Feetback in Acme Console" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Waiting for first feedback")).toBeInTheDocument();
    expect(screen.getByText(/window\.FeetbackSettings/)).toBeInTheDocument();

    // Switch to React instructions.
    fireEvent.click(screen.getByRole("tab", { name: "React" }));
    expect(screen.getByText(/function FeetbackWidget/)).toBeInTheDocument();

    // Switch to Next.js instructions.
    fireEvent.click(screen.getByRole("tab", { name: "Next.js" }));
    expect(
      screen.getByText(/import Script from "next\/script"/),
    ).toBeInTheDocument();

    // Live transition when first real feedback arrives.
    const receivingApp = makeApp({
      status: "receiving",
      firstFeedbackAt: "2026-12-11T16:00:00.000Z",
    });
    vi.mocked(useQuery).mockReturnValue([receivingApp]);
    rerender(<DashboardInbox />);

    expect(
      screen.getByText("First real feedback received"),
    ).toBeInTheDocument();
    expect(screen.getByText("Receiving")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Open Inbox/i }),
    ).toBeInTheDocument();
  });
});
