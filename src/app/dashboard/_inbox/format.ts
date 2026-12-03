import { formatToken } from "@/lib/feedback-types";

const MAX_SHOWN_COUNT = 99;

export function formatReviewCount(count: number) {
  return count > MAX_SHOWN_COUNT ? `${MAX_SHOWN_COUNT}+` : String(count);
}

/** Formats "bug_report" as "Bug report". */
export function formatLabel(token: string) {
  const text = formatToken(token);
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function formatReportCount(count: number) {
  return `${count} ${count === 1 ? "report" : "reports"}`;
}

export function formatPercent(ratio: number) {
  return `${Math.round(ratio * 100)}%`;
}
