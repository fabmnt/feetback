"use client";

import { useQuery } from "convex/react";
import {
  AppWindow,
  Inbox,
  type LucideIcon,
  PanelLeftClose,
  PanelLeftOpen,
  Settings2,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

import { FootprintIcon } from "@/components/footprint-icon";
import { useStoredFlag } from "@/lib/stored-flag";
import { cn } from "@/lib/utils";
import { api } from "../../../convex/_generated/api";
import { formatReviewCount } from "./_inbox/format";
import { INBOX_PATH, inboxHref, parseInboxUrl } from "./_inbox/inbox-url";
import { DashboardUserMenu } from "./dashboard-user-menu";
import { ThemeToggle } from "./theme-toggle";

const SETTINGS_PATH = "/dashboard/settings";
const COLLAPSED_STORAGE_KEY = "feetback-sidebar-collapsed";

type NavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
  isActive: boolean;
  count?: number;
  receptionStatus?: "pending" | "receiving" | "paused";
};

/** A collapsible rail on desktop, a compact top bar on smaller screens. */
export function DashboardSidebar() {
  const pathname = usePathname();
  const url = parseInboxUrl(new URLSearchParams(useSearchParams()));
  const apps = useQuery(api.onboarding.getAppsReceptionStatus) ?? [];
  const reviewCount = useQuery(api.dashboard.countIssuesToReview) ?? 0;
  const [isCollapsed, setIsCollapsed] = useStoredFlag(COLLAPSED_STORAGE_KEY);

  const isInbox = pathname === INBOX_PATH;
  const navItems: NavItem[] = [
    {
      label: "Inbox",
      href: INBOX_PATH,
      icon: Inbox,
      isActive: isInbox && !url.view && !url.app,
    },
    {
      label: "AI Review",
      href: inboxHref({ view: "review" }),
      icon: Sparkles,
      isActive: isInbox && url.view === "review",
      count: reviewCount,
    },
  ];
  const settingsItem: NavItem = {
    label: "Manage apps",
    href: SETTINGS_PATH,
    icon: Settings2,
    isActive: pathname.startsWith(SETTINGS_PATH),
  };
  const CollapseIcon = isCollapsed ? PanelLeftOpen : PanelLeftClose;
  const collapseLabel = isCollapsed ? "Expand sidebar" : "Collapse sidebar";

  return (
    <aside
      className={cn(
        "flex shrink-0 items-center gap-1 bg-rail px-3 py-2 text-white lg:flex-col lg:items-stretch lg:py-3",
        isCollapsed ? "lg:w-14 lg:px-2" : "lg:w-56",
      )}
    >
      <Link
        href={INBOX_PATH}
        aria-label="Feetback Inbox"
        className={cn(
          "mr-auto flex items-center gap-2.5 rounded-lg font-brand font-extrabold text-lg lg:mr-0 lg:mb-4",
          isCollapsed ? "lg:justify-center" : "lg:px-1",
        )}
      >
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-sun text-night">
          <FootprintIcon className="size-4.5 rotate-12" />
        </span>
        <span className={cn("hidden sm:inline", isCollapsed && "lg:hidden")}>
          Feetback
        </span>
      </Link>

      <nav
        aria-label="Dashboard"
        className="flex gap-1 lg:min-h-0 lg:flex-1 lg:flex-col lg:overflow-y-auto"
      >
        {navItems.map((item) => (
          <SidebarLink key={item.href} item={item} isCollapsed={isCollapsed} />
        ))}

        {apps.length > 0 ? (
          <div className="mt-4 hidden flex-col gap-1 lg:flex">
            <p
              className={cn(
                "px-2 pb-1 font-medium text-white/60 text-xs",
                isCollapsed && "sr-only",
              )}
            >
              Customer Apps
            </p>
            {apps.map((app) => (
              <SidebarLink
                key={app.appId}
                isCollapsed={isCollapsed}
                item={{
                  label: app.name,
                  href: inboxHref({ app: app.appId }),
                  icon: AppWindow,
                  isActive: isInbox && url.app === app.appId,
                  receptionStatus: app.status,
                }}
              />
            ))}
          </div>
        ) : null}

        <div className="lg:mt-auto lg:pt-4">
          <SidebarLink item={settingsItem} isCollapsed={isCollapsed} />
        </div>
      </nav>

      <DashboardUserMenu isCollapsed={isCollapsed} />

      <div
        className={cn(
          "flex items-center gap-1 lg:mt-1 lg:border-white/10 lg:border-t lg:pt-2",
          isCollapsed && "lg:flex-col",
        )}
      >
        <ThemeToggle />
        <button
          type="button"
          aria-label={collapseLabel}
          title={collapseLabel}
          aria-expanded={!isCollapsed}
          onClick={() => setIsCollapsed(!isCollapsed)}
          className={cn(
            "hidden size-9 place-items-center rounded-lg text-white/70 transition-colors hover:bg-white/10 hover:text-white lg:grid",
            !isCollapsed && "lg:ml-auto",
          )}
        >
          <CollapseIcon className="size-4" />
        </button>
      </div>
    </aside>
  );
}

function SidebarLink({
  item,
  isCollapsed,
}: {
  item: NavItem;
  isCollapsed: boolean;
}) {
  const Icon = item.icon;
  const status =
    item.receptionStatus &&
    {
      paused: { label: "Reception paused", color: "bg-white/50" },
      pending: { label: "Pending first feedback", color: "bg-amber-400" },
      receiving: { label: "Receiving feedback", color: "bg-emerald-400" },
    }[item.receptionStatus];

  return (
    <Link
      href={item.href}
      title={item.label}
      aria-current={item.isActive ? "page" : undefined}
      className={cn(
        "relative flex h-9 shrink-0 items-center gap-2.5 rounded-lg px-2.5 font-medium text-sm transition-colors",
        isCollapsed && "lg:justify-center",
        item.isActive
          ? "bg-white/15 text-white"
          : "text-white/70 hover:bg-white/10 hover:text-white",
      )}
    >
      <Icon className="size-4 shrink-0" />
      <span
        className={cn(
          "sr-only lg:min-w-0 lg:flex-1 lg:truncate",
          !isCollapsed && "lg:not-sr-only",
        )}
      >
        {item.label}
      </span>
      {status ? (
        <span
          role="img"
          aria-label={status.label}
          title={status.label}
          className={cn(
            "size-2 shrink-0 rounded-full",
            status.color,
            isCollapsed && "lg:absolute lg:top-1.5 lg:right-1.5",
          )}
        />
      ) : null}
      {item.count ? (
        <span
          className={cn(
            "rounded-md bg-sun px-1.5 font-mono font-semibold text-night text-xs tabular-nums",
            isCollapsed &&
              "lg:absolute lg:top-0 lg:right-0 lg:px-1 lg:text-[10px]",
          )}
        >
          {formatReviewCount(item.count)}
        </span>
      ) : null}
    </Link>
  );
}
