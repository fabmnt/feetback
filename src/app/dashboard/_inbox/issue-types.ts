import type { FunctionReturnType } from "convex/server";

import type { api } from "../../../../convex/_generated/api";

export type InboxIssue = FunctionReturnType<
  typeof api.dashboard.listIssues
>["page"][number];

export type IssueDetail = NonNullable<
  FunctionReturnType<typeof api.dashboard.getIssue>
>;

export type IssueReport = IssueDetail["items"][number];

export type ReportMedia = IssueReport["media"][number];
