"use client";

import {
  SignInButton,
  SignOutButton,
  SignUpButton,
  useAuth,
} from "@clerk/nextjs";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import Link from "next/link";
import { type ReactNode, useRef, useState } from "react";

import { FootprintIcon } from "@/components/footprint-icon";
import { Button } from "@/components/ui/button";
import { useMountEffect } from "@/hooks/use-mount-effect";
import {
  AFTER_SIGN_OUT_URL,
  DASHBOARD_PATH,
  isClerkConfigured,
} from "@/lib/clerk-config";
import { api } from "../../../convex/_generated/api";

export function DashboardAuthGate({ children }: { children: ReactNode }) {
  if (!isClerkConfigured()) {
    return (
      <AuthMessage
        title="Dashboard authentication is not configured"
        action={
          <Link
            href="/"
            className="inline-flex h-9 items-center justify-center rounded-lg border border-border px-4 font-medium text-sm transition-colors hover:bg-muted"
          >
            Back to home
          </Link>
        }
      >
        Configure NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY and CLERK_JWT_ISSUER_DOMAIN
        to enable Customer sign-in.
      </AuthMessage>
    );
  }

  return <AuthenticatedDashboard>{children}</AuthenticatedDashboard>;
}

function AuthenticatedDashboard({ children }: { children: ReactNode }) {
  const { isLoaded: isClerkLoaded, isSignedIn, userId } = useAuth();
  const {
    isLoading: isConvexAuthLoading,
    isAuthenticated: isConvexAuthenticated,
  } = useConvexAuth();
  const currentUser = useQuery(
    api.dashboard.currentUser,
    isConvexAuthenticated ? {} : "skip",
  );

  if (!isClerkLoaded) {
    return <AuthMessage>Loading Customer session...</AuthMessage>;
  }

  if (!isSignedIn) {
    return (
      <AuthMessage
        title="Sign in to Feetback"
        action={
          <div className="flex flex-wrap items-center justify-center gap-3">
            <SignInButton
              mode="modal"
              forceRedirectUrl={DASHBOARD_PATH}
              signUpForceRedirectUrl={DASHBOARD_PATH}
            >
              <Button>Sign in</Button>
            </SignInButton>
            <SignUpButton
              mode="modal"
              forceRedirectUrl={DASHBOARD_PATH}
              signInForceRedirectUrl={DASHBOARD_PATH}
            >
              <Button variant="outline">Create account</Button>
            </SignUpButton>
          </div>
        }
      >
        Sign in or create an account to open your Feetback Dashboard.
      </AuthMessage>
    );
  }

  if (isConvexAuthLoading) {
    return <AuthMessage>Loading Customer session...</AuthMessage>;
  }

  if (!isConvexAuthenticated) {
    return (
      <AuthMessage
        title="Could not verify your session"
        action={
          <SignOutButton redirectUrl={AFTER_SIGN_OUT_URL}>
            <Button variant="outline">Sign out</Button>
          </SignOutButton>
        }
      >
        Feetback could not verify your Clerk token with Convex. Check that the
        Clerk Convex JWT template and CLERK_JWT_ISSUER_DOMAIN match this
        environment.
      </AuthMessage>
    );
  }

  if (currentUser === undefined) {
    return <AuthMessage>Loading Customer session...</AuthMessage>;
  }

  if (currentUser) {
    return children;
  }

  return <AutoProvisionWorkspace key={userId ?? "viewer"} />;
}

function AutoProvisionWorkspace() {
  const ensureViewerUser = useMutation(api.dashboard.ensureViewerUser);
  const startedRef = useRef(false);
  const [isProvisioning, setIsProvisioning] = useState(true);
  const [provisioningError, setProvisioningError] = useState("");

  const provisionWorkspace = async () => {
    setIsProvisioning(true);
    setProvisioningError("");

    try {
      await ensureViewerUser({});
    } catch {
      setProvisioningError(
        "The Customer workspace could not be created. Please try again.",
      );
      setIsProvisioning(false);
    }
  };

  useMountEffect(() => {
    if (startedRef.current) {
      return;
    }

    startedRef.current = true;
    void provisionWorkspace();
  });

  if (provisioningError) {
    return (
      <AuthMessage
        title="Workspace setup failed"
        action={
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Button
              disabled={isProvisioning}
              onClick={() => void provisionWorkspace()}
            >
              {isProvisioning ? "Retrying..." : "Retry"}
            </Button>
            <SignOutButton redirectUrl={AFTER_SIGN_OUT_URL}>
              <Button variant="outline">Sign out</Button>
            </SignOutButton>
          </div>
        }
      >
        {provisioningError}
      </AuthMessage>
    );
  }

  return <AuthMessage>Setting up your Feetback workspace...</AuthMessage>;
}

function AuthMessage({
  title,
  action,
  children,
}: {
  title?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <main className="grid min-h-svh place-items-center px-6">
      <section className="grid max-w-md justify-items-center gap-4 text-center">
        <span className="grid size-12 place-items-center rounded-xl bg-sun text-night">
          <FootprintIcon className="size-6 rotate-12" />
        </span>
        {title ? (
          <h1 className="font-brand font-bold text-ink text-xl">{title}</h1>
        ) : null}
        <p className="text-ink-soft">{children}</p>
        {action}
      </section>
    </main>
  );
}
