import { Suspense } from "react";
import { SalesListWorkspace } from "@/components/SalesListWorkspace";

export default function SalesListPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-slate-500">Loading sales list...</div>}>
      <SalesListWorkspace />
    </Suspense>
  );
}
