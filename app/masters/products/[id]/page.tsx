import { Suspense } from "react";
import { ProductDetailView } from "@/components/ProductDetailView";

async function ProductDetailLoader({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <ProductDetailView productId={id} />;
}

export default function ProductDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-slate-500">Loading product...</div>}>
      <ProductDetailLoader params={params} />
    </Suspense>
  );
}
