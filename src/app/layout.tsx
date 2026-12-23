import type { Metadata, Viewport } from "next";
import { Geist_Mono, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { THEME_SCRIPT } from "@/lib/theme-script";
import { RegisterSW } from "@/components/layout/pwa";
import { getSiteInfo } from "@/lib/site-settings";

// Plus Jakarta Sans: a modern, open sans-serif that stays clear at small sizes and has even-width figures for money
const sans = Plus_Jakarta_Sans({
  variable: "--font-app-sans",
  subsets: ["latin"],
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export async function generateMetadata(): Promise<Metadata> {
  const { name } = await getSiteInfo();
  return {
    title: { default: name, template: `%s · ${name}` },
    description: "Orders, stock, payments, expenses, staff and accounts for your business.",
    applicationName: name,
    robots: { index: false, follow: false },
    appleWebApp: { capable: true, title: name, statusBarStyle: "default" },
  };
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#4f46e5" },
    { media: "(prefers-color-scheme: dark)", color: "#13142a" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" suppressHydrationWarning className={`${sans.variable} ${geistMono.variable} h-full antialiased`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="app-backdrop flex min-h-full">
        {children}
        <RegisterSW />
      </body>
    </html>
  );
}
