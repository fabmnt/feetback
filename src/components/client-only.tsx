"use client";

import { type ReactNode, useSyncExternalStore } from "react";

const subscribeToNothing = () => () => {};

/**
 * Renders its children after hydration. Suspense boundaries hydrate one by
 * one while Convex shares query results between them, so a boundary that
 * hydrates late would see data the server HTML did not have.
 */
export function ClientOnly({
  children,
  fallback,
}: {
  children: ReactNode;
  fallback?: ReactNode;
}) {
  const isHydrated = useSyncExternalStore(
    subscribeToNothing,
    () => true,
    () => false,
  );

  return isHydrated ? children : fallback;
}
