import { Flag, Flame } from "lucide-react";

import type { IssuePriority, IssueStatus } from "@/lib/feedback-types";
import { cn } from "@/lib/utils";
import { formatLabel } from "./format";

export const DONE_STATUSES: ReadonlySet<IssueStatus> = new Set([
  "resolved",
  "closed",
]);

const PRIORITY_STYLES: Record<Exclude<IssuePriority, "unset">, string> = {
  urgent: "text-destructive",
  high: "text-destructive",
  medium: "text-ink",
  low: "text-ink-soft",
};

export function PriorityFlag({ priority }: { priority: IssuePriority }) {
  if (priority === "unset") {
    return null;
  }

  const Icon = priority === "urgent" ? Flame : Flag;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap font-medium text-xs",
        PRIORITY_STYLES[priority],
      )}
    >
      <Icon className="size-3" />
      {formatLabel(priority)}
    </span>
  );
}

/** Marks issues where AI triage was unsure and a User should take a look. */
export function NeedsReviewBadge() {
  return (
    <span className="inline-flex items-center whitespace-nowrap rounded bg-sun/25 px-1.5 py-px font-medium text-ink text-xs">
      Review
    </span>
  );
}
