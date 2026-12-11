"use client";

import { SignOutButton, UserButton, useUser } from "@clerk/nextjs";
import { LogOut } from "lucide-react";

import { AFTER_SIGN_OUT_URL, isClerkConfigured } from "@/lib/clerk-config";
import { cn } from "@/lib/utils";

export function DashboardUserMenu({ isCollapsed }: { isCollapsed: boolean }) {
  if (!isClerkConfigured()) {
    return null;
  }

  return <SignedInUserMenu isCollapsed={isCollapsed} />;
}

function SignedInUserMenu({ isCollapsed }: { isCollapsed: boolean }) {
  const { user } = useUser();
  const displayName =
    user?.fullName?.trim() ||
    user?.primaryEmailAddress?.emailAddress ||
    "Account";
  const secondaryEmail =
    user?.fullName?.trim() && user?.primaryEmailAddress?.emailAddress
      ? user.primaryEmailAddress.emailAddress
      : null;

  return (
    <div
      className={cn(
        "flex items-center gap-2 lg:border-white/10 lg:border-t lg:pt-2",
        isCollapsed && "lg:flex-col lg:gap-1",
      )}
    >
      <div
        className={cn(
          "flex min-w-0 items-center gap-2.5",
          !isCollapsed && "lg:flex-1",
        )}
      >
        <div className="grid size-9 shrink-0 place-items-center">
          <UserButton
            appearance={{
              elements: {
                avatarBox: "size-7",
              },
            }}
          />
        </div>
        <div
          className={cn(
            "hidden min-w-0 flex-1 flex-col text-left lg:flex",
            isCollapsed && "lg:hidden",
          )}
        >
          <span className="truncate font-medium text-sm text-white">
            {displayName}
          </span>
          {secondaryEmail ? (
            <span className="truncate text-white/60 text-xs">
              {secondaryEmail}
            </span>
          ) : null}
        </div>
      </div>

      <SignOutButton redirectUrl={AFTER_SIGN_OUT_URL}>
        <button
          type="button"
          aria-label="Sign out"
          title="Sign out"
          className="hidden size-9 shrink-0 place-items-center rounded-lg text-white/70 sm:grid transition-colors hover:bg-white/10 hover:text-white"
        >
          <LogOut className="size-4" />
        </button>
      </SignOutButton>
    </div>
  );
}
