"use client";

import { useSearchParams } from "next/navigation";

import { type InboxUrlState, inboxHref, parseInboxUrl } from "./inbox-url";

// Read at call time: several updates can happen before the next render.
function readCurrentState() {
  return parseInboxUrl(new URLSearchParams(window.location.search));
}

function hrefWith(patch: Partial<InboxUrlState>) {
  return inboxHref({ ...readCurrentState(), ...patch });
}

/**
 * Reads and updates the Inbox state in the URL. Opening the first issue
 * adds a browser history entry, so Back returns to the list on small screens;
 * every other change replaces the current entry.
 */
export function useInboxUrl() {
  const searchParams = useSearchParams();
  const state = parseInboxUrl(new URLSearchParams(searchParams));

  return {
    state,
    setFilters: (patch: Partial<InboxUrlState>) =>
      window.history.replaceState(
        null,
        "",
        hrefWith({ ...patch, issue: undefined }),
      ),
    openIssue: (issue: string) => {
      const href = hrefWith({ issue });
      if (readCurrentState().issue) {
        window.history.replaceState(null, "", href);
      } else {
        window.history.pushState(null, "", href);
      }
    },
    replaceIssue: (issue: string | undefined) =>
      window.history.replaceState(null, "", hrefWith({ issue })),
  };
}
