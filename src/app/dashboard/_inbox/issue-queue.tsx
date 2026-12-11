import type { UsePaginatedQueryReturnType } from "convex/react";
import type { RefObject } from "react";

import { FootprintIcon } from "@/components/footprint-icon";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { api } from "../../../../convex/_generated/api";
import type { Id } from "../../../../convex/_generated/dataModel";
import { hasInboxFilters, type InboxUrlState } from "./inbox-url";
import { IssueQueueRow } from "./issue-queue-row";
import { QueueToolbar } from "./queue-toolbar";

type Issues = UsePaginatedQueryReturnType<typeof api.dashboard.listIssues>;

export function IssueQueue({
  apps,
  state,
  issues,
  pageSize,
  selectedIssueId,
  searchRef,
  onFilter,
  onOpen,
  onResumeSetup,
}: {
  apps: ReadonlyArray<{ _id: Id<"customerApps">; name: string }>;
  state: InboxUrlState;
  issues: Issues;
  pageSize: number;
  selectedIssueId: string | undefined;
  searchRef: RefObject<HTMLInputElement | null>;
  onFilter: (patch: Partial<InboxUrlState>) => void;
  onOpen: (issueId: string) => void;
  onResumeSetup?: () => void;
}) {
  const isEmpty = issues.results.length === 0;
  const isLoading =
    issues.status === "LoadingFirstPage" ||
    (isEmpty && issues.status === "LoadingMore");

  return (
    <>
      <QueueToolbar
        apps={apps}
        state={state}
        searchRef={searchRef}
        onFilter={onFilter}
      />

      <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
        {isLoading ? <QueueSkeleton /> : null}
        {isEmpty && issues.status === "Exhausted" ? (
          <EmptyQueue
            isFiltered={hasInboxFilters(state)}
            onResumeSetup={onResumeSetup}
          />
        ) : null}
        {isEmpty && issues.status === "CanLoadMore" ? (
          <p className="px-4 pt-4 text-center text-ink-soft text-sm">
            No matches on this page.
          </p>
        ) : null}
        <ul className="flex flex-col gap-0.5">
          {issues.results.map((issue) => (
            <li key={issue._id}>
              <IssueQueueRow
                issue={issue}
                isSelected={issue._id === selectedIssueId}
                onOpen={() => onOpen(issue._id)}
              />
            </li>
          ))}
        </ul>
        {issues.status === "CanLoadMore" ? (
          <Button
            variant="ghost"
            className="mt-1 w-full rounded-lg"
            onClick={() => issues.loadMore(pageSize)}
          >
            Load more
          </Button>
        ) : null}
      </div>

      <p className="hidden items-center gap-1.5 border-line border-t bg-card px-4 py-2 text-ink-soft text-xs lg:flex">
        <Key>J</Key>
        <Key>K</Key> navigate
        <span className="ml-auto" />
        <Key>/</Key> search
      </p>
    </>
  );
}

function Key({ children }: { children: string }) {
  return (
    <kbd className="rounded border border-line px-1 font-mono text-[11px]">
      {children}
    </kbd>
  );
}

function QueueSkeleton() {
  return (
    <div className="flex flex-col gap-4 p-3">
      {["first", "second", "third", "fourth"].map((row) => (
        <div key={row} className="flex flex-col gap-2">
          <Skeleton className="h-4 w-5/6" />
          <Skeleton className="h-3 w-1/2" />
        </div>
      ))}
    </div>
  );
}

function EmptyQueue({
  isFiltered,
  onResumeSetup,
}: {
  isFiltered: boolean;
  onResumeSetup?: () => void;
}) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-14 text-center">
      <FootprintIcon
        aria-hidden="true"
        className="size-8 rotate-12 text-ink-soft/50"
      />
      <h2 className="font-semibold">
        {isFiltered ? "No issues match" : "No feedback yet"}
      </h2>
      <p className="text-ink-soft text-sm">
        {isFiltered
          ? "Try a different search or clear the filters."
          : "Install the snippet in your Customer App and submit a report to see your first issue."}
      </p>
      {!isFiltered && onResumeSetup ? (
        <Button
          size="sm"
          className="mt-2 h-9 rounded-lg px-4 font-semibold"
          onClick={onResumeSetup}
        >
          Open setup guide
        </Button>
      ) : null}
    </div>
  );
}
