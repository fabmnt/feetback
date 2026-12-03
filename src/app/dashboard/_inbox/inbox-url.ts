// The Inbox keeps its view, filters and open issue in the page URL, so a
// reload or a shared link shows the same thing.
import { z } from "zod";

import {
  FEEDBACK_TYPE_OPTIONS,
  ISSUE_PRIORITIES,
  ISSUE_STATUSES,
} from "@/lib/feedback-types";

export const INBOX_PATH = "/dashboard";

export const INBOX_SORTS = ["signal", "recency", "item_count"] as const;

export const DEFAULT_INBOX_SORT = "signal";

const optionalText = z
  .string()
  .optional()
  .transform((value) => value || undefined);

// Unknown values in a hand-edited URL are ignored instead of breaking the page.
const inboxUrlSchema = z.object({
  view: z.enum(["review"]).optional().catch(undefined),
  app: optionalText,
  status: z.enum(ISSUE_STATUSES).optional().catch(undefined),
  priority: z.enum(ISSUE_PRIORITIES).optional().catch(undefined),
  type: z.enum(FEEDBACK_TYPE_OPTIONS).optional().catch(undefined),
  q: optionalText,
  sort: z.enum(INBOX_SORTS).optional().catch(undefined),
  issue: optionalText,
});

export type InboxUrlState = z.infer<typeof inboxUrlSchema>;

export function parseInboxUrl(params: URLSearchParams): InboxUrlState {
  return inboxUrlSchema.parse(Object.fromEntries(params));
}

export function inboxHref(state: Partial<InboxUrlState>) {
  const params = new URLSearchParams();

  for (const [key, value] of Object.entries(state)) {
    if (value) {
      params.set(key, value);
    }
  }

  const query = params.toString();
  return query ? `${INBOX_PATH}?${query}` : INBOX_PATH;
}

/** Filters the User picks by hand, without the sidebar views and search. */
export function countPickedFilters(state: InboxUrlState) {
  return [state.app, state.status, state.priority, state.type].filter(Boolean)
    .length;
}

export function hasInboxFilters(state: InboxUrlState) {
  return Boolean(countPickedFilters(state) || state.view || state.q);
}
