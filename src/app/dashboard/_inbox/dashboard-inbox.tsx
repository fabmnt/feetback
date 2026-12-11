"use client";

import { usePaginatedQuery, useQuery } from "convex/react";
import { useRef, useState } from "react";

import { useStoredFlag } from "@/lib/stored-flag";
import { cn } from "@/lib/utils";
import { api } from "../../../../convex/_generated/api";
import type { Id } from "../../../../convex/_generated/dataModel";
import { OnboardingFlow } from "../_onboarding/onboarding-flow";
import { ReceptionStatusBanner } from "../_onboarding/reception-status-banner";
import { DEFAULT_INBOX_SORT, type InboxUrlState } from "./inbox-url";
import { IssueInspector } from "./issue-inspector";
import { IssueQueue } from "./issue-queue";
import { useInboxUrl } from "./use-inbox-url";
import { useTriageShortcuts } from "./use-triage-shortcuts";

const ISSUE_PAGE_SIZE = 24;
const ONBOARDING_PAUSED_STORAGE_KEY = "feetback-onboarding-paused";

/** Issue queue on the left, the open issue on the right. */
export function DashboardInbox() {
  const { state, setFilters, openIssue, replaceIssue } = useInboxUrl();
  const searchRef = useRef<HTMLInputElement>(null);
  const appsStatus = useQuery(api.onboarding.getAppsReceptionStatus);
  const apps = appsStatus?.map((app) => ({ _id: app.appId, name: app.name }));
  const [isOnboardingPaused, setIsOnboardingPaused] = useStoredFlag(
    ONBOARDING_PAUSED_STORAGE_KEY,
  );
  const [resumingTarget, setResumingTarget] = useState<
    Id<"customerApps"> | "first" | null
  >(null);
  const queryArgs = toQueryArgs(state, apps);
  const issues = usePaginatedQuery(api.dashboard.listIssues, queryArgs, {
    initialNumItems: ISSUE_PAGE_SIZE,
  });
  const [defaultIssueId, resetDefaultIssue] = useDefaultIssueId(
    JSON.stringify(queryArgs),
    issues.status === "LoadingFirstPage" ? undefined : issues.results[0]?._id,
  );
  const shownIssueId = state.issue ?? defaultIssueId;

  const shouldShowOnboarding =
    appsStatus !== undefined &&
    (resumingTarget !== null ||
      (appsStatus.length === 0 && !isOnboardingPaused));

  const pauseOnboarding = () => {
    setIsOnboardingPaused(true);
    setResumingTarget(null);
  };

  const finishOnboarding = () => {
    setIsOnboardingPaused(false);
    setResumingTarget(null);
  };

  const resumeOnboarding = (appId?: Id<"customerApps">) => {
    setIsOnboardingPaused(false);
    setResumingTarget(appId ?? "first");
  };

  const leaveMissingIssue = () => {
    const defaultIsInQueue = issues.results.some(
      ({ _id }) => _id === defaultIssueId,
    );
    if (shownIssueId === defaultIssueId || !defaultIsInQueue) {
      resetDefaultIssue(
        issues.results.find(({ _id }) => _id !== shownIssueId)?._id,
      );
    }
    replaceIssue(undefined);
  };

  useTriageShortcuts({
    onMove: (step) => {
      if (shouldShowOnboarding) return;
      const index = issues.results.findIndex(({ _id }) => _id === shownIssueId);
      const nextIssue = issues.results[index === -1 ? 0 : index + step];

      if (nextIssue) {
        openIssue(nextIssue._id);
      }
    },
    onSearch: () => {
      if (shouldShowOnboarding) return;
      searchRef.current?.focus();
    },
  });

  if (shouldShowOnboarding) {
    return (
      <OnboardingFlow
        onStart={() => setResumingTarget("first")}
        apps={appsStatus}
        selectedAppId={
          resumingTarget && resumingTarget !== "first"
            ? resumingTarget
            : undefined
        }
        onPause={pauseOnboarding}
        onFinish={finishOnboarding}
      />
    );
  }

  const selectedAppId = appsStatus?.find(
    (app) => app.appId === state.app,
  )?.appId;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {appsStatus !== undefined ? (
        <ReceptionStatusBanner
          apps={appsStatus}
          selectedAppId={selectedAppId}
          onResume={resumeOnboarding}
        />
      ) : null}
      <div className="flex min-h-0 flex-1">
        <section
          aria-label="Issues"
          className={cn(
            "min-h-0 w-full flex-col border-line bg-paper lg:flex lg:w-96 lg:shrink-0 lg:border-r",
            state.issue ? "hidden" : "flex",
          )}
        >
          <IssueQueue
            apps={apps ?? []}
            state={state}
            issues={issues}
            pageSize={ISSUE_PAGE_SIZE}
            selectedIssueId={shownIssueId}
            searchRef={searchRef}
            onFilter={setFilters}
            onOpen={openIssue}
            onResumeSetup={() => resumeOnboarding(selectedAppId)}
          />
        </section>
        <section
          aria-label="Open issue"
          className={cn(
            "min-h-0 min-w-0 flex-1 flex-col bg-card lg:flex",
            state.issue ? "flex" : "hidden",
          )}
        >
          {shownIssueId ? (
            <IssueInspector
              key={shownIssueId}
              issueId={shownIssueId}
              onBack={() => replaceIssue(undefined)}
              onUnavailable={leaveMissingIssue}
              onOpenIssue={openIssue}
            />
          ) : (
            <p className="m-auto p-6 text-ink-soft text-sm">
              Select an issue to see its reports.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}

function toQueryArgs(
  state: InboxUrlState,
  apps: ReadonlyArray<{ _id: Id<"customerApps"> }> | undefined,
) {
  if (state.app && apps === undefined) {
    return "skip";
  }

  return {
    // An unknown app id in the URL would be rejected by the backend.
    customerAppId: apps?.find(({ _id }) => _id === state.app)?._id,
    status: state.status,
    priority: state.priority,
    primaryFeedbackType: state.type,
    needsReview: state.view === "review" ? true : undefined,
    search: state.q,
    sort: state.sort ?? DEFAULT_INBOX_SORT,
  };
}

/**
 * The issue shown before the User picks one: the first of the list. It stays
 * the same when the list changes live, so an action never lands on another
 * issue than the one being read. Returning explicitly can release the pin.
 */
function useDefaultIssueId(listKey: string, firstIssueId: string | undefined) {
  const [pinned, setPinned] = useState<{
    listKey: string;
    issueId?: string;
    dismissed?: boolean;
  }>({ listKey, issueId: firstIssueId });

  if (
    pinned.listKey !== listKey ||
    (!pinned.issueId && !pinned.dismissed && firstIssueId)
  ) {
    setPinned({ listKey, issueId: firstIssueId });
  }

  return [
    pinned.listKey === listKey ? pinned.issueId : undefined,
    (issueId: string | undefined) =>
      setPinned({ listKey, issueId, dismissed: !issueId }),
  ] as const;
}
