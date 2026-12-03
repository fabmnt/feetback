import { useQuery } from "convex/react";
import { ListFilter, Search, X } from "lucide-react";
import { type RefObject, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  FEEDBACK_TYPE_OPTIONS,
  ISSUE_PRIORITIES,
  ISSUE_STATUSES,
} from "@/lib/feedback-types";
import { cn } from "@/lib/utils";
import { api } from "../../../../convex/_generated/api";
import type { Id } from "../../../../convex/_generated/dataModel";
import { formatLabel, formatReviewCount } from "./format";
import { InboxSelect } from "./inbox-select";
import {
  countPickedFilters,
  DEFAULT_INBOX_SORT,
  INBOX_SORTS,
  type InboxUrlState,
} from "./inbox-url";

const SORT_LABELS: Record<(typeof INBOX_SORTS)[number], string> = {
  signal: "Top signal",
  recency: "Latest",
  item_count: "Most reported",
};

const SORT_OPTIONS = INBOX_SORTS.map((value) => ({
  label: SORT_LABELS[value],
  value,
}));

const ANY = "any";

export function QueueToolbar({
  apps,
  state,
  searchRef,
  onFilter,
}: {
  apps: ReadonlyArray<{ _id: Id<"customerApps">; name: string }>;
  state: InboxUrlState;
  searchRef: RefObject<HTMLInputElement | null>;
  onFilter: (patch: Partial<InboxUrlState>) => void;
}) {
  const [isFiltersOpen, setIsFiltersOpen] = useState(false);
  const filterCount = countPickedFilters(state);
  const appName = apps.find((app) => app._id === state.app)?.name;

  return (
    <header className="flex flex-col gap-2.5 border-line border-b bg-card px-4 py-3">
      <div className="flex min-h-8 items-center justify-between gap-2">
        <h1 className="truncate font-brand font-extrabold text-xl tracking-tight">
          {appName ?? (state.view === "review" ? "AI Review" : "Inbox")}
        </h1>
        {state.q ? (
          <span className="text-ink-soft text-xs">Best match first</span>
        ) : (
          <InboxSelect
            label="Sort issues"
            value={state.sort ?? DEFAULT_INBOX_SORT}
            options={SORT_OPTIONS}
            onChange={(sort) => onFilter({ sort })}
          />
        )}
      </div>

      <SearchBox
        value={state.q ?? ""}
        inputRef={searchRef}
        onChange={(q) => onFilter({ q: q || undefined })}
      />

      <div className="flex items-center gap-1">
        <QuickTabs state={state} onFilter={onFilter} />
        <Button
          variant="ghost"
          size="sm"
          aria-expanded={isFiltersOpen}
          className="ml-auto rounded-lg"
          onClick={() => setIsFiltersOpen(!isFiltersOpen)}
        >
          <ListFilter data-icon="inline-start" />
          Filters{filterCount > 0 ? ` (${filterCount})` : ""}
        </Button>
      </div>

      {isFiltersOpen ? (
        <div className="grid grid-cols-2 gap-2">
          <FilterSelect
            label="App"
            value={state.app}
            options={apps.map(({ _id, name }) => ({ label: name, value: _id }))}
            onChange={(app) => onFilter({ app })}
          />
          <FilterSelect
            label="Status"
            value={state.status}
            options={toOptions(ISSUE_STATUSES)}
            onChange={(status) => onFilter({ status })}
          />
          <FilterSelect
            label="Priority"
            value={state.priority}
            options={toOptions(ISSUE_PRIORITIES)}
            onChange={(priority) => onFilter({ priority })}
          />
          <FilterSelect
            label="Type"
            value={state.type}
            options={toOptions(FEEDBACK_TYPE_OPTIONS)}
            onChange={(type) => onFilter({ type })}
          />
          {filterCount > 0 ? (
            <Button
              variant="ghost"
              size="sm"
              className="col-span-2 rounded-lg"
              onClick={() =>
                onFilter({
                  app: undefined,
                  status: undefined,
                  priority: undefined,
                  type: undefined,
                })
              }
            >
              <X data-icon="inline-start" />
              Clear filters
            </Button>
          ) : null}
        </div>
      ) : null}
    </header>
  );
}

function SearchBox({
  value,
  inputRef,
  onChange,
}: {
  value: string;
  inputRef: RefObject<HTMLInputElement | null>;
  onChange: (value: string) => void;
}) {
  // The router applies URL changes in a transition, too late for a controlled
  // input, so the typed text wins until the input loses focus.
  const [draft, setDraft] = useState<string | null>(null);

  return (
    <div className="relative">
      <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-ink-soft" />
      <Input
        ref={inputRef}
        type="search"
        aria-label="Search issues"
        placeholder="Search issues"
        className="h-9 rounded-lg border-line bg-paper pl-8"
        value={draft ?? value}
        onChange={(event) => {
          setDraft(event.target.value);
          onChange(event.target.value.trim());
        }}
        onBlur={() => setDraft(null)}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.currentTarget.blur();
          }
        }}
      />
    </div>
  );
}

function QuickTabs({
  state,
  onFilter,
}: {
  state: InboxUrlState;
  onFilter: (patch: Partial<InboxUrlState>) => void;
}) {
  const reviewCount = useQuery(api.dashboard.countIssuesToReview) ?? 0;
  const isReview = state.view === "review";
  const isOpen = !isReview && state.status === "open";
  const tabs = [
    {
      label: "All",
      isActive: !isReview && !state.status,
      patch: { view: undefined, status: undefined },
    },
    {
      label: "Open",
      isActive: isOpen,
      patch: { view: undefined, status: "open" },
    },
    {
      label: reviewCount
        ? `Review (${formatReviewCount(reviewCount)})`
        : "Review",
      isActive: isReview,
      patch: { view: "review", status: undefined },
    },
  ] as const;

  return tabs.map(({ label, isActive, patch }) => (
    <button
      key={label}
      type="button"
      aria-pressed={isActive}
      onClick={() => onFilter(patch)}
      className={cn(
        "h-7 rounded-lg px-2.5 font-medium text-xs transition-colors",
        isActive
          ? "bg-grape/10 text-grape-deep"
          : "text-ink-soft hover:bg-lilac hover:text-ink",
      )}
    >
      {label}
    </button>
  ));
}

function toOptions<Value extends string>(values: readonly Value[]) {
  return values.map((value) => ({ label: formatLabel(value), value }));
}

function FilterSelect<Value extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: Value | undefined;
  options: ReadonlyArray<{ label: string; value: Value }>;
  onChange: (value: Value | undefined) => void;
}) {
  return (
    <InboxSelect<Value | typeof ANY>
      label={label}
      className="w-full"
      value={value ?? ANY}
      options={[{ label: `${label}: Any`, value: ANY }, ...options]}
      onChange={(nextValue) =>
        onChange(nextValue === ANY ? undefined : (nextValue as Value))
      }
    />
  );
}
