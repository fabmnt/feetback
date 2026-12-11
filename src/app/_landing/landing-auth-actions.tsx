"use client";

import { SignInButton, SignUpButton, useAuth } from "@clerk/nextjs";
import Link from "next/link";

import { DASHBOARD_PATH, isClerkConfigured } from "@/lib/clerk-config";

const headerSecondaryClass =
  "inline-flex h-10 cursor-pointer items-center rounded-full px-3 font-semibold text-sm transition-colors hover:underline";
const headerPrimaryClass =
  "inline-flex h-10 cursor-pointer items-center rounded-full bg-(--lp-ink) px-4 font-bold text-sm text-white transition-colors hover:bg-(--lp-grape)";

export function LandingHeaderAuth({
  signInLabel,
  signUpLabel,
  openDashboardLabel,
}: {
  signInLabel: string;
  signUpLabel: string;
  openDashboardLabel: string;
}) {
  if (!isClerkConfigured()) {
    return (
      <>
        <Link href={DASHBOARD_PATH} className={headerSecondaryClass}>
          {signInLabel}
        </Link>
        <Link href={DASHBOARD_PATH} className={headerPrimaryClass}>
          {signUpLabel}
        </Link>
      </>
    );
  }

  return (
    <ClerkLandingHeaderAuth
      signInLabel={signInLabel}
      signUpLabel={signUpLabel}
      openDashboardLabel={openDashboardLabel}
    />
  );
}

function ClerkLandingHeaderAuth({
  signInLabel,
  signUpLabel,
  openDashboardLabel,
}: {
  signInLabel: string;
  signUpLabel: string;
  openDashboardLabel: string;
}) {
  const { isSignedIn } = useAuth();

  if (isSignedIn) {
    return (
      <Link href={DASHBOARD_PATH} className={headerPrimaryClass}>
        {openDashboardLabel}
      </Link>
    );
  }

  return (
    <>
      <SignInButton
        mode="modal"
        forceRedirectUrl={DASHBOARD_PATH}
        signUpForceRedirectUrl={DASHBOARD_PATH}
      >
        <button type="button" className={headerSecondaryClass}>
          {signInLabel}
        </button>
      </SignInButton>
      <SignUpButton
        mode="modal"
        forceRedirectUrl={DASHBOARD_PATH}
        signInForceRedirectUrl={DASHBOARD_PATH}
      >
        <button type="button" className={headerPrimaryClass}>
          {signUpLabel}
        </button>
      </SignUpButton>
    </>
  );
}

export function LandingSignUpCta({
  signUpLabel,
  openDashboardLabel,
  className,
}: {
  signUpLabel: string;
  openDashboardLabel: string;
  className: string;
}) {
  if (!isClerkConfigured()) {
    return (
      <Link href={DASHBOARD_PATH} className={className}>
        {signUpLabel}
      </Link>
    );
  }

  return (
    <ClerkLandingSignUpCta
      signUpLabel={signUpLabel}
      openDashboardLabel={openDashboardLabel}
      className={className}
    />
  );
}

function ClerkLandingSignUpCta({
  signUpLabel,
  openDashboardLabel,
  className,
}: {
  signUpLabel: string;
  openDashboardLabel: string;
  className: string;
}) {
  const { isSignedIn } = useAuth();

  if (isSignedIn) {
    return (
      <Link href={DASHBOARD_PATH} className={className}>
        {openDashboardLabel}
      </Link>
    );
  }

  return (
    <SignUpButton
      mode="modal"
      forceRedirectUrl={DASHBOARD_PATH}
      signInForceRedirectUrl={DASHBOARD_PATH}
    >
      <button type="button" className={className}>
        {signUpLabel}
      </button>
    </SignUpButton>
  );
}
