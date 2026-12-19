import { Suspense } from "react";
import { CustomerInvoiceView } from "@/components/CustomerInvoiceView";

async function CustomerInvoiceLoader({
  params,
}: {
  params: Promise<{ invoiceId: string }>;
}) {
  const { invoiceId } = await params;
  return <CustomerInvoiceView invoiceId={invoiceId} />;
}

export default function CustomerInvoicePage({
  params,
}: {
  params: Promise<{ invoiceId: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F4F6F9] flex items-center justify-center text-sm text-slate-500">
          Loading invoice...
        </div>
      }
    >
      <CustomerInvoiceLoader params={params} />
    </Suspense>
  );
}
