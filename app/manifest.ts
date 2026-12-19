import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Fashion & Forward Retail ERP",
    short_name: "F&F ERP",
    description: "Retail POS Billing, Inventory Masters, Purchases & Store Management",
    start_url: "/sales/pos",
    display: "standalone",
    background_color: "#F4F6F9",
    theme_color: "#B8450E",
    icons: [
      {
        src: "/logo.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/logo.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/logo.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
