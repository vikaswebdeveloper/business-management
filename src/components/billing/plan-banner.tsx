import Link from "next/link";
import { TriangleAlert } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { daysLeft } from "@/lib/plans";
import { fmtDate } from "@/lib/dates";

/** A bar at the top of the app when the plan is about to end or has ended. Shows nothing otherwise. */
export async function PlanBanner() {
  const user = await getCurrentUser();
  if (!user || user.role === "PLATFORM" || !user.plan.paidUntil) return null;
  const { state, paidUntil, graceEnds } = user.plan;
  let text: string | null = null;
  if (state === "ACTIVE") {
    const left = daysLeft(paidUntil);
    if (left <= 7) text = `Your plan ends in ${left} ${left === 1 ? "day" : "days"} (${fmtDate(paidUntil)}).`;
  } else if (state === "GRACE" && graceEnds) {
    text = `Your plan has ended. You can view records but not change them. Logins close on ${fmtDate(graceEnds)}.`;
  }
  if (!text) return null;
  return (
    <div role="status" data-plan-banner className="mb-4 flex flex-wrap items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm">
      <TriangleAlert className="size-4 shrink-0 text-amber-600" />
      <span>{text}</span>
      {user.role === "ADMIN" ? (
        <Link href="/billing" className="ml-auto font-medium text-primary hover:underline">Renew now</Link>
      ) : (
        <span className="ml-auto text-muted-foreground">Ask your administrator to renew.</span>
      )}
    </div>
  );
}
