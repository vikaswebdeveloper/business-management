// Public website details. Change these to your own business details; every public page reads from here.
export const SITE = {
  name: "Business Manager",
  tagline: "Orders, stock and accounts for your business, in one place",
  description:
    "Simple business management for shops, traders and distributors: enter the day's sales and purchases once and get stock, balances, payments and profit calculated automatically.",
  location: "Surat, Gujarat, India",
  email: process.env.NEXT_PUBLIC_CONTACT_EMAIL || "hello@example.com",
  phone: process.env.NEXT_PUBLIC_CONTACT_PHONE || "+91 98250 00000",
  whatsapp: process.env.NEXT_PUBLIC_CONTACT_WHATSAPP || "919825000000",
  address: "Shop 12, Textile Market, Ring Road, Surat, Gujarat 395002",
  hours: "Monday to Saturday, 9:30 am to 6:30 pm IST",
  updated: "23 December 2026",
} as const;

export const NAV_LINKS = [
  { href: "/features", label: "Features" },
  { href: "/pricing", label: "Pricing" },
  { href: "/getting-started", label: "Getting started" },
  { href: "/help", label: "Help" },
  { href: "/about", label: "About" },
] as const;
