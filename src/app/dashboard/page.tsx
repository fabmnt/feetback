import { Suspense } from "react";

import { ClientOnly } from "@/components/client-only";
import { DashboardInbox } from "./_inbox/dashboard-inbox";

export const metadata = {
  title: "Inbox | Feetback",
};

export default function DashboardPage() {
  return (
    <ClientOnly>
      <Suspense>
        <DashboardInbox />
      </Suspense>
    </ClientOnly>
  );
}
