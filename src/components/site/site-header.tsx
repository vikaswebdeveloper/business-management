import { Suspense } from "react";
import Link from "next/link";
import { ArrowRight, LogIn } from "lucide-react";
import { getCurrentUser, homeFor } from "@/lib/auth";
import { buttonVariants } from "@/components/ui/button";
import { SiteNavbarView } from "@/components/site/navbar";
import { getSiteInfo } from "@/lib/site-settings";
import { cn } from "@/lib/utils";

function LoginButton({ full }: { full?: boolean }) {
  return (
    <Link href="/login" className={cn(buttonVariants(), "h-10 px-5 text-[15px]", full && "w-full")}>
      <LogIn className="size-4" /> Log in
    </Link>
  );
}

/** Shows "Dashboard" when you are signed in, otherwise "Log in". The rest of the page stays static. */
async function AuthButton({ full }: { full?: boolean }) {
  const user = await getCurrentUser();
  if (!user) return <LoginButton full={full} />;
  return (
    <Link href={homeFor(user)} className={cn(buttonVariants(), "h-10 px-5 text-[15px]", full && "w-full")}>
      Dashboard <ArrowRight className="size-4" />
    </Link>
  );
}

export async function SiteHeader() {
  const { name } = await getSiteInfo();
  return (
    <SiteNavbarView
      name={name}
      cta={
        <Suspense fallback={<LoginButton />}>
          <AuthButton />
        </Suspense>
      }
      mobileCta={
        <Suspense fallback={<LoginButton full />}>
          <AuthButton full />
        </Suspense>
      }
    />
  );
}
