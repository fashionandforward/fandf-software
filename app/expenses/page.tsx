import { Suspense } from "react";
import { ExpensesWorkspace } from "@/components/ExpensesWorkspace";

export default function ExpensesPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-slate-500">Loading expenses...</div>}>
      <ExpensesWorkspace />
    </Suspense>
  );
}
