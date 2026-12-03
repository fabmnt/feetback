import { redirect } from "next/navigation";

import { inboxHref } from "../_inbox/inbox-url";

/** Keeps old issue links working: issues now open inside the Inbox. */
export default async function DashboardIssuePage({
  params,
}: {
  params: Promise<{ issueId: string }>;
}) {
  const { issueId } = await params;

  redirect(inboxHref({ issue: issueId }));
}
