import type { MetadataRoute } from "next";
import { getSiteInfo } from "@/lib/site-settings";

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const { name } = await getSiteInfo();
  return {
    name,
    short_name: name.length <= 12 ? name : name.split(" ")[0].slice(0, 12),
    description: "Orders, stock, payments, expenses, staff and accounts for your business.",
    id: "/",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#f6f5fb",
    theme_color: "#4f46e5",
    categories: ["business", "finance", "productivity"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Sales", url: "/outgoing" },
      { name: "Purchases", url: "/incoming" },
      { name: "Payments", url: "/payments" },
      { name: "Expenses", url: "/expenses" },
    ],
  };
}
