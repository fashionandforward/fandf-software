import { Suspense } from "react";
import { SalesAnalyticsWorkspace } from "@/components/SalesAnalyticsWorkspace";

export default function SalesAnalyticsPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-slate-500">Loading sales analytics...</div>}>
      <SalesAnalyticsWorkspace />
    </Suspense>
  );
}
