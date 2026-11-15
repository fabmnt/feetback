"use client";

import { useMutation, useQuery } from "convex/react";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { FeedbackTypeSticker } from "@/components/feedback-type-sticker";
import { formatToken } from "@/lib/feedback-types";
import { formatRelativeTime } from "@/lib/relative-time";
import { api } from "../../../../convex/_generated/api";
import type { Id } from "../../../../convex/_generated/dataModel";
import { NeedsReviewSticker, PriorityFlag } from "../issue-badges";
import {
  type IssueFieldChanges,
  IssuePropertiesPanel,
} from "./issue-properties-panel";
import { IssueReportTimeline } from "./issue-report-timeline";

export function DashboardIssueDetail({ issueId }: { issueId: string }) {
  const issue = useQuery(api.dashboard.getIssue, {
    issueId: issueId as Id<"feedbackIssues">,
  });
  const updateIssue = useMutation(api.dashboard.updateIssue);
  const [updateError, setUpdateError] = useState("");

  if (issue === undefined) {
    return (
      <div className="flex flex-1 items-center justify-center text-ink-soft">
        Loading issue...
      </div>
    );
  }

  if (issue === null) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3">
        <p className="text-ink-soft">
          Feedback Issue not found. Its feedback may have been grouped into
          another issue.
        </p>
        <Link
          className="inline-flex h-10 items-center rounded-full border-2 border-ink px-5 font-bold transition-colors hover:bg-ink hover:text-paper"
          href="/dashboard"
        >
          Back to Inbox
        </Link>
      </div>
    );
  }

  const updateIssueFields = async (changes: IssueFieldChanges) => {
    setUpdateError("");

    try {
      await updateIssue({ issueId: issue.issue._id, ...changes });
    } catch (error) {
      console.error("Failed to update issue", error);
      setUpdateError("Issue update failed. Please try again.");
    }
  };

  const { itemCount } = issue.issue;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-6 pb-12 sm:px-8 sm:pt-8">
      <Link
        className="inline-flex items-center gap-1 font-semibold text-ink-soft text-sm hover:text-ink"
        href="/dashboard"
      >
        <ArrowLeft className="size-4" />
        Inbox
      </Link>

      <div className="mt-3 grid gap-x-10 gap-y-6 lg:grid-cols-[1fr_300px] lg:grid-rows-[auto_1fr]">
        <header className="min-w-0">
          <h1 className="font-extrabold text-2xl leading-tight tracking-tight sm:text-3xl">
            {issue.issue.summary}
          </h1>
          <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-ink-soft text-xs">
            {issue.issue.needsReview ? <NeedsReviewSticker /> : null}
            <FeedbackTypeSticker
              type={issue.issue.primaryFeedbackType}
              label={formatToken(issue.issue.primaryFeedbackType)}
              variant="subtle"
              className="capitalize"
            />
            <PriorityFlag priority={issue.issue.priority} />
            <span>
              {itemCount} {itemCount === 1 ? "report" : "reports"} · last{" "}
              {formatRelativeTime(issue.issue.lastSubmittedAt)}
            </span>
          </div>
          {issue.issue.needsReview ? (
            <p className="mt-2 text-ink-soft text-sm">
              AI was unsure about the type or grouping. Any edit marks it as
              reviewed.
            </p>
          ) : null}
        </header>

        <aside className="lg:sticky lg:top-24 lg:row-span-2 lg:self-start">
          <IssuePropertiesPanel
            issue={issue.issue}
            affectedApps={issue.affectedApps}
            onChange={(changes) => void updateIssueFields(changes)}
          />
          {updateError ? (
            <p className="mt-3 px-1 text-destructive text-sm">{updateError}</p>
          ) : null}
        </aside>

        <section className="min-w-0" aria-labelledby="reports-heading">
          <h2
            id="reports-heading"
            className="mb-4 font-bold text-[11px] text-ink-soft uppercase tracking-wider"
          >
            Reports ({itemCount})
          </h2>
          <IssueReportTimeline
            items={issue.items}
            affectedApps={issue.affectedApps}
          />
        </section>
      </div>
    </div>
  );
}
