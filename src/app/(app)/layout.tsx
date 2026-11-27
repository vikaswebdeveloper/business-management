import { Suspense } from "react";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Footer } from "@/components/layout/footer";
import { BackToTop } from "@/components/layout/back-to-top";
import { TableLabels } from "@/components/layout/table-labels";
import { MobileNavLive, MobileNavView, SidebarLive, SidebarView } from "@/components/layout/sidebar";
import { getCurrentUser } from "@/lib/auth";

async function SidebarServer() {
  const user = await getCurrentUser();
  return <SidebarLive user={user ? { id: user.id, name: user.name, role: user.role } : null} />;
}

async function MobileNavServer() {
  const user = await getCurrentUser();
  return <MobileNavLive user={user ? { id: user.id, name: user.name, role: user.role } : null} />;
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
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-5 sm:px-6 sm:py-6 lg:px-8">{children}</main>
        <Footer />
      </div>
      <BackToTop />
      <TableLabels />
    </TooltipProvider>
  );
}
