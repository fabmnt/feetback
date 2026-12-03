import { useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { ArrowLeft, Check, GitMerge, RotateCcw, Sparkles } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  FEEDBACK_TYPE_OPTIONS,
  ISSUE_PRIORITIES,
  ISSUE_STATUSES,
} from "@/lib/feedback-types";
import { formatRelativeTime } from "@/lib/relative-time";
import { api } from "../../../../convex/_generated/api";
import type { Id } from "../../../../convex/_generated/dataModel";
import { describeReviewReason } from "./evidence";
import { formatLabel, formatReportCount } from "./format";
import { InboxSelect } from "./inbox-select";
import { DONE_STATUSES } from "./issue-badges";
import type { IssueDetail } from "./issue-types";
import { MergeIssueDialog } from "./merge-issue-dialog";
import { ReportCard } from "./report-card";

/** Everything about one issue, with the actions to triage it. */
export function IssueInspector({
  issueId,
  onBack,
  onUnavailable,
  onOpenIssue,
}: {
  issueId: string;
  onBack: () => void;
  onUnavailable: () => void;
  onOpenIssue: (issueId: string) => void;
}) {
  const detail = useQuery(api.dashboard.getIssue, { issueId });

  if (detail === undefined) {
    return (
      <div className="flex flex-col gap-4 p-6">
        <output className="sr-only">Loading issue</output>
        <Skeleton className="h-6 w-2/3" />
        <Skeleton className="h-4 w-1/3" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  if (detail === null) {
    return (
      <div className="m-auto flex max-w-sm flex-col items-center gap-3 p-6 text-center">
        <p className="text-ink-soft text-sm">
          Feedback Issue not found. Its feedback may have been grouped into
          another issue.
        </p>
        <Button
          variant="outline"
          className="rounded-lg"
          onClick={onUnavailable}
        >
          Back to Inbox
        </Button>
      </div>
    );
  }

  return (
    <IssueWorkspace detail={detail} onBack={onBack} onOpenIssue={onOpenIssue} />
  );
}

function IssueWorkspace({
  detail,
  onBack,
  onOpenIssue,
}: {
  detail: IssueDetail;
  onBack: () => void;
  onOpenIssue: (issueId: string) => void;
}) {
  const { issue, items, affectedApps } = detail;
  const updateIssue = useMutation(api.dashboard.updateIssue);
  const splitItem = useMutation(api.issueGrouping.splitItem);
  const [error, setError] = useState("");
  const [splitIssueId, setSplitIssueId] = useState<Id<"feedbackIssues">>();
  const [isMergeOpen, setIsMergeOpen] = useState(false);
  const appNames = new Map(affectedApps.map((app) => [app.id, app.name]));
  const canSplit = issue.itemCount > 1;

  const run = async (action: () => Promise<unknown>, failure: string) => {
    setError("");
    try {
      await action();
    } catch (caughtError) {
      console.error(failure, caughtError);
      setError(
        caughtError instanceof ConvexError ? String(caughtError.data) : failure,
      );
    }
  };

  const update = (changes: Omit<UpdateIssueArgs, "issueId">) =>
    void run(
      () => updateIssue({ issueId: issue._id, ...changes }),
      "Issue update failed. Please try again.",
    );

  const split = (itemId: Id<"feedbackItems">) =>
    run(async () => {
      setSplitIssueId(await splitItem({ itemId, sourceIssueId: issue._id }));
    }, "The report could not be split. Please try again.");

  return (
    <>
      <IssueToolbar
        issue={issue}
        onBack={onBack}
        onUpdate={update}
        onMerge={() => setIsMergeOpen(true)}
      />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex max-w-4xl flex-col gap-4 px-4 py-5 sm:px-6">
          <div>
            <h2 className="text-balance break-words font-semibold text-xl leading-snug tracking-tight">
              {issue.summary}
            </h2>
            <p className="mt-1 text-ink-soft text-xs">
              First seen {formatRelativeTime(issue.firstSubmittedAt)}, last seen{" "}
              {formatRelativeTime(issue.lastSubmittedAt)}
              {affectedApps.length > 0
                ? ` · ${affectedApps.map((app) => app.name).join(", ")}`
                : ""}
            </p>
          </div>

          <SignalStrip issue={issue} />

          {error ? (
            <p role="alert" className="text-destructive text-sm">
              {error}
            </p>
          ) : null}

          {issue.needsReview ? (
            <ReviewBanner
              reason={describeReviewReason(items)}
              onApprove={() => update({})}
              onMerge={() => setIsMergeOpen(true)}
            />
          ) : null}

          {splitIssueId ? (
            <output className="flex flex-wrap items-center gap-2 rounded-lg bg-lilac px-3 py-2 text-sm">
              The report is now its own issue.
              <Button
                variant="link"
                size="sm"
                className="px-0"
                onClick={() => onOpenIssue(splitIssueId)}
              >
                Open it
              </Button>
            </output>
          ) : null}

          <section
            aria-labelledby="reports-heading"
            className="flex flex-col gap-3"
          >
            <h3 id="reports-heading" className="font-semibold text-sm">
              {items.length < issue.itemCount
                ? `Latest ${items.length} of ${formatReportCount(issue.itemCount)}`
                : formatReportCount(issue.itemCount)}
            </h3>
            {items.map((item) => (
              <ReportCard
                key={item._id}
                item={item}
                appName={appNames.get(item.customerAppId)}
                onSplit={canSplit ? () => split(item._id) : undefined}
              />
            ))}
          </section>
        </div>
      </div>
      <MergeIssueDialog
        issue={issue}
        isOpen={isMergeOpen}
        onOpenChange={setIsMergeOpen}
        onMerged={onOpenIssue}
      />
    </>
  );
}

type UpdateIssueArgs = Parameters<
  ReturnType<typeof useMutation<typeof api.dashboard.updateIssue>>
>[0];

function toOptions<Value extends string>(values: readonly Value[]) {
  return values.map((value) => ({ label: formatLabel(value), value }));
}

const STATUS_OPTIONS = toOptions(ISSUE_STATUSES);
const TYPE_OPTIONS = toOptions(FEEDBACK_TYPE_OPTIONS);
const PRIORITY_OPTIONS = ISSUE_PRIORITIES.map((value) => ({
  label: value === "unset" ? "No priority" : formatLabel(value),
  value,
}));

function IssueToolbar({
  issue,
  onBack,
  onUpdate,
  onMerge,
}: {
  issue: IssueDetail["issue"];
  onBack: () => void;
  onUpdate: (changes: Omit<UpdateIssueArgs, "issueId">) => void;
  onMerge: () => void;
}) {
  const isDone = DONE_STATUSES.has(issue.status);

  return (
    <div className="flex flex-wrap items-center gap-2 border-line border-b px-4 py-3 sm:px-6">
      <Button
        variant="ghost"
        size="icon"
        aria-label="Back to the issue list"
        className="rounded-lg lg:hidden"
        onClick={onBack}
      >
        <ArrowLeft />
      </Button>
      <InboxSelect
        label="Status"
        value={issue.status}
        options={STATUS_OPTIONS}
        onChange={(status) => onUpdate({ status })}
      />
      <InboxSelect
        label="Priority"
        value={issue.priority}
        options={PRIORITY_OPTIONS}
        onChange={(priority) => onUpdate({ priority })}
      />
      <InboxSelect
        label="Type"
        value={issue.primaryFeedbackType}
        options={TYPE_OPTIONS}
        onChange={(primaryFeedbackType) => onUpdate({ primaryFeedbackType })}
      />
      <div className="ml-auto flex gap-2">
        <Button variant="outline" className="rounded-lg" onClick={onMerge}>
          <GitMerge data-icon="inline-start" />
          Merge
        </Button>
        <Button
          variant={isDone ? "outline" : "default"}
          className="rounded-lg"
          onClick={() => onUpdate({ status: isDone ? "open" : "resolved" })}
        >
          {isDone ? (
            <RotateCcw data-icon="inline-start" />
          ) : (
            <Check data-icon="inline-start" />
          )}
          {isDone ? "Reopen" : "Resolve"}
        </Button>
      </div>
    </div>
  );
}

function SignalStrip({ issue }: { issue: IssueDetail["issue"] }) {
  return (
    <ul aria-label="Issue Signal" className="flex flex-wrap gap-1.5 text-xs">
      <li className="rounded-md bg-grape/10 px-2 py-0.5 font-semibold text-grape-deep tabular-nums">
        Signal {issue.signalScore}
      </li>
      {issue.signalReasons.map((reason) => (
        <li key={reason} className="rounded-md border border-line px-2 py-0.5">
          {reason}
        </li>
      ))}
    </ul>
  );
}

function ReviewBanner({
  reason,
  onApprove,
  onMerge,
}: {
  reason: string;
  onApprove: () => void;
  onMerge: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-sun/60 bg-sun/15 px-3 py-2.5 text-sm">
      <Sparkles aria-hidden="true" className="size-4 shrink-0" />
      <p className="min-w-48 flex-1">{reason}</p>
      <div className="flex gap-2">
        <Button
          variant="outline"
          size="sm"
          className="rounded-lg"
          onClick={onMerge}
        >
          Merge
        </Button>
        <Button
          size="sm"
          className="rounded-lg bg-ink text-paper hover:bg-ink/85"
          onClick={onApprove}
        >
          Approve
        </Button>
      </div>
    </div>
  );
}
