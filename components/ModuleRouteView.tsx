import { ComingSoonPage } from "@/components/ComingSoonPage";
import { findNavContext } from "@/lib/navigation";

export function ModuleRouteView({ href }: { href: string }) {
  const ctx = findNavContext(href);
  if (!ctx) {
    return null;
  }
  return (
    <ComingSoonPage
      menuLabel={ctx.menu.label}
      title={ctx.item.label}
      description={ctx.item.description}
      collectionName={ctx.item.collectionName}
      currentHref={ctx.item.href}
    />
  );
}
