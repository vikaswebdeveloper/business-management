"use client";

import Link from "next/link";
import { AlertTriangle, Home, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function Error({ error, retry }: { error: Error & { digest?: string }; retry?: () => void; reset?: () => void }) {
  return (
    <div className="mx-auto mt-10 max-w-md rounded-2xl border bg-card p-6 text-center shadow-sm">
      <div className="mx-auto grid size-12 place-items-center rounded-2xl bg-amber-500/15 text-amber-600">
        <AlertTriangle className="size-6" />
      </div>
      <h1 className="mt-4 text-lg font-semibold">Something went wrong</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        This page couldn&apos;t be loaded. Your data is safe - nothing was changed. Try again, and if it keeps happening
        tell the person who manages this app.
      </p>
      {error.digest && <p className="mt-2 font-mono text-xs text-muted-foreground">Ref: {error.digest}</p>}
      <div className="mt-5 flex justify-center gap-2">
        <Button onClick={() => retry?.()}>
          <RotateCw className="size-4" />
          Try again
        </Button>
        <Button variant="outline" render={<Link href="/dashboard" />}>
          <Home className="size-4" />
          Home
        </Button>
      </div>
    </div>
  );
}
