import { useMutation, usePaginatedQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { api } from "../../../../convex/_generated/api";
import type { Id } from "../../../../convex/_generated/dataModel";
import { formatLabel, formatReportCount } from "./format";
import type { IssueDetail } from "./issue-types";

const CANDIDATE_PAGE_SIZE = 20;

type MergeIssueDialogProps = {
  issue: IssueDetail["issue"];
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  onMerged: (targetIssueId: Id<"feedbackIssues">) => void;
};

export function MergeIssueDialog(props: MergeIssueDialogProps) {
  return (
    <Dialog open={props.isOpen} onOpenChange={props.onOpenChange}>
      <DialogContent>
        <MergeForm {...props} />
      </DialogContent>
    </Dialog>
  );
}

// Mounted only while the dialog is open, so it starts clean every time.
function MergeForm({ issue, onOpenChange, onMerged }: MergeIssueDialogProps) {
  const mergeIssues = useMutation(api.issueGrouping.mergeIssues);
  const [search, setSearch] = useState("");
  const [targetId, setTargetId] = useState<Id<"feedbackIssues">>();
  const [isMerging, setIsMerging] = useState(false);
  const [error, setError] = useState("");
  const issues = usePaginatedQuery(
    api.dashboard.listIssues,
    { search: search.trim() || undefined, sort: "recency" },
    { initialNumItems: CANDIDATE_PAGE_SIZE },
  );
  const candidates = issues.results.filter(({ _id }) => _id !== issue._id);

  const merge = async () => {
    if (!targetId) {
      return;
    }

    setIsMerging(true);
    setError("");
    try {
      await mergeIssues({ sourceIssueId: issue._id, targetIssueId: targetId });
      onOpenChange(false);
      onMerged(targetId);
    } catch (caughtError) {
      console.error("Failed to merge issues", caughtError);
      setError(
        caughtError instanceof ConvexError
          ? String(caughtError.data)
          : "The issues could not be merged. Please try again.",
      );
      setIsMerging(false);
    }
  };

  return (
    <>
      <DialogTitle>Merge into another issue</DialogTitle>
      <DialogDescription>
        {formatReportCount(issue.itemCount)} will move to the issue you choose
        and this issue will be deleted. The chosen issue keeps its title, status
        and priority.
      </DialogDescription>
      <Input
        type="search"
        aria-label="Search target issue"
        placeholder="Search issues"
        className="h-9 shrink-0 rounded-lg border-line"
        value={search}
        onChange={(event) => {
          setSearch(event.target.value);
          setTargetId(undefined);
        }}
      />
      <div className="flex h-64 min-h-0 flex-col gap-0.5 overflow-y-auto">
        {candidates.map((candidate) => (
          <button
            key={candidate._id}
            type="button"
            aria-pressed={candidate._id === targetId}
            onClick={() => setTargetId(candidate._id)}
            className={cn(
              "rounded-lg px-3 py-2 text-left transition-colors",
              candidate._id === targetId
                ? "bg-grape/10 ring-1 ring-grape ring-inset"
                : "hover:bg-lilac",
            )}
          >
            <span className="line-clamp-2 font-medium">
              {candidate.summary}
            </span>
            <span className="text-ink-soft text-xs">
              {formatLabel(candidate.status)},{" "}
              {formatReportCount(candidate.itemCount)}
            </span>
          </button>
        ))}
        {candidates.length === 0 && issues.status === "Exhausted" ? (
          <p className="m-auto text-ink-soft">No other issues found.</p>
        ) : null}
        {issues.status === "CanLoadMore" ? (
          <Button
            variant="ghost"
            className="shrink-0 rounded-lg"
            onClick={() => issues.loadMore(CANDIDATE_PAGE_SIZE)}
          >
            Load more
          </Button>
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      ) : null}
      <Button
        className="self-end rounded-lg"
        disabled={!targetId || isMerging}
        onClick={() => void merge()}
      >
        {isMerging ? "Merging..." : "Merge issue"}
      </Button>
    </>
  );
}
