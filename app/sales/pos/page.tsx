import { Suspense } from "react";
import { PosWorkspace } from "@/components/PosWorkspace";

export default function PosPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-slate-500">Loading POS terminal...</div>}>
      <PosWorkspace />
    </Suspense>
  );
}
