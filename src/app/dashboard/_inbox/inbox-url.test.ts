import { describe, expect, it } from "vitest";

import { inboxHref, parseInboxUrl } from "./inbox-url";

describe("Inbox URL", () => {
  it("reads back the state it wrote", () => {
    const state = {
      view: "review",
      app: "app1",
      status: "in_progress",
      priority: "urgent",
      type: "bug_report",
      q: "pay & go",
      sort: "recency",
      issue: "issue1",
    } as const;
    const query = inboxHref(state).split("?")[1];

    expect(parseInboxUrl(new URLSearchParams(query))).toEqual(state);
  });

  it("ignores unknown and empty values", () => {
    const params = new URLSearchParams(
      "status=broken&sort=1&view=x&priority=&q=&app=&foo=bar",
    );

    expect(inboxHref(parseInboxUrl(params))).toBe("/dashboard");
  });
});
