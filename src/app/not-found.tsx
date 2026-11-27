import Link from "next/link";
import { Compass, Home } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export default function NotFound() {
  return (
    <div className="grid min-h-svh w-full place-items-center p-4">
      <div className="w-full max-w-md rounded-2xl border bg-card p-6 text-center shadow-sm">
        <div className="mx-auto grid size-12 place-items-center rounded-2xl bg-primary/12 text-primary">
          <Compass className="size-6" />
        </div>
        <p className="mt-4 text-sm font-semibold text-primary">404</p>
        <h1 className="mt-1 text-xl font-semibold">Page not found</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you are looking for does not exist or may have been moved.
        </p>
        <div className="mt-5 flex justify-center gap-2">
          <Link href="/dashboard" className={cn(buttonVariants())}>
            <Home className="size-4" />
            Go to dashboard
          </Link>
          <Link href="/outgoing" className={cn(buttonVariants({ variant: "outline" }))}>
            Deliveries
          </Link>
        </div>
      </div>
    </div>
  );
}
