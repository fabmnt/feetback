import { FeedbackTypeSticker } from "@/components/feedback-type-sticker";
import { formatRelativeTime } from "@/lib/relative-time";
import { cn } from "@/lib/utils";
import { formatLabel, formatReportCount } from "./format";
import { DONE_STATUSES, NeedsReviewBadge, PriorityFlag } from "./issue-badges";
import type { InboxIssue } from "./issue-types";

export function IssueQueueRow({
  issue,
  isSelected,
  onOpen,
}: {
  issue: InboxIssue;
  isSelected: boolean;
  onOpen: () => void;
}) {
  const isDone = DONE_STATUSES.has(issue.status);

  return (
    <button
      type="button"
      aria-current={isSelected ? "true" : undefined}
      onClick={onOpen}
      className={cn(
        "relative w-full rounded-lg px-3 py-2.5 text-left transition-colors",
        isSelected ? "lg:bg-card lg:ring-1 lg:ring-line" : "hover:bg-card/70",
      )}
    >
      {isSelected ? (
        <span
          aria-hidden="true"
          className="absolute inset-y-2 left-0 hidden w-0.75 rounded-r bg-grape lg:block"
        />
      ) : null}
      <span className="flex items-start justify-between gap-3">
        <span
          className={cn(
            "line-clamp-2 font-medium text-sm leading-snug",
            isDone && "text-ink-soft",
          )}
        >
          {issue.summary}
        </span>
        <span
          title={formatReportCount(issue.itemCount)}
          className="shrink-0 rounded bg-lilac px-1.5 font-mono text-ink-soft text-xs tabular-nums"
        >
          <span aria-hidden="true">{issue.itemCount}×</span>
          <span className="sr-only">{formatReportCount(issue.itemCount)}</span>
        </span>
      </span>
      <span className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-ink-soft text-xs">
        <FeedbackTypeSticker
          type={issue.primaryFeedbackType}
          label={formatLabel(issue.primaryFeedbackType)}
          variant="subtle"
        />
        {issue.needsReview ? <NeedsReviewBadge /> : null}
        <PriorityFlag priority={issue.priority} />
        {issue.status === "open" ? null : (
          <span>{formatLabel(issue.status)}</span>
        )}
        <time
          dateTime={issue.lastSubmittedAt}
          className="ml-auto whitespace-nowrap tabular-nums"
        >
          {formatRelativeTime(issue.lastSubmittedAt)}
        </time>
      </span>
    </button>
  );
}
