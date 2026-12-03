import { Split } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { formatRelativeTime } from "@/lib/relative-time";
import { cn } from "@/lib/utils";
import {
  describeEvidence,
  isLowConfidence,
  locateSelectedElement,
} from "./evidence";
import { formatLabel, formatPercent } from "./format";
import type { IssueReport } from "./issue-types";
import { ReportImage } from "./report-image";

export function ReportCard({
  item,
  appName,
  onSplit,
}: {
  item: IssueReport;
  appName?: string;
  /** Left out when the report is the only one of its issue. */
  onSplit?: () => Promise<void>;
}) {
  const [isSplitting, setIsSplitting] = useState(false);
  const reporter =
    item.reporterIdentity?.email ??
    item.reporterIdentity?.name ??
    item.reporterIdentity?.id ??
    "Anonymous";

  const split = async () => {
    setIsSplitting(true);
    await onSplit?.();
    setIsSplitting(false);
  };

  return (
    <article className="rounded-xl border border-line bg-paper p-4">
      <header className="flex min-h-7 flex-wrap items-center gap-x-2 text-ink-soft text-xs">
        <span className="break-all font-semibold text-ink">{reporter}</span>
        <span>{formatLabel(item.type)}</span>
        {appName ? <span>{appName}</span> : null}
        <time
          dateTime={item.submittedAt}
          title={new Date(item.submittedAt).toLocaleString()}
        >
          {formatRelativeTime(item.submittedAt)}
        </time>
        {onSplit ? (
          <Button
            variant="ghost"
            size="sm"
            className="ml-auto rounded-lg"
            disabled={isSplitting}
            title="Move this report to its own issue"
            onClick={() => void split()}
          >
            <Split data-icon="inline-start" />
            Split
          </Button>
        ) : null}
      </header>
      <p className="mt-1.5 whitespace-pre-wrap break-words leading-relaxed">
        {item.content}
      </p>
      <ReportMediaList item={item} />
      <div className="mt-4 grid gap-x-8 gap-y-4 empty:hidden md:grid-cols-[minmax(0,1fr)_13rem]">
        <TechnicalContext item={item} />
        <TriageBreakdown item={item} />
      </div>
    </article>
  );
}

function ReportMediaList({ item }: { item: IssueReport }) {
  const images = item.media.flatMap((media) =>
    media.url ? [{ media, url: media.url }] : [],
  );

  if (images.length === 0) {
    return null;
  }

  return (
    <div className="mt-3 flex flex-wrap items-start gap-2">
      {images.map(({ media, url }) => (
        <ReportImage
          key={url}
          media={media}
          url={url}
          highlight={locateSelectedElement(media)}
        />
      ))}
    </div>
  );
}

function TechnicalContext({ item }: { item: IssueReport }) {
  const rows = describeEvidence(item);

  if (rows.length === 0) {
    return null;
  }

  return (
    <dl className="grid h-fit min-w-0 grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-xs">
      {rows.map(([label, value]) => (
        <div key={label} className="col-span-2 grid grid-cols-subgrid">
          <dt className="text-ink-soft">{label}</dt>
          <dd className="truncate font-mono" title={value}>
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

const TRIAGE_MESSAGES = {
  pending: "AI is classifying this report.",
  failed: "AI triage failed.",
  skipped: "AI triage is off.",
} as const;

function TriageBreakdown({ item }: { item: IssueReport }) {
  const { triage } = item;

  if (!triage) {
    return null;
  }

  if (triage.status !== "done") {
    return (
      <p className="text-ink-soft text-xs md:col-start-2">
        {TRIAGE_MESSAGES[triage.status]}
      </p>
    );
  }

  const didReporterDisagree =
    item.reporterType &&
    item.reporterType !== "uncategorized" &&
    item.reporterType !== item.type;

  return (
    <div className="flex flex-col gap-2 text-xs md:col-start-2">
      <p className="text-ink-soft">AI confidence</p>
      <ConfidenceMeter
        label="Type"
        name="Type confidence"
        value={triage.typeConfidence}
      />
      <ConfidenceMeter
        label="Grouping"
        name="Grouping confidence"
        value={triage.groupingConfidence}
      />
      {didReporterDisagree && item.reporterType ? (
        <p className="text-ink-soft">
          Reporter chose {formatLabel(item.reporterType)}
        </p>
      ) : null}
    </div>
  );
}

function ConfidenceMeter({
  label,
  name,
  value,
}: {
  label: string;
  name: string;
  value: number | undefined;
}) {
  if (value === undefined) {
    return null;
  }

  return (
    <div>
      <div className="flex justify-between gap-2">
        <span className="truncate">{label}</span>
        <span className="font-mono tabular-nums">
          {formatPercent(value)}
          {isLowConfidence(value) ? (
            <span className="sr-only"> (low)</span>
          ) : null}
        </span>
      </div>
      <meter aria-label={name} value={value} className="sr-only" />
      <div
        aria-hidden="true"
        className="mt-1 h-1.5 overflow-hidden rounded-full bg-lilac"
      >
        <div
          className={cn(
            "h-full rounded-full",
            isLowConfidence(value) ? "bg-sun" : "bg-grape",
          )}
          style={{ width: formatPercent(value) }}
        />
      </div>
    </div>
  );
}
