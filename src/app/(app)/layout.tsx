import { Suspense } from "react";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Footer } from "@/components/layout/footer";
import { BackToTop } from "@/components/layout/back-to-top";
import { TableLabels } from "@/components/layout/table-labels";
import { LiveRefresh } from "@/components/layout/live-refresh";
import { liveStamp } from "@/lib/live-stamp";
import { MobileNavLive, MobileNavView, SidebarLive, SidebarView } from "@/components/layout/sidebar";
import { getCurrentUser, isOwner } from "@/lib/auth";
import { Shortcuts } from "@/components/layout/shortcuts";
import { PlanBanner } from "@/components/billing/plan-banner";
import type { SidebarUser } from "@/components/layout/sidebar";

async function sidebarUser(): Promise<SidebarUser> {
  const user = await getCurrentUser();
  if (!user) return null;
  // the admin's businesses come with the login check, so the sidebar needs no extra database call
  return { id: user.id, name: user.name, role: user.role, business: user.business, businesses: user.businesses };
}

async function LiveRefreshServer() {
  return <LiveRefresh initial={await liveStamp()} />;
}

/** keyboard shortcuts, for logins working inside a business */
async function ShortcutsServer() {
  const user = await getCurrentUser();
  if (!user?.business) return null;
  return <Shortcuts owner={isOwner(user)} trips={user.business.trips} />;
}

async function SidebarServer() {
  return <SidebarLive user={await sidebarUser()} />;
}

async function MobileNavServer() {
  return <MobileNavLive user={await sidebarUser()} />;
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <TooltipProvider delay={120}>
      <Suspense fallback={<SidebarView user={null} pathname={null} />}>
        <SidebarServer />
      </Suspense>
      <div className="flex min-h-svh min-w-0 flex-1 flex-col">
        <Suspense fallback={<MobileNavView user={null} pathname={null} />}>
          <MobileNavServer />
        </Suspense>
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-5 sm:px-6 sm:py-6 lg:px-8"><Suspense>
            <PlanBanner />
          </Suspense>
          {children}
        </main>
        <Footer />
      </div>
      <BackToTop />
      <TableLabels />
      <Suspense>
        <LiveRefreshServer />
      </Suspense>
      <Suspense>
        <ShortcutsServer />
      </Suspense>
    </TooltipProvider>
  );
}
