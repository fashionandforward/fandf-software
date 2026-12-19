import { Suspense } from "react";
import { PurchasesWorkspace } from "@/components/PurchasesWorkspace";

export default function PurchasesPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-slate-500">Loading purchases...</div>}>
      <PurchasesWorkspace />
    </Suspense>
  );
}
