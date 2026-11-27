import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Business Manager",
    short_name: "Business",
    description: "Inventory, payments, expenses, staff and accounts for a trading business.",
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
      { name: "New delivery", url: "/outgoing" },
      { name: "Payments", url: "/payments" },
      { name: "Expenses", url: "/expenses" },
    ],
  };
}
