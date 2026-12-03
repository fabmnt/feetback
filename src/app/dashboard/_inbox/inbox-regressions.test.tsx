import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { usePaginatedQuery, useQuery } from "convex/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Id } from "../../../../convex/_generated/dataModel";
import { DashboardInbox } from "./dashboard-inbox";
import type { InboxIssue, IssueReport } from "./issue-types";
import { ReportCard } from "./report-card";

vi.mock("convex/react", () => ({
  usePaginatedQuery: vi.fn(),
  useQuery: vi.fn(),
  useMutation: vi.fn(),
}));

vi.mock("./use-inbox-url", () => ({
  useInboxUrl: () => ({
    state: {},
    setFilters: vi.fn(),
    openIssue: vi.fn(),
    replaceIssue: vi.fn(),
  }),
}));

const submittedAt = "2026-01-01T00:00:00Z";
const customerId = "customer" as Id<"customers">;

function issue(id: string): InboxIssue {
  return {
    _id: id as Id<"feedbackIssues">,
    _creationTime: 0,
    customerId,
    summary: id,
    groupingKey: id,
    status: "open",
    priority: "unset",
    primaryFeedbackType: "bug_report",
    signalScore: 1,
    signalReasons: [],
    itemCount: 1,
    firstSubmittedAt: submittedAt,
    lastSubmittedAt: submittedAt,
  };
}

describe("Inbox regressions", () => {
  afterEach(() => {
    cleanup();
    vi.resetAllMocks();
  });
  it("keeps a missing issue selected until the user returns to the Inbox", () => {
    const removed = issue("removed");
    const remaining = issue("remaining");
    const page = {
      status: "Exhausted",
      isLoading: false,
      loadMore: vi.fn(),
    } as const;
    vi.mocked(usePaginatedQuery).mockReturnValue({
      ...page,
      results: [removed, remaining],
    });
    vi.mocked(useQuery).mockImplementation((...[, args]) =>
      args?.issueId === "removed" ? null : undefined,
    );
    const { rerender } = render(<DashboardInbox />);

    vi.mocked(usePaginatedQuery).mockReturnValue({
      ...page,
      results: [remaining],
    });
    rerender(<DashboardInbox />);
    const inspector = within(
      screen.getByRole("region", { name: "Open issue" }),
    );
    fireEvent.click(inspector.getByRole("button", { name: "Back to Inbox" }));

    expect(inspector.queryByText(/Feedback Issue not found/)).toBeNull();
    expect(screen.getByRole("button", { name: /remaining/ })).toHaveAttribute(
      "aria-current",
      "true",
    );
  });

  it("lets the user continue after an empty page with more results", () => {
    const loadMore = vi.fn();
    vi.mocked(usePaginatedQuery).mockReturnValue({
      status: "CanLoadMore",
      results: [],
      isLoading: false,
      loadMore,
    });
    render(<DashboardInbox />);

    expect(loadMore).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Load more" }));
    expect(loadMore).toHaveBeenCalledTimes(1);
  });

  it("shows the feedback type when AI triage was skipped", () => {
    const report: IssueReport = {
      _id: "report" as Id<"feedbackItems">,
      _creationTime: 0,
      customerId,
      customerAppId: "app" as Id<"customerApps">,
      clientKey: "client",
      issueId: issue("sample")._id,
      content: "The save button broke.",
      type: "bug_report",
      triage: { status: "skipped" },
      media: [],
      submittedAt,
    };
    render(<ReportCard item={report} />);

    const card = within(screen.getByRole("article"));
    expect(card.getByText("Bug report")).toBeInTheDocument();
    expect(card.getByText("AI triage is off.")).toBeInTheDocument();
  });
});
