"use client";

import { Clock, Play } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { Id } from "../../../../convex/_generated/dataModel";
import type { AppReceptionStatus } from "./onboarding-flow";

/**
 * Compact status bar shown above the Inbox when onboarding was paused or when
 * one or more Customer Apps are still waiting for their first real feedback.
 */
export function ReceptionStatusBanner({
  apps,
  selectedAppId,
  onResume,
}: {
  apps: ReadonlyArray<AppReceptionStatus>;
  selectedAppId?: Id<"customerApps">;
  onResume: (appId?: Id<"customerApps">) => void;
}) {
  if (apps.length === 0) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 border-line border-b bg-card px-4 py-2.5 text-sm">
        <div className="flex items-center gap-2">
          <Clock className="size-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <span className="font-medium">Setup paused.</span>
          <span className="text-ink-soft">
            Connect your first Customer App to start collecting real feedback.
          </span>
        </div>
        <Button
          size="sm"
          className="rounded-lg font-semibold"
          onClick={() => onResume()}
        >
          <Play data-icon="inline-start" />
          Resume setup
        </Button>
      </div>
    );
  }

  const scopedApps = selectedAppId
    ? apps.filter((app) => app.appId === selectedAppId)
    : apps;
  const pendingApps = scopedApps.filter((app) => app.status === "pending");

  if (pendingApps.length === 0) {
    return null;
  }

  const targetApp = pendingApps[0];
  const label =
    pendingApps.length === 1
      ? `${targetApp.name} is waiting for its first real feedback.`
      : `${pendingApps.length} Customer Apps are waiting for their first real feedback.`;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-line border-b bg-card px-4 py-2.5 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <Badge
          variant="secondary"
          className="bg-amber-500/20 text-amber-900 text-xs dark:text-amber-200"
        >
          Pending
        </Badge>
        <span className="text-ink-soft">{label}</span>
      </div>
      <Button
        size="sm"
        variant="outline"
        className="rounded-lg font-semibold"
        onClick={() => onResume(targetApp.appId)}
      >
        <Play data-icon="inline-start" />
        Resume setup
      </Button>
    </div>
  );
}
