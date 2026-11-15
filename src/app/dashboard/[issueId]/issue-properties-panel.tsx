import type { FunctionReturnType } from "convex/server";

import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  FEEDBACK_TYPE_OPTIONS,
  type FeedbackTypeOption,
  formatToken,
  ISSUE_PRIORITIES,
  ISSUE_STATUSES,
  type IssuePriority,
  type IssueStatus,
} from "@/lib/feedback-types";
import { formatRelativeTime } from "@/lib/relative-time";
import type { api } from "../../../../convex/_generated/api";

type IssueDetail = NonNullable<
  FunctionReturnType<typeof api.dashboard.getIssue>
>;

export type IssueFieldChanges = {
  status?: IssueStatus;
  priority?: IssuePriority;
  primaryFeedbackType?: FeedbackTypeOption;
};

/** Editable issue properties plus the read-only facts Users scan first. */
export function IssuePropertiesPanel({
  issue,
  affectedApps,
  onChange,
}: {
  issue: IssueDetail["issue"];
  affectedApps: IssueDetail["affectedApps"];
  onChange: (changes: IssueFieldChanges) => void;
}) {
  return (
    <div className="flex flex-col gap-3">
      <PanelCard>
        <PropertyRow label="Status">
          <PropertySelect
            label="Status"
            value={issue.status}
            values={ISSUE_STATUSES}
            onChange={(status) => onChange({ status: status as IssueStatus })}
          />
        </PropertyRow>
        <PropertyRow label="Priority">
          <PropertySelect
            label="Priority"
            value={issue.priority}
            values={ISSUE_PRIORITIES}
            onChange={(priority) =>
              onChange({ priority: priority as IssuePriority })
            }
          />
        </PropertyRow>
        <PropertyRow label="Type">
          <PropertySelect
            label="Type"
            value={issue.primaryFeedbackType}
            values={FEEDBACK_TYPE_OPTIONS}
            onChange={(primaryFeedbackType) =>
              onChange({
                primaryFeedbackType: primaryFeedbackType as FeedbackTypeOption,
              })
            }
          />
        </PropertyRow>
      </PanelCard>

      {issue.signalReasons.length > 0 ? (
        <PanelCard title="Issue signal">
          <ul className="flex flex-wrap gap-1.5">
            {issue.signalReasons.map((reason) => (
              <li
                key={reason}
                className="rounded-full bg-lilac px-2.5 py-0.5 font-semibold text-xs"
              >
                {reason}
              </li>
            ))}
          </ul>
        </PanelCard>
      ) : null}

      {affectedApps.length > 0 ? (
        <PanelCard title="Affected apps">
          <ul className="divide-y divide-line text-sm">
            {affectedApps.map((app) => (
              <li key={app.id} className="truncate py-1.5 first:pt-0 last:pb-0">
                {app.name}
              </li>
            ))}
          </ul>
        </PanelCard>
      ) : null}

      <p className="px-1 text-ink-soft text-xs">
        First seen {formatRelativeTime(issue.firstSubmittedAt)} · Last seen{" "}
        {formatRelativeTime(issue.lastSubmittedAt)}
      </p>
    </div>
  );
}

function PanelCard({
  title,
  children,
}: {
  title?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl bg-card p-4 ring-1 ring-line">
      {title ? (
        <h2 className="mb-2.5 font-bold text-[11px] text-ink-soft uppercase tracking-wider">
          {title}
        </h2>
      ) : null}
      {children}
    </section>
  );
}

function PropertyRow({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-3 border-line border-b py-1.5 text-sm first:pt-0 last:border-b-0 last:pb-0">
      <span className="text-ink-soft">{label}</span>
      {children}
    </div>
  );
}

function PropertySelect({
  label,
  value,
  values,
  onChange,
}: {
  label: string;
  value: string;
  values: readonly string[];
  onChange: (value: string) => void;
}) {
  const items = values.map((item) => ({
    label: formatToken(item),
    value: item,
  }));

  return (
    <Select
      items={items}
      value={value}
      onValueChange={(nextValue) => {
        if (nextValue !== null) {
          onChange(nextValue);
        }
      }}
    >
      <SelectTrigger
        className="-mr-2 h-8 bg-transparent px-2 font-semibold capitalize hover:bg-lilac"
        aria-label={label}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          {items.map((item) => (
            <SelectItem
              key={item.value}
              value={item.value}
              className="capitalize"
            >
              {item.label}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  );
}
