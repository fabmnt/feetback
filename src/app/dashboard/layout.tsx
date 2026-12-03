import { Suspense } from "react";

import { ClientOnly } from "@/components/client-only";
import { DashboardAuthGate } from "./dashboard-auth-gate";
import { DashboardSidebar } from "./dashboard-sidebar";
import { DashboardThemeSync } from "./theme-toggle";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex h-svh flex-col bg-paper font-sans text-ink">
      <DashboardThemeSync />
      <DashboardAuthGate>
        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          <ClientOnly fallback={<SidebarPlaceholder />}>
            <Suspense fallback={<SidebarPlaceholder />}>
              <DashboardSidebar />
            </Suspense>
          </ClientOnly>
          <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto">
            {children}
          </main>
        </div>
      </DashboardAuthGate>
    </div>
  );
}

function SidebarPlaceholder() {
  return <div className="h-13 shrink-0 bg-rail lg:h-auto lg:w-56" />;
}
