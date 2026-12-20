import { Suspense } from "react";
import { CreditAnalyticsWorkspace } from "@/components/CreditAnalyticsWorkspace";

export default function CreditAnalyticsPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-slate-500">Loading credit analytics...</div>}>
      <CreditAnalyticsWorkspace />
    </Suspense>
  );
}
