// Public website details. Change these to your own business details; every public page reads from here.
export const SITE = {
  name: "Business Manager",
  tagline: "Daily trips, stock and accounts in one simple place",
  description:
    "A simple system for transport and trading businesses: enter the day's purchases and deliveries once and get stock, balances, payments and profit calculated automatically.",
  location: "Surat, Gujarat, India",
  email: process.env.NEXT_PUBLIC_CONTACT_EMAIL ?? "hello@example.com",
  phone: process.env.NEXT_PUBLIC_CONTACT_PHONE ?? "+91 98250 00000",
  whatsapp: process.env.NEXT_PUBLIC_CONTACT_WHATSAPP ?? "919825000000",
  address: "Shop 12, Textile Market, Ring Road, Surat, Gujarat 395002",
  hours: "Monday to Saturday, 9:30 am to 6:30 pm IST",
  updated: "1 December 2026",
} as const;

export const NAV_LINKS = [
  { href: "/features", label: "Features" },
  { href: "/getting-started", label: "Getting started" },
  { href: "/help", label: "Help" },
  { href: "/about", label: "About" },
] as const;
