import { Badge } from "@/components/ui/badge";
import type { SubscriptionState } from "@/lib/plans";

const LABEL: Record<SubscriptionState, string> = { NONE: "No plan", ACTIVE: "Active", GRACE: "Ended (grace)", LOCKED: "Locked" };

export function StateBadge({ state, suspended }: { state: SubscriptionState; suspended?: boolean }) {
  if (suspended) return <Badge variant="destructive">Suspended</Badge>;
  return <Badge variant={state === "ACTIVE" ? "outline" : "secondary"}>{LABEL[state]}</Badge>;
}
