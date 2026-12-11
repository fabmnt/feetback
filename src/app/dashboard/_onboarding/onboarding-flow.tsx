"use client";

import { useMutation } from "convex/react";
import { ConvexError } from "convex/values";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Globe,
  Pause,
  Sparkles,
} from "lucide-react";
import { useState, useSyncExternalStore } from "react";

import { CopyButton } from "@/components/copy-button";
import { FootprintIcon } from "@/components/footprint-icon";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { deriveAllowedOrigin } from "@/lib/app-origin";
import { cn } from "@/lib/utils";
import { api } from "../../../../convex/_generated/api";
import type { Id } from "../../../../convex/_generated/dataModel";
import {
  buildInstallGuides,
  FALLBACK_EMBED_ORIGIN,
  type InstallFrameworkId,
} from "./install-snippets";

export type AppReceptionStatus = {
  appId: Id<"customerApps">;
  name: string;
  clientKey: string;
  allowedOrigins: string[];
  status: "pending" | "receiving" | "paused";
  firstFeedbackAt: string | null;
};

const subscribeNoop = () => () => {};

function useBrowserOrigin() {
  return useSyncExternalStore(
    subscribeNoop,
    () => window.location.origin,
    () => FALLBACK_EMBED_ORIGIN,
  );
}

/**
 * Guided setup flow for connecting the first Customer App, copying the embed
 * snippet (HTML / React / Next.js), and watching live for the first real
 * Feedback Submission.
 */
export function OnboardingFlow({
  apps,
  selectedAppId,
  onStart,
  onPause,
  onFinish,
}: {
  apps: ReadonlyArray<AppReceptionStatus>;
  onStart: () => void;
  selectedAppId?: Id<"customerApps">;
  onPause: () => void;
  onFinish: () => void;
}) {
  const [createdAppId, setCreatedAppId] = useState<Id<"customerApps"> | null>(
    null,
  );
  const activeApp =
    apps.find((app) => app.appId === (createdAppId ?? selectedAppId)) ??
    apps.find((app) => app.status === "pending") ??
    apps[0] ??
    null;

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center-safe gap-6 px-4 py-8 sm:px-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-sun text-night">
            <FootprintIcon className="size-5 rotate-12" />
          </span>
          <div>
            <p className="font-semibold text-ink-soft text-xs uppercase tracking-wider">
              Customer App setup
            </p>
            <h1 className="font-brand font-extrabold text-2xl tracking-tight">
              {activeApp
                ? `Install Feetback in ${activeApp.name}`
                : "Connect your first Customer App"}
            </h1>
          </div>
        </div>
        <Button
          variant="ghost"
          className="rounded-lg text-ink-soft"
          onClick={onPause}
        >
          <Pause data-icon="inline-start" />
          Pause setup
        </Button>
      </header>

      <ol className="grid gap-2 text-xs sm:grid-cols-2">
        <StepPill
          number={1}
          label="Register app & Allowed Origin"
          state={activeApp ? "done" : "current"}
        />
        <StepPill
          number={2}
          label="Install snippet & receive first feedback"
          state={
            !activeApp
              ? "upcoming"
              : activeApp.status === "receiving"
                ? "done"
                : "current"
          }
        />
      </ol>

      {activeApp ? (
        <InstallAndVerifyStep
          app={activeApp}
          onPause={onPause}
          onFinish={onFinish}
        />
      ) : (
        <CreateFirstAppStep
          onStart={onStart}
          onCreated={(appId) => setCreatedAppId(appId)}
        />
      )}
    </div>
  );
}

function StepPill({
  number,
  label,
  state,
}: {
  number: number;
  label: string;
  state: "upcoming" | "current" | "done";
}) {
  return (
    <li
      className={cn(
        "flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 font-medium",
        state === "current" && "border-primary/40 bg-card text-ink",
        state === "done" && "border-emerald-500/30 bg-emerald-500/5 text-ink",
        state === "upcoming" && "border-line bg-paper text-ink-soft",
      )}
    >
      <span
        className={cn(
          "grid size-5 shrink-0 place-items-center rounded-full font-mono text-[11px] font-bold",
          state === "current" && "bg-primary text-primary-foreground",
          state === "done" && "bg-emerald-600 text-white",
          state === "upcoming" && "bg-line text-ink-soft",
        )}
      >
        {number}
      </span>
      <span>{label}</span>
    </li>
  );
}

function CreateFirstAppStep({
  onCreated,
  onStart,
}: {
  onStart: () => void;
  onCreated: (appId: Id<"customerApps">) => void;
}) {
  const createOnboardingApp = useMutation(api.onboarding.createOnboardingApp);
  const [name, setName] = useState("");
  const [appUrl, setAppUrl] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const derivedOrigin = deriveAllowedOrigin(appUrl);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedName = name.trim();

    if (!trimmedName) {
      setError("Customer App name is required.");
      return;
    }

    if (!derivedOrigin) {
      setError("Enter a valid http:// or https:// URL for your Customer App.");
      return;
    }

    onStart();
    setSubmitting(true);
    setError("");

    try {
      const created = await createOnboardingApp({
        name: trimmedName,
        appUrl: appUrl.trim(),
      });
      onCreated(created.appId);
    } catch (caughtError) {
      setError(
        caughtError instanceof ConvexError
          ? String(caughtError.data ?? "Customer App could not be created.")
          : "Customer App could not be created.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={(event) => void handleSubmit(event)}
      className="grid min-w-0 gap-5 rounded-2xl bg-card p-3 sm:p-6 ring-1 ring-line"
    >
      <p className="text-ink-soft text-sm">
        Enter your app name and URL. Feetback generates a dedicated Client Key
        and configures its Allowed Origin automatically.
      </p>

      <div className="grid gap-4">
        <label className="grid gap-1.5 text-sm" htmlFor="onboarding-app-name">
          <span className="font-semibold">App name</span>
          <Input
            id="onboarding-app-name"
            className="h-10 rounded-lg px-3"
            placeholder="e.g. Acme Console"
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
          />
        </label>

        <div className="grid gap-1.5 text-sm">
          <label className="grid gap-1.5" htmlFor="onboarding-app-url">
            <span className="font-semibold">App URL</span>
            <Input
              id="onboarding-app-url"
              className="h-10 rounded-lg px-3 font-mono text-sm"
              placeholder="https://app.example.com"
              value={appUrl}
              onChange={(event) => setAppUrl(event.target.value)}
              required
            />
          </label>
          <div className="flex items-center gap-1.5 text-ink-soft text-xs">
            <Globe className="size-3.5 shrink-0" />
            {derivedOrigin ? (
              <span>
                Allowed Origin:{" "}
                <code className="font-mono text-ink">{derivedOrigin}</code>
              </span>
            ) : (
              <span>
                We automatically extract the origin (protocol + host + port)
                from your URL.
              </span>
            )}
          </div>
        </div>
      </div>

      {error ? (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="submit"
          className="h-10 rounded-lg px-5 font-semibold"
          disabled={submitting}
        >
          {submitting ? "Creating app..." : "Create app & get snippet"}
          <ArrowRight data-icon="inline-end" />
        </Button>
      </div>
    </form>
  );
}

function InstallAndVerifyStep({
  app,
  onPause,
  onFinish,
}: {
  app: AppReceptionStatus;
  onPause: () => void;
  onFinish: () => void;
}) {
  const embedOrigin = useBrowserOrigin();
  const [framework, setFramework] = useState<InstallFrameworkId>("html");
  const guides = buildInstallGuides(app.clientKey, embedOrigin);
  const activeGuide =
    guides.find((guide) => guide.id === framework) ?? guides[0];
  if (app.status === "paused")
    return (
      <p>
        Reception is paused. Reactivate this app in Manage apps to continue.
      </p>
    );
  const isReceiving = app.status === "receiving";

  return (
    <div className="grid gap-5 rounded-2xl bg-card p-6 ring-1 ring-line">
      <output
        aria-live="polite"
        className={cn(
          "flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3",
          isReceiving
            ? "border-emerald-500/40 bg-emerald-500/10"
            : "border-amber-500/40 bg-amber-500/10",
        )}
      >
        <div className="flex items-center gap-3">
          {isReceiving ? (
            <CheckCircle2 className="size-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
          ) : (
            <Clock className="size-5 shrink-0 text-amber-600 dark:text-amber-400" />
          )}
          <div>
            <div className="flex items-center gap-2">
              <p className="font-semibold text-sm">
                {isReceiving
                  ? "First real feedback received"
                  : "Waiting for first feedback"}
              </p>
              <Badge
                variant={isReceiving ? "default" : "secondary"}
                className={cn(
                  "text-[11px]",
                  isReceiving
                    ? "bg-emerald-600 text-white"
                    : "bg-amber-500/20 text-amber-900 dark:text-amber-200",
                )}
              >
                {isReceiving ? "Receiving" : "Pending"}
              </Badge>
            </div>
            <p className="text-ink-soft text-xs">
              {isReceiving
                ? "Your Customer App is connected and sending live reports to your Inbox."
                : "Install the snippet below and send one report from your app. This status updates live."}
            </p>
          </div>
        </div>
        {isReceiving ? (
          <Button className="rounded-lg font-semibold" onClick={onFinish}>
            <Sparkles data-icon="inline-start" />
            Open Inbox
          </Button>
        ) : null}
      </output>

      <div className="grid gap-3 rounded-xl border border-line bg-paper p-4 sm:grid-cols-2">
        <div className="min-w-0">
          <p className="font-semibold text-ink-soft text-xs">Client Key</p>
          <div className="mt-1 flex items-center gap-2">
            <code className="truncate font-mono text-xs">{app.clientKey}</code>
            <CopyButton
              className="h-7 rounded-md px-2 text-xs"
              value={app.clientKey}
            >
              Copy
            </CopyButton>
          </div>
        </div>
        <div className="min-w-0">
          <p className="font-semibold text-ink-soft text-xs">Allowed Origins</p>
          <p className="mt-1 truncate font-mono text-xs">
            {app.allowedOrigins.join(", ") || "None configured"}
          </p>
        </div>
      </div>

      <div className="grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            role="tablist"
            aria-label="Integration instructions"
            className="inline-flex rounded-lg bg-paper p-1 ring-1 ring-line"
          >
            {guides.map((guide) => {
              const isSelected = guide.id === activeGuide.id;
              return (
                <button
                  key={guide.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setFramework(guide.id)}
                  className={cn(
                    "rounded-md px-3 py-1.5 font-medium text-xs transition-colors",
                    isSelected
                      ? "bg-card text-ink shadow-xs ring-1 ring-line"
                      : "text-ink-soft hover:text-ink",
                  )}
                >
                  {guide.label}
                </button>
              );
            })}
          </div>
          <CopyButton className="rounded-lg" value={activeGuide.snippet}>
            Copy snippet
          </CopyButton>
        </div>

        <p className="font-mono text-ink-soft text-xs">
          {activeGuide.fileHint}
        </p>

        <pre className="overflow-x-auto whitespace-pre-wrap rounded-xl bg-night p-4 font-mono text-white text-xs leading-relaxed">
          <code>{activeGuide.snippet}</code>
        </pre>

        <ol className="grid gap-1.5 pl-4 text-ink-soft text-xs list-decimal">
          {activeGuide.steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-line border-t pt-4">
        <Button variant="outline" className="rounded-lg" onClick={onPause}>
          Continue to Inbox later
        </Button>
        {isReceiving ? (
          <Button className="rounded-lg font-semibold" onClick={onFinish}>
            Go to Inbox
            <ArrowRight data-icon="inline-end" />
          </Button>
        ) : null}
      </div>
    </div>
  );
}
