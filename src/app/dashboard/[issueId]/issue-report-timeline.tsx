import type { FunctionReturnType } from "convex/server";
import Image from "next/image";

import { formatToken } from "@/lib/feedback-types";
import { formatRelativeTime } from "@/lib/relative-time";
import type { api } from "../../../../convex/_generated/api";

type IssueDetail = NonNullable<
  FunctionReturnType<typeof api.dashboard.getIssue>
>;
type IssueReport = IssueDetail["items"][number];
type AffectedApp = IssueDetail["affectedApps"][number];

/** Feedback Items of one issue as a vertical timeline, newest first. */
export function IssueReportTimeline({
  items,
  affectedApps,
}: {
  items: IssueReport[];
  affectedApps: AffectedApp[];
}) {
  const appNames = new Map(affectedApps.map((app) => [app.id, app.name]));

  return (
    <ol className="ml-1.5 flex flex-col gap-6 border-line border-l-2 pl-5">
      {items.map((item) => (
        <li className="relative" key={item._id}>
          <span
            aria-hidden="true"
            className="absolute top-1 -left-[27px] size-3 rounded-full border-2 border-paper bg-grape"
          />
          <ReportHeader
            item={item}
            appName={appNames.get(item.customerAppId)}
          />
          <p className="mt-1.5 text-lg leading-snug">{item.content}</p>
          <ReportMedia media={item.media} />
          <ReportContext item={item} />
        </li>
      ))}
    </ol>
  );
}

function ReportHeader({
  item,
  appName,
}: {
  item: IssueReport;
  appName?: string;
}) {
  const reporter =
    item.reporterIdentity?.email ??
    item.reporterIdentity?.name ??
    item.reporterIdentity?.id ??
    "Anonymous";
  const details = [
    appName,
    formatToken(item.type),
    describeTriage(item),
  ].filter(Boolean);

  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-ink-soft text-xs">
      <span className="font-bold text-ink">{reporter}</span>
      <time
        dateTime={item.submittedAt}
        title={new Date(item.submittedAt).toLocaleString()}
      >
        {formatRelativeTime(item.submittedAt)}
      </time>
      <span>{details.join(" · ")}</span>
    </p>
  );
}

function describeTriage(item: IssueReport) {
  const triage = item.triage;

  if (!triage) {
    return null;
  }
  if (triage.status === "pending") {
    return "AI classifying...";
  }
  if (triage.status === "failed") {
    return "AI triage failed";
  }
  if (triage.status === "skipped") {
    return "AI triage off";
  }

  const confidence =
    triage.typeConfidence === undefined
      ? ""
      : ` ${Math.round(triage.typeConfidence * 100)}%`;
  const reporterChoice =
    item.reporterType &&
    item.reporterType !== "uncategorized" &&
    item.reporterType !== item.type
      ? `, Reporter chose ${formatToken(item.reporterType)}`
      : "";

  return `AI${confidence}${reporterChoice}`;
}

function ReportMedia({ media }: { media: IssueReport["media"] }) {
  const withUrls = media.filter(
    (entry): entry is (typeof media)[number] & { url: string } =>
      entry.url !== null,
  );

  if (withUrls.length === 0) {
    return null;
  }

  return (
    <div className="mt-2.5 flex flex-wrap gap-2">
      {withUrls.map((entry) => {
        const alt =
          entry.kind === "screenshot"
            ? "Screenshot attached to this Feedback Item"
            : (entry.name ?? "Uploaded image");

        return (
          <a
            key={entry.url}
            href={entry.url}
            target="_blank"
            rel="noreferrer"
            title="Open full size"
            className="relative block h-20 w-32 overflow-hidden rounded-lg border border-line transition-shadow hover:ring-2 hover:ring-grape"
          >
            <Image
              src={entry.url}
              alt={alt}
              fill
              sizes="128px"
              className="object-cover object-top"
            />
          </a>
        );
      })}
    </div>
  );
}

function ReportContext({ item }: { item: IssueReport }) {
  const parts = [
    item.pageContext?.url,
    item.selectedElement
      ? [item.selectedElement.tagName, item.selectedElement.label]
          .filter(Boolean)
          .join(" ")
      : undefined,
    item.developmentContext
      ? `${item.developmentContext.branch} @ ${item.developmentContext.commit}`
      : undefined,
  ].filter((part): part is string => Boolean(part));

  if (parts.length === 0) {
    return null;
  }

  return (
    <ul className="mt-2.5 flex flex-wrap gap-1.5">
      {parts.map((part) => (
        <li
          key={part}
          className="max-w-full truncate rounded-md border border-line bg-card px-1.5 py-0.5 font-mono text-[11px] text-ink-soft"
          title={part}
        >
          {part}
        </li>
      ))}
    </ul>
  );
}
